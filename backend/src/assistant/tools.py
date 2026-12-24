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
    if kind == 'meal':
        return db.get_meal(entity_id)
    if kind == 'nutrition_goals':
        return db.nutrition_goals()
    if kind == 'fitness_profile':
        return db.fitness_profile()
    if kind == 'workout_template':
        return db.workout_template(entity_id, lock=lock)
    if kind == 'meal_plan':
        return db.meal_plan(entity_id, lock=lock)
    if kind == 'shopping_list':
        return db.get_shopping_list(entity_id)
    if kind == 'training_plan':
        return db.training_plan(entity_id, lock=lock)
    table, cols, _ = ENTITIES[kind]
    return db.fetch_one(f'SELECT {getattr(db, cols)} FROM {table} WHERE id = %s' + (' FOR UPDATE' if lock else ''), [entity_id])


def writable(kind, row):
    if row is None:
        return None
    # Normalize database UUIDs, Decimal values and datetimes to the same
    # canonical JSON representation used when the approval was prepared.
    if kind == 'meal_plan':
        return {'title': row['title'], 'start_date': str(row['start_date']), 'end_date': str(row['end_date']),
                'source_document_id': str(row['source_document_id']) if row.get('source_document_id') else None,
                'meals': [{'planned_date': str(meal['planned_date']), 'meal_type': meal['meal_type'], 'title': meal['title'],
                           'items': [{'food_id': str(item['food_id']), 'quantity_g': float(item['quantity_g'])} for item in meal['items']]} for meal in row['meals']]}
    if kind == 'shopping_list':
        return {'title':row['title'],'start_date':str(row['start_date']),'end_date':str(row['end_date']),
                'plan_id':str(row['plan_id']) if row.get('plan_id') else None,'save_note':bool(row.get('save_note',row.get('note_id'))),
                'shopping_items':[{'food_id':str(item['food_id']) if item.get('food_id') else None,'food_name':item['food_name'],'source':item['source'],'source_id':item.get('source_id'),'quantity_g':float(item['quantity_g']) if item.get('quantity_g') is not None else None} for item in row.get('items',row.get('shopping_items',[]))]}
    if kind == 'training_plan':
        return {'title': row['title'], 'objective': row['objective'], 'starts_on': str(row['starts_on']), 'duration_weeks': row['duration_weeks'],
                'sessions': [{'week_number': session['week_number'], 'weekday': session['weekday'], 'title': session['title'], 'estimated_minutes': session['estimated_minutes'],
                              'exercises': [{'exercise_id': str(item['exercise_id']), 'target_sets': item['target_sets'], 'rep_min': item['rep_min'], 'rep_max': item['rep_max'], 'target_weight_kg': item['target_weight_kg'], 'rest_seconds': item['rest_seconds']} for item in session['exercises']]} for session in row['sessions']]}
    return FIELD_MODELS[kind].model_validate(
        {key: row.get(key) for key in FIELD_MODELS[kind].model_fields}
    ).model_dump(mode='json', exclude_unset=False)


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


