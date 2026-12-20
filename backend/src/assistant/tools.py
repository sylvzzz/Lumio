"""Read tools and shared, allowlisted workspace operations."""
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from .schema import ActionInput, DEFAULT_FIELDS, FIELD_MODELS, Metrics, Period, ReadInput

ENTITIES = {
    'note': ('notes', '_NOTE_COLS', 'list_notes'),
    'task': ('tasks', '_TASK_COLS', 'list_tasks'),
    'event': ('calendar_events', '_EVENT_COLS', 'list_events'),
}


def timezone_for(name: str | None) -> ZoneInfo:
    try:
        return ZoneInfo(name or 'Europe/Lisbon')
    except (ValueError, KeyError):
        return ZoneInfo('Europe/Lisbon')


def aware(value, zone):
    dt = datetime.fromisoformat(value.replace("Z", "+00:00")) if isinstance(value, str) else value
    if dt.tzinfo is None:
        # Reject nonexistent/ambiguous local times when the model omitted the offset.
        first = dt.replace(tzinfo=zone, fold=0)
        second = dt.replace(tzinfo=zone, fold=1)
        if first.utcoffset() != second.utcoffset():
            raise ValueError('Ambiguous or nonexistent local time; specify an offset')
        dt = first
    return dt.astimezone(timezone.utc)


def entity(db, kind, entity_id, lock=False):
    table, cols, _ = ENTITIES[kind]
    return db.fetch_one(f'SELECT {getattr(db, cols)} FROM {table} WHERE id = %s' + (' FOR UPDATE' if lock else ''), [entity_id])


def writable(kind, row):
    if row is None:
        return None
    return {key: row.get(key) for key in FIELD_MODELS[kind].model_fields}


