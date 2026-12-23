import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseBlocks, parsePlan } from '../src/lib/assistant.ts'

const id = '11111111-1111-4111-8111-111111111111'
const base = { type: 'task_card', title: '', text: '', refs: [{ kind: 'task', id }], items: [], columns: [], rows: [] }

test('legacy text messages and future/invalid components have safe fallbacks', () => {
  assert.deepEqual(parseBlocks(undefined), [])
  assert.deepEqual(parseBlocks(null), [])
  assert.deepEqual(parseBlocks({ version: 2, components: [base] }), [base])
  assert.deepEqual(parseBlocks({ version: 1, components: [{ type: 'html', html: '<script>bad()</script>' }, base] }), [null, base])
  assert.deepEqual(parseBlocks({ version: 1, components: [{ ...base, refs: [{ kind: 'task', id: 'invalid' }] }] }), [null])
})

test('GenUI rejects unsupported or oversized payloads and validates trusted nutrition data', () => {
  const nutrition = { type: 'nutrition_summary', title: 'Today', text: '', refs: [], items: [], columns: [], rows: [], calories_consumed: 900, calories_target: 2000, protein_g: 30, protein_target_g: 100, carbs_g: 90, carbs_target_g: 250, fat_g: 20, fat_target_g: 67 }
  assert.deepEqual(parseBlocks({ version: 2, components: [nutrition] }), [nutrition])
  assert.deepEqual(parseBlocks({ version: 2, components: [{ ...nutrition, protein_g: '30' }] }), [null])
  assert.deepEqual(parseBlocks({ version: 2, components: [base], padding: 'x'.repeat(66000) }), [null])
})

test('chart schemas require valid finite backend metrics', () => {
  const chart = { ...base, type: 'bar_chart', refs: [] }
  assert.deepEqual(parseBlocks({ version: 1, components: [chart] }), [null])
  const metrics = { completed: 2, pending: 1, completed_in_period: 1, unknown_completion_date: 0, start: '2026-12-19T00:00:00Z', end: '2026-12-20T00:00:00Z', daily: [{ label: '2026-12-19', value: 1 }] }
  assert.deepEqual(parseBlocks({ version: 1, components: [{ ...chart, metrics }] }), [{ ...chart, metrics }])
  assert.deepEqual(parseBlocks({ version: 1, components: [{ ...chart, metrics: { ...metrics, completed: -1 } }] }), [null])
  const series = [{ name: 'Calories', points: [{ label: '2026-12-19', value: 1250.5 }] }]
  const area = { ...base, type: 'area_chart', refs: [], chart_series: series }
  assert.deepEqual(parseBlocks({ version: 2, components: [area] }), [area])
  const donut = { ...base, type: 'donut_chart', refs: [], chart_series: [{ name: 'Protein', points: [{ label: 'Today', value: 80 }] }] }
  assert.deepEqual(parseBlocks({ version: 2, components: [donut] }), [donut])
  assert.deepEqual(parseBlocks({ version: 2, components: [{ ...area, chart_series: [{ name: 'Calories', points: [{ label: 'Bad', value: -1 }] }] }] }), [null])
  const kpi = { ...base, type: 'kpi_card', refs: [], kpis: [{ label: 'Calories', value: 1200, unit: 'kcal' }] }
  assert.deepEqual(parseBlocks({ version: 2, components: [kpi] }), [kpi])
  assert.deepEqual(parseBlocks({ version: 2, components: [{ ...kpi, kpis: [{ label: 'Calories', value: Infinity, unit: 'kcal' }] }] }), [null])
  const slots = { ...base, type: 'available_slots', refs: [], slot_options: [{ start_time: '2026-12-24T18:00:00+00:00', end_time: '2026-12-24T19:00:00+00:00', timezone: 'Europe/Lisbon' }] }
  assert.deepEqual(parseBlocks({ version: 2, components: [slots] }), [slots])
  assert.deepEqual(parseBlocks({ version: 2, components: [{ ...slots, slot_options: [{ ...slots.slot_options[0], end_time: '2026-12-24T17:00:00+00:00' }] }] }), [null])
})

test('approval schema rejects invalid action or revision', () => {
  const action = { id, kind: 'task', operation: 'create', entity_id: null, before: null, after: { title: 'Preview', done: false, priority: 'normal', due_date: null }, depends_on: [], conflicts: [], planned_conflicts: [] }
  const plan = { id, chat_id: id, revision: 1, status: 'pending', expires_at: '2026-12-20T18:00:00Z', actions: [action], results: [] }
  assert.deepEqual(parsePlan(plan), plan)
  assert.throws(() => parsePlan({ ...plan, actions: [{ ...action, after: { ...action.after, priority: 'other' } }] }))
  assert.throws(() => parsePlan({ ...plan, revision: '1' }))
})