def compare_periods(db, args, zone):
    """Deterministic matched-period stats; unlogged nutrition days remain unknown."""
    result = {'current': {}, 'previous': {}, 'changes': {}, 'ranges': {
        'current': [args.current_start.isoformat(), args.current_end.isoformat()],
        'previous': [args.previous_start.isoformat(), args.previous_end.isoformat()]}}
    for label, start, end in (('current', args.current_start, args.current_end), ('previous', args.previous_start, args.previous_end)):
        if args.domain in ('all', 'nutrition'):
            rows = db.fetch_all("SELECT (eaten_at AT TIME ZONE %s)::date AS day,SUM(calories) AS calories,SUM(protein_g) AS protein_g,SUM(carbs_g) AS carbs_g,SUM(fat_g) AS fat_g FROM meal_entries WHERE (eaten_at AT TIME ZONE %s)::date BETWEEN %s AND %s GROUP BY 1 ORDER BY 1", [zone.key, zone.key, start, end])
            days = len(rows)
            result[label]['nutrition_logged_days'] = days
            for key in ('calories', 'protein_g', 'carbs_g', 'fat_g'):
                result[label]['average_' + key] = round(sum(float(row[key] or 0) for row in rows) / days, 1) if days else None
        if args.domain in ('all', 'workouts'):
            row = db.fetch_one("SELECT COUNT(DISTINCT s.id)::int AS sessions,COUNT(ws.id)::int AS sets,COALESCE(SUM(ws.weight_kg*ws.reps) FILTER (WHERE e.category='strength' AND ws.weight_kg>0),0) AS strength_volume FROM workout_sessions s LEFT JOIN workout_exercises we ON we.session_id=s.id LEFT JOIN exercises e ON e.id=we.exercise_id LEFT JOIN workout_sets ws ON ws.workout_exercise_id=we.id WHERE s.ended_at IS NOT NULL AND (s.started_at AT TIME ZONE %s)::date BETWEEN %s AND %s", [zone.key, start, end])
            result[label].update({'workouts': row['sessions'], 'completed_sets': row['sets'], 'strength_volume_kg_reps': round(float(row['strength_volume']), 1)})
            weights = db.weight_entries(start, end)
            result[label]['weight_entries'] = len(weights)
            result[label]['weight_change_kg'] = round(float(weights[0]['weight_kg']) - float(weights[-1]['weight_kg']), 1) if len(weights) >= 2 else None
        if args.domain in ('all', 'productivity'):
            row = db.fetch_one("SELECT COUNT(*)::int AS completed_tasks FROM tasks WHERE done=TRUE AND (completed_at AT TIME ZONE %s)::date BETWEEN %s AND %s", [zone.key, start, end])
            result[label]['completed_tasks'] = row['completed_tasks']
    for key, current in result['current'].items():
        previous = result['previous'].get(key)
        if current is not None and previous is not None:
            result['changes'][key] = {'absolute': round(current - previous, 1), 'percent': round((current - previous) / abs(previous) * 100, 1) if previous and key != 'weight_change_kg' else None}
    return result


