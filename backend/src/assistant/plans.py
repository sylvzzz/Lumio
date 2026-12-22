"""Durable, RLS-scoped proposals. Only an explicit decision can execute them."""
from datetime import datetime, timezone
from uuid import uuid4

from psycopg.types.json import Jsonb

from .schema import ActionInput, Decision, PlanComponent, StructuredMessage
from .tools import apply, conflicts, entity, prepare_fields, writable


class PlanError(ValueError):
    pass


def localized(lang, pt, en):
    return pt if lang == 'pt' else en


def structured(plan_id, result=False):
    return StructuredMessage(components=[PlanComponent(type='action_result' if result else 'confirmation', plan_id=plan_id)]).model_dump(mode='json', exclude_none=True)


def get_plan(db, plan_id, lock=False):
    plan = db.fetch_one('SELECT * FROM agent_plans WHERE id = %s' + (' FOR UPDATE' if lock else ''), [plan_id])
    if plan is None:
        raise PlanError('not_found')
    if plan['status'] == 'pending' and datetime.fromisoformat(plan['expires_at']) <= datetime.now(timezone.utc):
        plan['status'] = 'expired'
    return plan


def require_chat(db, chat_id):
    if not db.fetch_one('SELECT id FROM chats WHERE id = %s', [chat_id]):
        raise PlanError('not_found')


def prepare(db, drafts: list[ActionInput], zone):
    actions, entities = [], set()
    for index, draft in enumerate(drafts):
        if any(dependency >= index for dependency in draft.depends_on):
            raise PlanError('Dependencies must reference earlier actions')
        entity_id = str(draft.entity_id) if draft.entity_id else None
        if entity_id and (draft.kind, entity_id) in entities:
            raise PlanError('Combine changes to the same entity into one action')
        before = entity(db, draft.kind, entity_id) if entity_id else None
        if entity_id and before is None:
            raise PlanError('Entity not found')
        if entity_id:
            entities.add((draft.kind, entity_id))
        after = prepare_fields(db, draft, before, zone)
        actions.append({
            'id': str(uuid4()), 'kind': draft.kind, 'operation': draft.operation,
            'entity_id': entity_id, 'before': before, 'after': after,
            'depends_on': [actions[i]['id'] for i in dict.fromkeys(draft.depends_on)],
            'conflicts': conflicts(db, after, entity_id) if draft.kind == 'event' and after else [],
            'planned_conflicts': [],
        })
    for action in actions:
        if action['kind'] != 'event' or not action['after']:
            continue
        for other in actions:
            if other is action or other['kind'] != 'event' or not other['after']:
                continue
            a, b = action['after'], other['after']
            if a['start_time'] < b['end_time'] and b['start_time'] < a['end_time']:
                action['planned_conflicts'].append(b['title'])
    return actions


def create_plan(db, chat_id, drafts, zone, plan_id=None, *, actions=None):
    require_chat(db, chat_id)
    plan_id = str(plan_id or uuid4())
    existing = db.fetch_one('SELECT * FROM agent_plans WHERE id = %s', [plan_id])
    if existing:
        if existing['chat_id'] != str(chat_id):
            raise PlanError('not_found')
        return existing, False
    actions = actions if actions is not None else prepare(db, drafts, zone)
    if not actions:
        raise PlanError('No actions to approve')
    row = db.fetch_one('INSERT INTO agent_plans (id, user_id, chat_id, actions) VALUES (%s, %s, %s, %s) ON CONFLICT (id) DO NOTHING RETURNING *', [plan_id, db.user_id, chat_id, Jsonb(actions)])
    if row is None:
        existing = get_plan(db, plan_id)
        if existing['chat_id'] != str(chat_id):
            raise PlanError('not_found')
        return existing, False
    return row, True


def revise(db, plan_id, revision, drafts, zone):
    plan = get_plan(db, plan_id, lock=True)
    if plan['status'] != 'pending' or plan['revision'] != revision:
        raise PlanError('stale_proposal')
    if any(a.get('undo_of') for a in plan['actions']):
        raise PlanError('Undo proposals cannot be edited')
    # Editing a preview may change parameters, but cannot silently swap targets.
    old_targets = [(a['kind'], a['entity_id'], a['operation']) for a in plan['actions']]
    new_targets = [(a.kind, str(a.entity_id) if a.entity_id else None, a.operation) for a in drafts]
    old_targets = [(k, i, 'update' if op == 'append' else op) for k, i, op in old_targets]
    if old_targets != new_targets:
        raise PlanError('Proposal targets changed')
    actions = prepare(db, drafts, zone)
    return db.fetch_one('UPDATE agent_plans SET actions = %s, revision = revision + 1, expires_at = NOW() + INTERVAL \'30 minutes\' WHERE id = %s RETURNING *', [Jsonb(actions), plan_id])


def undo_proposal(db, plan_id, action_id, request_id):
    source = get_plan(db, plan_id)
    result = next((r for r in source['results'] if r['id'] == str(action_id) and r['status'] == 'success'), None)
    if not result or result.get('undo_of') or result.get('undone_by'):
        raise PlanError('undo_unavailable')
    kind, entity_id = result['kind'], result['entity_id']
    current = entity(db, kind, entity_id)
    if current != result['after']:
        raise PlanError('entity_changed')
    before = result['before']
    after = writable(kind, before)
    # Undoing a deletion restores the original ID and persisted business fields.
    if current is None and before:
        after['created_at'] = before['created_at']
    action = {
        'id': str(uuid4()), 'kind': kind, 'operation': 'undo', 'entity_id': entity_id,
        'before': current, 'after': after, 'depends_on': [],
        'conflicts': conflicts(db, after, entity_id) if kind == 'event' and after else [],
        'planned_conflicts': [], 'restore_completed_at': before.get('completed_at') if kind == 'task' and before else None,
        'undo_of': {'plan_id': str(plan_id), 'action_id': str(action_id)},
    }
    return create_plan(db, source['chat_id'], [], None, request_id, actions=[action])


