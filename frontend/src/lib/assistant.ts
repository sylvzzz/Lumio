export type Kind = 'note' | 'task' | 'event'
export type Operation = 'create' | 'update' | 'append' | 'delete' | 'undo'
export interface EntityRef { kind: Kind; id: string }
export interface Fields {
  title?: string
  content?: string
  is_pinned?: boolean
  done?: boolean
  priority?: 'low' | 'normal' | 'high'
  due_date?: string | null
  description?: string
  start_time?: string
  end_time?: string
  all_day?: boolean
  color?: string
  id?: string
  created_at?: string
  updated_at?: string
  completed_at?: string | null
}
export interface Draft {
  kind: Kind
  operation: Exclude<Operation, 'undo'>
  entity_id?: string | null
  fields: Fields
  depends_on: number[]
}
export interface Conflict { id: string; title: string; start_time: string; end_time: string }
export interface Action {
  id: string
  kind: Kind
  operation: Operation
  entity_id: string | null
  before: Fields | null
  after: Fields | null
  depends_on: string[]
  conflicts: Conflict[]
  planned_conflicts: string[]
  undo_of?: { plan_id: string; action_id: string }
  undone_by?: string
  status?: 'success' | 'failed' | 'skipped'
  error?: string
}
export interface Plan {
  id: string
  chat_id: string
  revision: number
  status: 'pending' | 'cancelled' | 'expired' | 'completed' | 'partial' | 'failed'
  expires_at: string
  actions: Action[]
  results: Action[]
}
export interface Metrics {
  completed: number
  pending: number
  completed_in_period: number
  unknown_completion_date: number
  start: string
  end: string
  daily: { label: string; value: number }[]
}
export const visualTypes = ['text', 'info_card', 'note_card', 'task_card', 'task_list', 'checklist', 'event_card', 'calendar_view', 'agenda_view', 'bar_chart', 'line_chart', 'pie_chart', 'diagram', 'timeline', 'data_table', 'progress', 'form'] as const
export type VisualType = typeof visualTypes[number]
export interface VisualBlock {
  type: VisualType
  title: string
  text: string
  refs: EntityRef[]
  date?: string
  items: string[]
  columns: string[]
  rows: string[][]
  metrics?: Metrics
}
export interface PlanBlock { type: 'confirmation' | 'action_result'; plan_id: string }
export type Block = VisualBlock | PlanBlock

type Obj = Record<string, unknown>
const object = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const string = (v: unknown): v is string => typeof v === 'string'
const uuid = (v: unknown): v is string => string(v) && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const kind = (v: unknown): v is Kind => v === 'note' || v === 'task' || v === 'event'
const count = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const dateTime = (v: unknown): v is string => string(v) && Number.isFinite(Date.parse(v))
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(string)
const ref = (v: unknown): v is EntityRef => object(v) && kind(v.kind) && uuid(v.id)
const dateOnly = (v: unknown): v is string => string(v) && /^\d{4}-\d{2}-\d{2}$/.test(v) && dateTime(v)
const metric = (v: unknown): v is Metrics => object(v) && count(v.completed) && count(v.pending) && count(v.completed_in_period) && count(v.unknown_completion_date) && dateTime(v.start) && dateTime(v.end) && Array.isArray(v.daily) && v.daily.length <= 366 && v.daily.every(p => object(p) && dateOnly(p.label) && count(p.value))

export function parseBlocks(raw: unknown): (Block | null)[] {
  if (raw == null) return []
  if (!object(raw) || raw.version !== 1 || !Array.isArray(raw.components) || raw.components.length > 13) return [null]
  return raw.components.map((v: unknown) => {
    if (!object(v)) return null
    if ((v.type === 'confirmation' || v.type === 'action_result') && uuid(v.plan_id)) return v as unknown as PlanBlock
    if (!visualTypes.includes(v.type as VisualType) || !string(v.title) || !string(v.text) || !Array.isArray(v.refs) || !v.refs.every(ref) || !strings(v.items) || !strings(v.columns) || !Array.isArray(v.rows) || !v.rows.every(row => strings(row) && row.length === (v.columns as string[]).length)) return null
    if (v.date != null && !dateOnly(v.date)) return null
    if (['bar_chart', 'line_chart', 'pie_chart', 'progress'].includes(v.type as string) && !metric(v.metrics)) return null
    return v as unknown as VisualBlock
  })
}

const fields = (v: unknown, k: Kind): v is Fields => {
  if (!object(v)) return false
  if (k === 'note') return string(v.content) && typeof v.is_pinned === 'boolean'
  if (!string(v.title)) return false
  if (k === 'task') return typeof v.done === 'boolean' && ['low', 'normal', 'high'].includes(v.priority as string) && (v.due_date == null || dateOnly(v.due_date))
  return string(v.description) && dateTime(v.start_time) && dateTime(v.end_time) && typeof v.all_day === 'boolean' && string(v.color) && /^#[0-9a-f]{6}$/i.test(v.color)
}
const action = (v: unknown): v is Action => object(v) && uuid(v.id) && kind(v.kind) && ['create', 'update', 'append', 'delete', 'undo'].includes(v.operation as string) && (v.entity_id === null || uuid(v.entity_id)) && (v.before === null || fields(v.before, v.kind)) && (v.after === null || fields(v.after, v.kind)) && Array.isArray(v.depends_on) && v.depends_on.every(uuid) && strings(v.planned_conflicts) && Array.isArray(v.conflicts) && v.conflicts.every(c => object(c) && uuid(c.id) && string(c.title) && dateTime(c.start_time) && dateTime(c.end_time)) && (v.status === undefined || ['success', 'failed', 'skipped'].includes(v.status as string))

export function parsePlan(raw: unknown): Plan {
  if (!object(raw) || !uuid(raw.id) || !uuid(raw.chat_id) || !count(raw.revision) || !dateTime(raw.expires_at) || !['pending', 'cancelled', 'expired', 'completed', 'partial', 'failed'].includes(raw.status as string) || !Array.isArray(raw.actions) || !raw.actions.every(action) || !Array.isArray(raw.results) || !raw.results.every(action)) throw new Error('Invalid proposal')
  return raw as unknown as Plan
}

export function editableFields(kind: Kind, values: Fields): Fields {
  if (kind === 'note') return { content: values.content, is_pinned: values.is_pinned }
  if (kind === 'task') return { title: values.title, done: values.done, priority: values.priority, due_date: values.due_date }
  return { title: values.title, description: values.description, start_time: values.start_time, end_time: values.end_time, all_day: values.all_day, color: values.color }
}