def prepare_fields(db, action: ActionInput, before: dict | None, zone):
    if action.operation == 'delete':
        return None
    if action.kind == 'meal':
        from src.fitness import scale_nutrients
        fields = {} if before is None else writable('meal', before)
        fields.update(action.fields)
        if fields.get('recipe_id'):
            recipe = db.fitness_recipe(str(fields['recipe_id']))
            if not recipe:
                raise ValueError('Saved recipe no longer exists')
            servings = float(fields.get('recipe_servings') or 0)
            if servings <= 0 or not fields.get('meal_type'):
                raise ValueError('Recipe logging requires servings and a meal type')
            totals = {key: sum(float(item[f'{key}_per_100g']) * float(item['quantity_g']) / 100 for item in recipe['items']) for key in ('calories', 'protein', 'carbs', 'fat')}
            amount = servings / float(recipe['servings'])
            return {'food_name': recipe['name'], 'quantity_g': round(sum(float(item['quantity_g']) for item in recipe['items']) * amount, 2),
                    'meal_type': fields['meal_type'], 'eaten_at': aware(fields.get('eaten_at') or datetime.now(zone), zone).isoformat(),
                    'source': 'manual', 'source_id': str(recipe['id']),
                    'calories': round(totals['calories'] * amount, 2), 'protein_g': round(totals['protein'] * amount, 2),
                    'carbs_g': round(totals['carbs'] * amount, 2), 'fat_g': round(totals['fat'] * amount, 2)}
        planned_item = db.planned_meal_item(str(fields['source_planned_item_id'])) if fields.get('source_planned_item_id') else None
        if fields.get('source_planned_item_id') and not planned_item:
            raise ValueError('Planned meal item no longer exists')
        if planned_item:
            fields.setdefault('food_id', planned_item['food_id'])
            fields.setdefault('quantity_g', planned_item['quantity_g'])
            fields.setdefault('meal_type', planned_item['meal_type'])
        if not fields.get('food_id') or not fields.get('quantity_g') or not fields.get('meal_type'):
            raise ValueError('Meal requires a verified food, quantity and type')
        food = db.get_fitness_food(str(fields['food_id'])) if planned_item is None else planned_item
        if food is None:
            raise ValueError('Verified food no longer exists')
        eaten_at = fields.get('eaten_at')
        if eaten_at is None:
            eaten_at = datetime.now(zone)
        eaten_at = aware(eaten_at, zone)
        nutrients = ({key: float(food[key]) for key in ('calories', 'protein_g', 'carbs_g', 'fat_g')} if planned_item is None else
                     {'calories': float(food['calories_per_100g']), 'protein_g': float(food['protein_per_100g']), 'carbs_g': float(food['carbs_per_100g']), 'fat_g': float(food['fat_per_100g'])})
        return {'food_id': str(food['id']), 'food_name': food['name'], 'source': food['source'],
                'source_id': food['source_id'], 'quantity_g': fields['quantity_g'],
                'meal_type': fields['meal_type'], 'eaten_at': eaten_at.isoformat(),
                'source_planned_item_id': fields.get('source_planned_item_id'),
                **scale_nutrients(nutrients, fields['quantity_g'])}
    if action.kind == 'meal_plan':
        from src.fitness import prepare_meal_plan
        fields = {} if before is None else writable('meal_plan', before)
        fields.update(action.fields)
        return prepare_meal_plan(db, fields)
    if action.kind == 'shopping_list':
        from datetime import date
        fields = dict(action.fields)
        start, end = date.fromisoformat(fields['start_date']), date.fromisoformat(fields['end_date'])
        if end < start or (end - start).days > 90:
            raise ValueError('Shopping list range must be within 90 days')
        if fields.get('plan_id') and not db.meal_plan(str(fields['plan_id'])):
            raise ValueError('Shopping list source plan is not available')
        fields['plan_id'] = str(fields['plan_id']) if fields.get('plan_id') else None
        fields['title'] = fields['title'].strip()
        aggregate = db.shopping_list(start.isoformat(),end.isoformat(),[fields['plan_id']] if fields['plan_id'] else None)
        fields['shopping_items'] = [{'food_id':str(item['food_id']) if item.get('food_id') else None,'food_name':item['food_name'],'source':item['source'],'source_id':item.get('source_id'),'quantity_g':float(item['quantity_g']) if item.get('quantity_g') is not None else None} for item in aggregate]
        return fields
    if action.kind == 'training_plan':
        from src.fitness import prepare_training_plan
        fields = {} if before is None else writable('training_plan', before)
        fields.update(action.fields)
        return prepare_training_plan(db, fields)
    if action.kind in ('nutrition_goals', 'fitness_profile'):
        fields = writable(action.kind, before)
    elif action.kind == 'workout_template':
        fields = {} if before is None else writable(action.kind, before)
    else:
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
    if action.kind == 'workout_template':
        if not (fields.get('title') or '').strip() or not fields.get('exercise_ids'):
            raise ValueError('Workout template requires a title and exercises')
        catalogue = db.list_exercises(limit=1000)
        available = {str(item['id']) for item in catalogue}
        if any(str(item) not in available for item in fields['exercise_ids']) or len(set(fields['exercise_ids'])) != len(fields['exercise_ids']):
            raise ValueError('Workout template contains unavailable or duplicate exercise IDs')
        exercise_names = {str(item['id']): item['name'] for item in catalogue}
        fields['exercise_names'] = [exercise_names[str(item)] for item in fields['exercise_ids']]
    if action.kind in ('task', 'event') and not (fields.get('title') or '').strip():
        raise ValueError('A title is required')
    if action.kind == 'event':
        if not fields.get('start_time') or not fields.get('end_time'):
            raise ValueError('Event requires start and end times')
        start, end = aware(fields['start_time'], zone), aware(fields['end_time'], zone)
        if end <= start:
            raise ValueError('Event end must be after start')
        fields.update(start_time=start.isoformat(), end_time=end.isoformat())
        if action.operation != 'create' and 'training_session_id' in action.fields:
            raise ValueError('A training session link can only be set when scheduling a workout')
        if action.operation == 'create' and fields.get('training_session_id'):
            session = db.training_session(str(fields['training_session_id']))
            if not session:
                raise ValueError('Training session was not found or is not owned by this user')
            if session.get('calendar_event_id'):
                raise ValueError('Training session already has a calendar event')
            fields['training_session_id'] = str(fields['training_session_id'])
    return fields