def decide(db, plan_id, decision: Decision, lang, on_progress=None):
    # Serialize approvals per user, including calendar writes outside the chat.
    db.execute("SET LOCAL lock_timeout = '5s'")
    db.execute("SET LOCAL statement_timeout = '15s'")
    db.lock_workspace()
    plan = get_plan(db, plan_id, lock=True)
    if plan['status'] != 'pending':
        if plan['status'] == 'expired':
            db.execute("UPDATE agent_plans SET status = 'expired', resolved_at = NOW() WHERE id = %s AND status = 'pending'", [plan_id])
        return plan, False
    if plan['revision'] != decision.revision:
        raise PlanError('stale_proposal')
    if decision.decision == 'cancel':
        if decision.approved:
            raise PlanError('Invalid cancellation')
        row = db.fetch_one("UPDATE agent_plans SET status = 'cancelled', resolved_at = NOW() WHERE id = %s RETURNING *", [plan_id])
        return row, True
    approved = {str(i) for i in decision.approved}
    actions = plan['actions']
    if not approved or not approved.issubset({a['id'] for a in actions}):
        raise PlanError('Invalid approved actions')
    invalid = {}
    for action in actions:
        if action['id'] not in approved:
            continue
        kind, eid = action['kind'], action['entity_id']
        if kind == 'event' and action['after'] and conflicts(db, action['after'], eid) != action['conflicts']:
            invalid[action['id']] = 'calendar_changed'
    results, statuses = [], {}
    for action in actions:
        aid, kind, eid = action['id'], action['kind'], action['entity_id']
        result = {**action, 'executed_at': datetime.now(timezone.utc).isoformat()}
        if aid not in approved or any(statuses.get(dep) != 'success' for dep in action['depends_on']):
            result.update(status='skipped', error='not_approved' if aid not in approved else 'dependency_failed')
        else:
            try:
                with db.conn.transaction():  # savepoint isolates each failure
                    if aid in invalid:
                        raise PlanError(invalid[aid])
                    current = entity(db, kind, eid, lock=True) if eid else None
                    if current != action['before']:
                        raise PlanError('entity_changed')
                    undo = action.get('undo_of')
                    original_results = None
                    if undo:
                        original = get_plan(db, undo['plan_id'], lock=True)
                        original_results = original['results']
                        source = next((r for r in original_results if r['id'] == undo['action_id'] and r['status'] == 'success'), None)
                        if not source or source.get('undone_by'):
                            raise PlanError('undo_unavailable')
                    if on_progress:
                        on_progress(action)
                    actual = apply(db, kind, eid, current, action['after'])
                    actual_id = actual['id'] if actual else eid
                    if undo and kind == 'task' and actual:
                        db.execute('UPDATE tasks SET completed_at = %s WHERE id = %s', [action['restore_completed_at'], actual_id])
                    actual = entity(db, kind, actual_id) if actual_id else None
                    if (actual is None) != (action['after'] is None):
                        raise PlanError('verification_failed')
                    if actual and writable(kind, actual) != writable(kind, action['after']):
                        # PostgreSQL may normalize timestamps to a different equivalent offset.
                        from .tools import aware
                        left, right = writable(kind, actual), writable(kind, action['after'])
                        if kind == 'event':
                            for key in ('start_time', 'end_time'):
                                left[key], right[key] = aware(left[key], timezone.utc), aware(right[key], timezone.utc)
                        if left != right:
                            raise PlanError('verification_failed')
                    if original_results is not None:
                        source['undone_by'] = str(plan_id)
                        db.execute('UPDATE agent_plans SET results = %s WHERE id = %s', [Jsonb(original_results), undo['plan_id']])
                    result.update(status='success', entity_id=actual_id, after=actual)
            except PlanError as exc:
                result.update(status='failed', error=str(exc))
            except Exception:
                result.update(status='failed', error='operation_failed')
        statuses[aid] = result['status']
        results.append(result)
    successes = sum(r['status'] == 'success' for r in results)
    status = 'completed' if successes == len(results) else 'partial' if successes else 'failed'
    row = db.fetch_one('UPDATE agent_plans SET status = %s, results = %s, resolved_at = NOW() WHERE id = %s RETURNING *', [status, Jsonb(results), plan_id])
    text = localized(lang, f'{successes} de {len(results)} operações concluídas.', f'{successes} of {len(results)} operations completed.')
    components = structured(plan_id, result=True)
    from .schema import Component, Ref
    for kind, visual in [('note', 'note_card'), ('task', 'task_list'), ('event', 'calendar_view')]:
        refs = [Ref(kind=kind, id=r['entity_id']) for r in results if r['kind'] == kind and r['status'] == 'success' and r['after']]
        if refs:
            block = Component(type=visual, refs=refs)
            if kind == 'event':
                event = next(r['after'] for r in results if r['kind'] == kind and r['status'] == 'success' and r['after'])
                block.date = datetime.fromisoformat(event['start_time']).date()
            components['components'].append(block.model_dump(mode='json', exclude_none=True))
    db.append_assistant(plan['chat_id'], text, components)
    return row, True
