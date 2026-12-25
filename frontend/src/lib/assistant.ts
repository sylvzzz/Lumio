export type Kind = 'note' | 'task' | 'event' | 'meal' | 'meal_plan' | 'shopping_list' | 'training_plan' | 'nutrition_goals' | 'fitness_profile' | 'workout_template'
export interface PlannedItem { id?: string; food_id: string; food_name?: string; quantity_g: number; source?: string; source_id?: string | null; calories_per_100g?: number; protein_per_100g?: number; carbs_per_100g?: number; fat_per_100g?: number }
export interface PlannedMealFields { id?: string; planned_date: string; meal_type: 'breakfast' | 'lunch' | 'dinner' | 'snack'; title: string; items: PlannedItem[] }
export interface TrainingExerciseFields { exercise_id: string; target_sets: number; rep_min: number; rep_max: number; target_weight_kg: number | null; rest_seconds: number; name?: string; muscle_group?: string }
export interface TrainingSessionFields { id?: string; week_number: number; weekday: number; title: string; estimated_minutes: number; exercises: TrainingExerciseFields[] }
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
  food_id?: string
  food_name?: string
  meal_type?: 'breakfast' | 'lunch' | 'dinner' | 'snack'
  quantity_g?: number
  eaten_at?: string
  calories?: number
  protein_g?: number
  carbs_g?: number
  fat_g?: number
  source?: string
  source_id?: string | null
  plan_id?: string | null
  save_note?: boolean
  shopping_items?: { food_id: string | null; food_name: string; source: string; source_id?: string | null; quantity_g: number | null }[]
  training_session_id?: string | null
  age?: number | null
  height_cm?: number | null
  weight_kg?: number | null
  objectives?: string[]
  activity_level?: string | null
  dietary_restrictions?: string[]
  allergies?: string[]
  dietary_preferences?: string[]
  training_experience?: string | null
  available_equipment?: string[]
  preferred_training_days?: number[]
  preferred_workout_minutes?: number | null
  measurement_system?: 'metric' | 'imperial'
  exercise_ids?: string[]
  exercise_names?: string[]
  start_date?: string
  end_date?: string
  source_document_id?: string | null
  meals?: PlannedMealFields[]
  objective?: string
  starts_on?: string
  duration_weeks?: number
  sessions?: TrainingSessionFields[]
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
export const visualTypes = ['text', 'info_card', 'note_card', 'note_preview', 'document_preview', 'source_citation', 'task_card', 'task_list', 'checklist', 'event_card', 'calendar_view', 'agenda_view', 'available_slots', 'bar_chart', 'line_chart', 'area_chart', 'pie_chart', 'donut_chart', 'diagram', 'timeline', 'data_table', 'comparison_table', 'progress', 'kpi_card', 'workout_plan', 'meal_plan', 'shopping_list', 'form', 'quick_actions', 'nutrition_summary', 'gmail_results', 'gmail_thread', 'email_reply', 'connect_gmail'] as const
export type VisualType = typeof visualTypes[number]
export interface VisualBlock {
  type: VisualType
  title: string
  text: string
  refs: EntityRef[]
  source_ids?: number[]
  date?: string
  items: string[]
  columns: string[]
  rows: string[][]
  metrics?: Metrics
  chart_series?: { name: string; points: { label: string; value: number }[] }[]
  kpis?: { label: string; value: number; unit: string }[]
  slot_options?: { start_time: string; end_time: string; timezone: string }[]
  calories_consumed?: number
  calories_target?: number | null
  protein_g?: number
  protein_target_g?: number | null
  carbs_g?: number
  carbs_target_g?: number | null
  fat_g?: number
  fat_target_g?: number | null
  thread_id?: string
  emails?: GmailEmail[]
  query?: string | null
  next_page_token?: string | null
  result_count_estimate?: number | null
}
export interface GmailEmail { id: string; thread_id: string; sender: string; to_recipients?: string[]; cc_recipients?: string[]; subject: string; date: string; snippet: string; has_attachments: boolean; attachments?: { filename: string; mime_type: string }[]; is_unread: boolean; view_url?: string | null }
export interface PlanBlock { type: 'confirmation' | 'action_result'; plan_id: string }
export type Block = VisualBlock | PlanBlock

type Obj = Record<string, unknown>
const object = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const string = (v: unknown): v is string => typeof v === 'string'
const uuid = (v: unknown): v is string => string(v) && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const kind = (v: unknown): v is Kind => ['note', 'task', 'event', 'meal', 'meal_plan', 'shopping_list', 'training_plan', 'nutrition_goals', 'fitness_profile', 'workout_template'].includes(v as string)
const count = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const dateTime = (v: unknown): v is string => string(v) && Number.isFinite(Date.parse(v))
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(string)
const ref = (v: unknown): v is EntityRef => object(v) && kind(v.kind) && uuid(v.id)
const dateOnly = (v: unknown): v is string => string(v) && /^\d{4}-\d{2}-\d{2}$/.test(v) && dateTime(v)
const metric = (v: unknown): v is Metrics => object(v) && count(v.completed) && count(v.pending) && count(v.completed_in_period) && count(v.unknown_completion_date) && dateTime(v.start) && dateTime(v.end) && Array.isArray(v.daily) && v.daily.length <= 366 && v.daily.every(p => object(p) && dateOnly(p.label) && count(p.value))