def search_workspace(db, args: ReadInput, zone):
    table, cols, _ = ENTITIES[args.kind]
    clauses, params = [], []
    if args.ids:
        clauses.append('id = ANY(%s)')
        params.append(args.ids)
    if args.query.strip():
        column = {'note': 'content', 'task': 'title', 'event': "title || ' ' || COALESCE(description, '')"}[args.kind]
        clauses.append(f'strpos(lower({column}), lower(%s)) > 0')
        params.append(args.query.strip())
    if args.kind == 'event':
        if args.start:
            clauses.append('end_time >= %s')
            params.append(aware(args.start, zone))
        if args.end:
            clauses.append('start_time < %s')
            params.append(aware(args.end, zone))
    if args.kind == 'task' and args.done is not None:
        clauses.append('done = %s')
        params.append(args.done)
    where = ' WHERE ' + ' AND '.join(clauses) if clauses else ''
    order = 'start_time, id' if args.kind == 'event' else 'updated_at DESC, id'
    rows = db.fetch_all(f'SELECT {getattr(db, cols)} FROM {table}{where} ORDER BY {order} LIMIT %s OFFSET %s', params + [args.limit + 1, args.offset])
    more = len(rows) > args.limit
    rows = rows[:args.limit]
    # Bound content passed to the model. The actual preview always uses the full row.
    content_limit = min(3000, 24000 // max(1, len(rows)))
    for row in rows:
        for field in ('content', 'description'):
            if isinstance(row.get(field), str) and len(row[field]) > content_limit:
                row[field] = row[field][:content_limit]
                row['truncated'] = True
    return {'kind': args.kind, 'rows': rows, 'has_more': more, 'next_offset': args.offset + len(rows)}


def conflicts(db, fields, entity_id=None):
    if not fields:
        return []
    return db.fetch_all(
        'SELECT id, title, start_time, end_time FROM calendar_events '
        'WHERE start_time < %s AND end_time > %s AND (%s::uuid IS NULL OR id <> %s::uuid) '
        'ORDER BY start_time, id',
        [fields['end_time'], fields['start_time'], entity_id, entity_id],
    )


def availability(db, args: Period, zone):
    start, end = aware(args.start, zone), aware(args.end, zone)
    if end <= start or end - start > timedelta(days=31):
        raise ValueError('Availability range must be positive and at most 31 days')
    busy = db.fetch_all('SELECT id, title, start_time, end_time FROM calendar_events WHERE start_time < %s AND end_time > %s ORDER BY start_time, end_time', [end, start])
    if len(busy) > 200:
        raise ValueError('Too many events; use a shorter range')
    free, cursor = [], start
    for event in busy:
        event_start = max(start, aware(event['start_time'], zone))
        event_end = min(end, aware(event['end_time'], zone))
        if cursor < event_start:
            free.append({'start_time': cursor.isoformat(), 'end_time': event_start.isoformat()})
        cursor = max(cursor, event_end)
    if cursor < end:
        free.append({'start_time': cursor.isoformat(), 'end_time': end.isoformat()})
    return {'busy': busy, 'free': free, 'timezone': zone.key}


def productivity(db, args: Period, zone, lang: str):
    start, end = aware(args.start, zone), aware(args.end, zone)
    if end <= start or end - start > timedelta(days=365):
        raise ValueError('Period must be positive and at most 365 days')
    totals = db.fetch_one('SELECT count(*) FILTER (WHERE done) AS completed, count(*) FILTER (WHERE NOT done) AS pending, count(*) FILTER (WHERE done AND completed_at IS NULL) AS unknown FROM tasks')
    dates = db.fetch_all('SELECT (completed_at AT TIME ZONE %s)::date AS day, count(*) AS count FROM tasks WHERE done AND completed_at >= %s AND completed_at < %s GROUP BY 1', [zone.key, start, end])
    counts = {row['day']: row['count'] for row in dates}
    day = start.astimezone(zone).date()
    last = (end - timedelta(microseconds=1)).astimezone(zone).date()
    daily = []
    while day <= last:
        daily.append({'label': day.isoformat(), 'value': counts.get(day.isoformat(), 0)})
        day += timedelta(days=1)
    return Metrics(completed=totals['completed'], pending=totals['pending'], unknown_completion_date=totals['unknown'], completed_in_period=sum(counts.values()), start=start, end=end, daily=daily)


def prepare_fields(action: ActionInput, before: dict | None, zone):
    if action.operation == 'delete':
        return None
    fields = dict(DEFAULT_FIELDS[action.kind] if before is None else writable(action.kind, before))
    if action.operation == 'append':
        fields['content'] = fields['content'].rstrip() + '\n\n' + action.fields['content']
    else:
        changes = dict(action.fields)
        title = changes.pop('title', None) if action.kind == 'note' else None
        fields.update(changes)
        if title is not None:
            _, separator, body = fields['content'].partition('\n')
            fields['content'] = title + separator + body
    fields = FIELD_MODELS[action.kind].model_validate(fields).model_dump(mode='json', exclude_unset=True)
    if action.kind in ('task', 'event') and not (fields.get('title') or '').strip():
        raise ValueError('A title is required')
    if action.kind == 'event':
        if not fields.get('start_time') or not fields.get('end_time'):
            raise ValueError('Event requires start and end times')
        start, end = aware(fields['start_time'], zone), aware(fields['end_time'], zone)
        if end <= start:
            raise ValueError('Event end must be after start')
        fields.update(start_time=start.isoformat(), end_time=end.isoformat())
    return fields


def apply(db, kind, entity_id, before, after):
    """Only called by the approval executor inside its locked transaction."""
    if after is None:
        getattr(db, f'delete_{kind}')(entity_id)
        return None
    if before is None:
        if entity_id:  # Undo a deletion, preserving original identity and creation time.
            table, cols, _ = ENTITIES[kind]
            fields = {**after, 'id': entity_id, 'user_id': db.user_id}
            keys = list(fields)
            return db.fetch_one(f'INSERT INTO {table} ({", ".join(keys)}) VALUES ({", ".join(["%s"] * len(keys))}) RETURNING {getattr(db, cols)}', list(fields.values()))
        if kind == 'event':
            return db.create_event(after)
        return getattr(db, f'create_{kind}')(**after)
    fields = writable(kind, after)
    if kind == 'note':
        return db.update_note(entity_id, **fields)
    return getattr(db, f'update_{kind}')(entity_id, fields)