def apply(db, kind, entity_id, before, after):
    """Only called by the approval executor inside its locked transaction."""
    if after is None:
        if kind == 'workout_template':
            db.delete_workout_template(entity_id)
            return None
        if kind == 'meal_plan':
            db.delete_meal_plan(entity_id)
            return None
        if kind == 'shopping_list':
            db.delete_shopping_list(entity_id)
            return None
        if kind == 'training_plan':
            db.delete_training_plan(entity_id)
            return None
        getattr(db, f'delete_{kind}')(entity_id)
        return None
    if before is None:
        if entity_id:  # Undo a deletion, preserving original identity and creation time.
            if kind == 'workout_template':
                return db.restore_workout_template(entity_id, after)
            if kind == 'meal_plan':
                return db.restore_meal_plan(entity_id, after)
            if kind == 'training_plan':
                return db.restore_training_plan(entity_id, after)
            if kind == 'meal':
                fields = dict(after)
                fields['eaten_at'] = datetime.fromisoformat(fields['eaten_at'])
                return db.restore_meal(entity_id, fields)
            table, cols, _ = ENTITIES[kind]
            fields = {**after, 'id': entity_id, 'user_id': db.user_id}
            keys = list(fields)
            return db.fetch_one(f'INSERT INTO {table} ({", ".join(keys)}) VALUES ({", ".join(["%s"] * len(keys))}) RETURNING {getattr(db, cols)}', list(fields.values()))
        if kind == 'event':
            return db.create_event(after)
        if kind == 'meal':
            fields = dict(after)
            fields['eaten_at'] = datetime.fromisoformat(fields['eaten_at'])
            return db.create_meal(fields)
        if kind == 'workout_template':
            return db.save_workout_template(after['title'], after['exercise_ids'])
        if kind == 'meal_plan':
            return db.save_meal_plan(after['title'], after['start_date'], after['end_date'], after['meals'], after.get('source_document_id'))
        if kind == 'shopping_list':
            return db.create_shopping_list(after['title'],after['start_date'],after['end_date'],after.get('plan_id'),after.get('save_note',False))
        if kind == 'training_plan':
            return db.save_training_plan(after['title'],after['objective'],after['starts_on'],after['duration_weeks'],after['sessions'])
        return getattr(db, f'create_{kind}')(**after)
    fields = writable(kind, after)
    if kind == 'note':
        return db.update_note(entity_id, **fields)
    if kind == 'meal':
        fields['eaten_at'] = datetime.fromisoformat(fields['eaten_at'])
        return db.update_meal(entity_id, fields)
    if kind == 'nutrition_goals':
        return db.update_nutrition_goals(fields)
    if kind == 'fitness_profile':
        return db.update_fitness_profile(fields)
    if kind == 'workout_template':
        return db.save_workout_template(fields['title'], fields['exercise_ids'], entity_id)
    if kind == 'meal_plan':
        return db.save_meal_plan(fields['title'], fields['start_date'], fields['end_date'], fields['meals'], fields.get('source_document_id'), entity_id)
    if kind == 'training_plan':
        return db.save_training_plan(fields['title'],fields['objective'],fields['starts_on'],fields['duration_weeks'],fields['sessions'],entity_id)
    return getattr(db, f'update_{kind}')(entity_id, fields)