export function parseBlocks(raw: unknown): (Block | null)[] {
  if (raw == null) return []
  if (!object(raw) || ![1, 2].includes(raw.version as number) || !Array.isArray(raw.components) || raw.components.length > 13) return [null]
  try { if (JSON.stringify(raw).length > 65536) return [null] } catch { return [null] }
  return raw.components.map((v: unknown) => {
    if (!object(v)) return null
    if ((v.type === 'confirmation' || v.type === 'action_result') && uuid(v.plan_id)) return v as unknown as PlanBlock
    if (!visualTypes.includes(v.type as VisualType) || !string(v.title) || v.title.length > 200 || !string(v.text) || v.text.length > 4000 || !Array.isArray(v.refs) || v.refs.length > 50 || !v.refs.every(ref) || !strings(v.items) || v.items.length > 30 || v.items.some(item => item.length > 500) || !strings(v.columns) || v.columns.length > 8 || !Array.isArray(v.rows) || v.rows.length > 30 || !v.rows.every(row => strings(row) && row.length === (v.columns as string[]).length && row.every(cell => cell.length <= 500)) || (v.source_ids != null && (!Array.isArray(v.source_ids) || v.source_ids.length > 10 || !v.source_ids.every(id => Number.isInteger(id) && id >= 0 && id <= 9)))) return null
    if (v.date != null && !dateOnly(v.date)) return null
    if (v.thread_id != null && (!string(v.thread_id) || !/^[A-Za-z0-9_-]{1,200}$/.test(v.thread_id))) return null
    if (v.query != null && (!string(v.query) || v.query.length > 500) || v.next_page_token != null && (!string(v.next_page_token) || v.next_page_token.length > 2000) || v.result_count_estimate != null && (!count(v.result_count_estimate))) return null
    if (['gmail_results', 'gmail_thread'].includes(v.type as string) && (!Array.isArray(v.emails) || v.emails.length > 10 || !v.emails.every(item => object(item) && string(item.id) && string(item.thread_id) && string(item.sender) && (item.to_recipients == null || strings(item.to_recipients) && item.to_recipients.length <= 20) && (item.cc_recipients == null || strings(item.cc_recipients) && item.cc_recipients.length <= 20) && string(item.subject) && string(item.date) && string(item.snippet) && typeof item.has_attachments === 'boolean' && typeof item.is_unread === 'boolean' && (item.attachments == null || Array.isArray(item.attachments) && item.attachments.length <= 10 && item.attachments.every(file => object(file) && string(file.filename) && string(file.mime_type))) && (item.view_url == null || string(item.view_url) && /^https:\/\/mail\.google\.com\//.test(item.view_url))))) return null
    const chart = ['bar_chart', 'line_chart', 'area_chart', 'pie_chart', 'donut_chart'].includes(v.type as string)
    const chartSeries = Array.isArray(v.chart_series) && v.chart_series.length > 0 && v.chart_series.length <= 8 && v.chart_series.every(series => object(series) && string(series.name) && series.name.length <= 80 && Array.isArray(series.points) && series.points.length > 0 && series.points.length <= 90 && series.points.every(point => object(point) && string(point.label) && point.label.length <= 100 && typeof point.value === 'number' && Number.isFinite(point.value) && point.value >= 0 && point.value <= 100000000))
    if (chart && !chartSeries && !metric(v.metrics)) return null
    if (v.type === 'kpi_card' && (!Array.isArray(v.kpis) || v.kpis.length < 1 || v.kpis.length > 6 || !v.kpis.every(item => object(item) && string(item.label) && item.label.length <= 80 && typeof item.value === 'number' && Number.isFinite(item.value) && item.value >= 0 && string(item.unit) && item.unit.length <= 20))) return null
    if (v.type === 'available_slots' && (!Array.isArray(v.slot_options) || v.slot_options.length < 1 || v.slot_options.length > 24 || !v.slot_options.every(slot => object(slot) && dateTime(slot.start_time) && dateTime(slot.end_time) && string(slot.timezone) && slot.timezone.length <= 80 && Date.parse(slot.end_time) > Date.parse(slot.start_time)))) return null
    if (v.type === 'nutrition_summary') {
      const amounts = ['calories_consumed','protein_g','carbs_g','fat_g']
      const targets = ['calories_target','protein_target_g','carbs_target_g','fat_target_g']
      if (!amounts.every(key => typeof v[key] === 'number' && Number.isFinite(v[key]) && (v[key] as number) >= 0 && (v[key] as number) <= 100000) || !targets.every(key => v[key] == null || typeof v[key] === 'number' && Number.isFinite(v[key]) && (v[key] as number) >= 0 && (v[key] as number) <= 100000)) return null
    }
    return v as unknown as VisualBlock
  })
}

const fields = (v: unknown, k: Kind): v is Fields => {
  if (!object(v)) return false
  if (k === 'note') return string(v.content) && typeof v.is_pinned === 'boolean'
  if (k === 'meal') return string(v.food_id) && string(v.food_name) && typeof v.quantity_g === 'number' && v.quantity_g > 0 && ['breakfast', 'lunch', 'dinner', 'snack'].includes(v.meal_type as string) && dateTime(v.eaten_at) && [v.calories, v.protein_g, v.carbs_g, v.fat_g].every(x => typeof x === 'number' && Number.isFinite(x) && x >= 0) && ['manual', 'open_food_facts', 'usda_fdc'].includes(v.source as string)
  if (k === 'meal_plan') return string(v.title) && dateOnly(v.start_date) && dateOnly(v.end_date) && Array.isArray(v.meals) && v.meals.every(m => object(m) && dateOnly(m.planned_date) && ['breakfast', 'lunch', 'dinner', 'snack'].includes(m.meal_type as string) && string(m.title) && Array.isArray(m.items) && m.items.every(i => object(i) && string(i.food_id) && string(i.food_name) && typeof i.quantity_g === 'number' && typeof i.calories_per_100g === 'number' && typeof i.protein_per_100g === 'number' && typeof i.carbs_per_100g === 'number' && typeof i.fat_per_100g === 'number'))
  if (k === 'training_plan') return string(v.title) && string(v.objective) && dateOnly(v.starts_on) && typeof v.duration_weeks === 'number' && Array.isArray(v.sessions) && v.sessions.every(s => object(s) && Number.isInteger(s.week_number) && Number.isInteger(s.weekday) && string(s.title) && typeof s.estimated_minutes === 'number' && Array.isArray(s.exercises) && s.exercises.every(e => object(e) && string(e.exercise_id) && typeof e.target_sets === 'number' && typeof e.rep_min === 'number' && typeof e.rep_max === 'number' && typeof e.rest_seconds === 'number'))
  if (k === 'nutrition_goals') return typeof v.calories === 'number' && typeof v.protein_g === 'number' && typeof v.carbs_g === 'number' && typeof v.fat_g === 'number'
  if (k === 'fitness_profile') return (v.age == null || typeof v.age === 'number') && (v.height_cm == null || typeof v.height_cm === 'number') && (v.weight_kg == null || typeof v.weight_kg === 'number') && strings(v.objectives) && (v.activity_level == null || string(v.activity_level)) && strings(v.dietary_restrictions) && strings(v.allergies) && strings(v.dietary_preferences) && (v.training_experience == null || string(v.training_experience)) && strings(v.available_equipment) && Array.isArray(v.preferred_training_days) && v.preferred_training_days.every(x => Number.isInteger(x) && x >= 0 && x <= 6) && (v.preferred_workout_minutes == null || typeof v.preferred_workout_minutes === 'number') && (v.measurement_system === 'metric' || v.measurement_system === 'imperial')
  if (k === 'workout_template') return string(v.title) && strings(v.exercise_ids) && strings(v.exercise_names)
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
  if (kind === 'event') return { title: values.title, description: values.description, start_time: values.start_time, end_time: values.end_time, all_day: values.all_day, color: values.color, training_session_id: values.training_session_id }
  if (kind === 'meal') return { food_id: values.food_id, quantity_g: values.quantity_g, meal_type: values.meal_type, eaten_at: values.eaten_at }
  if (kind === 'meal_plan') return { title: values.title, start_date: values.start_date, end_date: values.end_date, source_document_id: values.source_document_id, meals: values.meals?.map(meal => ({ planned_date: meal.planned_date, meal_type: meal.meal_type, title: meal.title, items: meal.items.map(item => ({ food_id: item.food_id, quantity_g: item.quantity_g })) })) }
  if (kind === 'shopping_list') return { title: values.title, start_date: values.start_date, end_date: values.end_date, plan_id: values.plan_id, save_note: values.save_note }
  if (kind === 'training_plan') return { title: values.title, objective: values.objective, starts_on: values.starts_on, duration_weeks: values.duration_weeks, sessions: values.sessions?.map(session => ({ week_number: session.week_number, weekday: session.weekday, title: session.title, estimated_minutes: session.estimated_minutes, exercises: session.exercises.map(exercise => ({ exercise_id: exercise.exercise_id, target_sets: exercise.target_sets, rep_min: exercise.rep_min, rep_max: exercise.rep_max, target_weight_kg: exercise.target_weight_kg, rest_seconds: exercise.rest_seconds })) })) }
  if (kind === 'nutrition_goals') return { calories: values.calories, protein_g: values.protein_g, carbs_g: values.carbs_g, fat_g: values.fat_g }
  if (kind === 'workout_template') return { title: values.title, exercise_ids: values.exercise_ids }
  return { age: values.age, height_cm: values.height_cm, weight_kg: values.weight_kg, objectives: values.objectives, activity_level: values.activity_level, dietary_restrictions: values.dietary_restrictions, allergies: values.allergies, dietary_preferences: values.dietary_preferences, training_experience: values.training_experience, available_equipment: values.available_equipment, preferred_training_days: values.preferred_training_days, preferred_workout_minutes: values.preferred_workout_minutes, measurement_system: values.measurement_system }
}
