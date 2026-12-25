import { parsePlan, type Draft } from '@/lib/assistant'

const API_BASE = '/api'
// Without a session we go back to '/': AuthGate shows the login screen (password or Google).
const LOGIN_URL = '/'
export const GOOGLE_LOGIN_URL = `${API_BASE}/login`

function redirectToLogin(): never {
  window.location.href = LOGIN_URL
  throw new Error('unauthorized')
}

async function apiFetch(
  url: string,
  init: RequestInit = {},
  redirectOn401 = true,
): Promise<Response> {
  const res = await fetch(`${API_BASE}${url}`, {
    credentials: 'same-origin',
    ...init,
  })
  if (res.status === 401 && redirectOn401) {
    window.location.href = LOGIN_URL
  }
  return res
}

async function fetchJSON<T>(url: string, redirectOn401 = true, signal?: AbortSignal): Promise<T> {
  const res = await apiFetch(url, { signal }, redirectOn401)
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

async function mutate<T>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await apiFetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    const detail = typeof body?.detail === 'string' ? body.detail : typeof body?.detail?.message === 'string' ? body.detail.message : null
    throw new Error(detail ?? `API error: ${res.status}`)
  }
  if (res.status === 204) return undefined as T
  return res.json()
}

export interface Note {
  id: string
  content: string
  is_pinned: boolean
  created_at: string
  updated_at: string
}

export interface CalendarEvent {
  id: string
  title: string
  description: string
  start_time: string
  end_time: string
  all_day: boolean
  color: string
  training_session_id?: string | null
  workout_session_id?: string | null
}

export interface CalendarEventInput {
  title: string
  description: string
  start_time: string
  end_time: string
  all_day: boolean
  color: string
  timezone?: string
  training_session_id?: string
}

export interface Task {
  id: string
  title: string
  done: boolean
  priority: 'low' | 'normal' | 'high'
  due_date: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
}

/*
export interface Email {
  id: string
  account: string
  subject: string
  from_email: string
  from_name: string
  to: string[]
  cc: string[]
  bcc: string[]
  body_text: string
  received_at: string
  is_read: boolean
  is_starred: boolean
}*/

export interface Document {
  id: string
  folder: string | null
  filename: string
  file_type: string
  file_size: number
  storage_path: string
  extracted_text: string
  created_at: string
  updated_at: string
}

export interface DocumentFolder {
  id: string
  name: string
  parent: string | null
  created_at: string
}

export interface ChatSession {
  id: string
  title: string
  messages: ChatMessage[]
  created_at: string
  updated_at?: string
}

export interface ChatMessage {
  id: string
  session: string
  role: 'user' | 'assistant'
  content: string
  sources: unknown[]
  structured?: unknown
  created_at: string
}

export interface SourceFile {
  document_id: string
  name: string
}

export interface ChatStreamHandlers {
  onSources?: (files: SourceFile[]) => void
  onDelta?: (text: string) => void
  onStatus?: (text: string) => void
  onDone?: (response: { user: ChatMessage; ai_response: ChatMessage }) => void
  onError?: (error: Error) => void
}

export interface ChatSendResponse {
  id: string
  session: string
  role: 'user'
  content: string
  sources: unknown[]
  created_at: string
  ai_response: ChatMessage
}

export interface AuthUser {
  email: string
  name?: string
}
export interface GmailStatus { configured: boolean; connected: boolean; reauth_required: boolean; email: string | null; scope: string | null }
export interface GmailEmail { id: string; thread_id: string; sender: string; to_recipients?: string[]; cc_recipients?: string[]; subject: string; date: string; snippet: string; has_attachments: boolean; attachments?: { filename: string; mime_type: string }[]; is_unread: boolean; view_url: string | null }

export interface FoodResult { id: string; name: string; source_name?: string; serving_size: string; calories: number; protein_g: number; carbs_g: number; fat_g: number; portions?: { label: string; grams: number }[]; source?: 'manual' | 'open_food_facts' | 'usda_fdc'; source_id?: string | null; favorite?: boolean }
export interface MealEntry { id: string; eaten_at: string; meal_type: 'breakfast' | 'lunch' | 'dinner' | 'snack'; food_name: string; quantity_g: number; calories: number; protein_g: number; carbs_g: number; fat_g: number; source: 'manual' | 'open_food_facts' | 'usda_fdc'; source_id: string | null }
export interface NutritionValues { calories: number; protein_g: number; carbs_g: number; fat_g: number }
export interface RecipeIngredient { food_name: string; quantity_g: number; source: MealEntry['source']; source_id?: string | null; food_id?: string | null; nutrients_per_100g: NutritionValues }
export interface FitnessRecipe { id: string; name: string; servings: number; instructions: string; items: (RecipeIngredient & { id: string; position: number })[]; total_weight_g: number; totals: NutritionValues; per_serving: NutritionValues; created_at: string; updated_at: string }
export interface NutritionGoals { calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null }
export interface FitnessProfile { id: string; age: number | null; height_cm: number | null; weight_kg: number | null; objectives: string[]; activity_level: string | null; dietary_restrictions: string[]; allergies: string[]; dietary_preferences: string[]; training_experience: string | null; available_equipment: string[]; preferred_training_days: number[]; preferred_workout_minutes: number | null; measurement_system: 'metric' | 'imperial'; energy_equation: 'male' | 'female' | null; goal_type: string | null; target_weight_kg: number | null; target_date: string | null; weekly_rate_kg: number | null; onboarding_step: number; onboarding_completed: boolean; onboarding_skipped: boolean }
export interface NutritionTargetPreview extends NutritionValues { resting_kcal: number; maintenance_kcal: number; assumptions: Record<string, number | boolean | string | null> }
export interface WeightEntry { id: string; recorded_on: string; weight_kg: number; created_at: string; updated_at: string }
export interface WaterEntry { id: string; logged_at: string; amount_ml: number }
export interface WaterDay { date: string; entries: WaterEntry[]; total_ml: number; target_ml: number | null }
export interface NutritionGoalHistory extends NutritionValues { id: string; source: 'manual' | 'calculated'; created_at: string }
export interface FitnessProgress { weights: WeightEntry[]; nutrition: Array<{ date: string; calories: number; protein_g: number; carbs_g: number; fat_g: number }>; water: Array<{ date: string; amount_ml: number }>; workouts: Array<{ date: string; count: number; volume_kg_reps: number }> }
export interface FitnessDay { date: string; meals: MealEntry[]; totals: NutritionValues; goals: NutritionGoals }
export interface PlannedFood { id: string; food_id: string; food_name: string; source: string; source_id: string | null; quantity_g: number; calories_per_100g: number; protein_per_100g: number; carbs_per_100g: number; fat_per_100g: number; consumed: boolean }
export interface PlannedMeal { id: string; planned_date: string; meal_type: MealEntry['meal_type']; title: string; totals: NutritionValues; items: (PlannedFood & NutritionValues)[] }
export interface MealPlan { id: string; title: string; start_date: string; end_date: string; source_document_id: string | null; meals: PlannedMeal[] }
export interface ShoppingListItem { id: string; food_id: string | null; food_name: string; source: string; source_id: string | null; quantity_g: number | null; purchased: boolean; manually_added: boolean; position: number }
export interface ShoppingList { id: string; plan_id: string | null; note_id: string | null; title: string; start_date: string; end_date: string; items: ShoppingListItem[] }
export interface WorkoutSession { id: string; title: string; started_at: string; ended_at: string | null; notes: string; duration_minutes?: number; exercise_count?: number; set_count?: number; total_reps?: number; volume_kg_reps?: number }
export interface ExerciseSet { id: string; set_number: number; reps: number; weight_kg: number; set_type: 'warmup' | 'working' | 'drop' | 'failure'; rpe?: number | null; rir?: number | null; duration_seconds?: number | null; distance_km?: number | null; completed_at: string }
export interface WorkoutExercise { id: string; exercise_id: string; name: string; muscle_group: string; secondary_muscles?: string[]; equipment: string; category?: string; instructions: string; position: number; target_sets: number; rep_min: number; rep_max: number; target_weight_kg: number | null; rest_seconds: number; superset_group?: number | null; notes?: string; sets: ExerciseSet[]; previous?: { reps: number; weight_kg: number } | null; previous_sets?: ExerciseSet[]; records?: { heaviest_kg: number | null; best_reps: number | null; best_set_volume: number | null; best_session_volume: number | null; estimated_1rm_kg: number | null } }
export interface WorkoutDetail extends WorkoutSession { exercises: WorkoutExercise[] }
export interface Exercise { id: string; name: string; source_name?: string; source?: string; source_id?: string | null; muscle_group: string; secondary_muscles?: string[]; equipment: string; category?: string; movement_pattern?: string; aliases?: string[]; instructions: string; custom: boolean; favorite?: boolean }
export interface ExerciseTarget { target_sets: number; rep_min: number; rep_max: number; target_weight_kg: number | null; rest_seconds: number; superset_group?: number | null }
export interface WorkoutTemplate { id: string; title: string; exercise_ids: string[]; exercise_names: string[]; exercise_configs: (ExerciseTarget & { exercise_id: string })[]; created_at: string; updated_at: string }
export interface ExerciseDetail extends Exercise { history: (ExerciseSet & { workout_id: string; title: string; started_at: string })[]; alternatives: Exercise[] }
export interface ExerciseFilters { muscle_group: string[]; equipment: string[]; category: string[]; count: number }
export interface TrainingPlanExercise { id: string; exercise_id: string; name: string; muscle_group: string; equipment: string; target_sets: number; rep_min: number; rep_max: number; target_weight_kg: number | null; rest_seconds: number }
export interface TrainingPlanSession { id: string; week_number: number; weekday: number; title: string; estimated_minutes: number; calendar_event_id: string | null; scheduled_start_time: string | null; scheduled_end_time: string | null; workout_session_id: string | null; exercises: TrainingPlanExercise[] }
export interface TrainingPlan { id: string; title: string; objective: string; starts_on: string; duration_weeks: number; sessions: TrainingPlanSession[] }
export interface WorkoutSlot { start_time: string; end_time: string; timezone: string }
export interface TrainingScheduleEntry { session_id: string; title?: string; start_time: string; end_time: string; duration_minutes?: number }
export interface TrainingSchedulePreview { plan_id: string; plan_title: string; timezone: string; start_date: string; duration_weeks: number; total_sessions: number; scheduled: TrainingScheduleEntry[]; unscheduled: { session_id: string; title: string; date?: string; reason: string }[]; conflicts: { session_id: string; title: string }[] }

export type LoginErrorCode =
  | 'invalid' | 'rate_limited' | 'failed'
  | 'not_allowed' | 'email_taken' | 'too_short' | 'too_long' | 'too_weak' | 'invalid_email'
export class LoginError extends Error {
  code: LoginErrorCode
  retryAfter?: number
  constructor(code: LoginErrorCode, retryAfter?: number) {
    super(code)
    this.code = code
    this.retryAfter = retryAfter
  }
}

export type PasswordErrorCode =
  | 'too_short' | 'too_long' | 'too_weak' | 'wrong_current_password' | 'rate_limited' | 'failed'
export class PasswordError extends Error {
  code: PasswordErrorCode
  constructor(code: PasswordErrorCode) {
    super(code)
    this.code = code
  }
}

const JSON_HEADERS = { 'Content-Type': 'application/json' }

async function readSSE(res: Response, onEvent: (event: string, data: any) => void) {
  if (!res.ok || !res.body) throw new Error(`API error: ${res.status}`)
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  const dispatch = (raw: string) => {
    let event = 'message'
    const dataLines: string[] = []
    for (const line of raw.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim()
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart())
    }
    if (dataLines.length) onEvent(event, JSON.parse(dataLines.join('\n')))
  }
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let boundary = buffer.indexOf('\n\n')
      while (boundary >= 0) {
        dispatch(buffer.slice(0, boundary))
        buffer = buffer.slice(boundary + 2)
        boundary = buffer.indexOf('\n\n')
      }
    }
  } finally { reader.releaseLock() }
}

export const api = {
  gmail: {
    status: () => fetchJSON<GmailStatus>('/gmail/status/'),
    connect: () => { window.location.assign(`${API_BASE}/gmail/connect/`) },
    disconnect: () => mutate<void>('/gmail/disconnect/', 'POST'),
    search: (query: string, limit = 30, page_token?: string) => mutate<{ threads: { thread_id: string; message_count: number; email: GmailEmail }[]; result_count_estimate: number | null; next_page_token: string | null }>('/gmail/search/', 'POST', { query, limit, page_token }),
    recent: (includePreviews = true) => fetchJSON<{ emails: GmailEmail[]; unread_lower_bound: number }>(`/gmail/recent/?include_previews=${includePreviews}`),
    thread: (id: string, includeBody = false) => fetchJSON<{ thread_id: string; message_count: number; view_url: string | null; messages: (GmailEmail & { body?: string })[] }>(`/gmail/threads/${encodeURIComponent(id)}/?include_body=${includeBody}`),
  },
  auth: {
    me: () => fetchJSON<AuthUser>('/me', false),
    login: async (email: string, password: string): Promise<AuthUser> => {
      let res: Response
      try {
        res = await apiFetch('/auth/login', {
          method: 'POST',
          headers: JSON_HEADERS,
          body: JSON.stringify({ email, password }),
        }, false)
      } catch {
        throw new LoginError('failed')
      }
      if (res.ok) return res.json()
      if (res.status === 401) throw new LoginError('invalid')
      if (res.status === 429) {
        throw new LoginError('rate_limited', Number(res.headers.get('Retry-After')) || undefined)
      }
      throw new LoginError('failed')
    },
    register: async (name: string, email: string, password: string): Promise<AuthUser> => {
      let res: Response
      try {
        res = await apiFetch('/auth/register', {
          method: 'POST',
          headers: JSON_HEADERS,
          body: JSON.stringify({ name, email, password }),
        }, false)
      } catch {
        throw new LoginError('failed')
      }
      if (res.ok) return res.json()
      const detail = (await res.json().catch(() => ({})))?.detail
      if (res.status === 403) throw new LoginError('not_allowed')
      if (res.status === 409) throw new LoginError('email_taken')
      if (res.status === 422 && ['too_short', 'too_long', 'too_weak', 'invalid_email'].includes(detail)) {
        throw new LoginError(detail)
      }
      if (res.status === 429) {
        throw new LoginError('rate_limited', Number(res.headers.get('Retry-After')) || undefined)
      }
      throw new LoginError('failed')
    },
    passwordStrength: async (password: string, email: string, signal?: AbortSignal): Promise<number> => {
      const res = await apiFetch('/auth/password-strength', {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({ password, email }),
        signal,
      }, false)
      if (!res.ok) throw new Error(`strength: ${res.status}`)
      return (await res.json()).score as number
    },
    hasPassword: async (): Promise<boolean> =>
      (await fetchJSON<{ has_password: boolean }>('/auth/password')).has_password,
    setPassword: async (newPassword: string, currentPassword?: string): Promise<void> => {
      const res = await apiFetch('/auth/password', {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({ new_password: newPassword, current_password: currentPassword }),
      }, false)
      if (res.ok) return
      const detail = (await res.json().catch(() => ({})))?.detail
      if (res.status === 422 && (detail === 'too_short' || detail === 'too_long' || detail === 'too_weak')) {
        throw new PasswordError(detail)
      }
      if (res.status === 403) throw new PasswordError('wrong_current_password')
      if (res.status === 429) throw new PasswordError('rate_limited')
      throw new PasswordError('failed')
    },
    logout: async () => {
      try {
        await apiFetch('/logout', { method: 'POST' }, false)
      } finally {
        window.location.href = '/'
      }
    },
  },
  notes: {
    list: () => fetchJSON<Note[]>('/notes/'),
    get: (id: string) => fetchJSON<Note>(`/notes/${id}/`),
    create: (data: { content: string; is_pinned?: boolean }) => mutate<Note>('/notes/', 'POST', data),
    update: (id: string, data: { content?: string; is_pinned?: boolean }) => mutate<Note>(`/notes/${id}/`, 'PATCH', data),
    delete: (id: string) => mutate<void>(`/notes/${id}/`, 'DELETE'),
  },
  calendar: {
    list: () => fetchJSON<CalendarEvent[]>('/calendar-events/'),
    create: (data: CalendarEventInput) => mutate<CalendarEvent>('/calendar-events/', 'POST', data),
    update: (id: string, data: CalendarEventInput) => mutate<CalendarEvent>(`/calendar-events/${id}/`, 'PATCH', data),
    delete: (id: string) => mutate<void>(`/calendar-events/${id}/`, 'DELETE'),
    startWorkout: (id: string) => mutate<WorkoutDetail>(`/calendar-events/${id}/start-workout/`, 'POST', {}),
  },
  tasks: {
    list: () => fetchJSON<Task[]>('/tasks/'),
    create: (data: { title: string }) => mutate<Task>('/tasks/', 'POST', data),
    update: (id: string, data: Partial<Pick<Task, 'title' | 'done' | 'priority' | 'due_date'>>) => mutate<Task>(`/tasks/${id}/`, 'PATCH', data),
    delete: (id: string) => mutate<void>(`/tasks/${id}/`, 'DELETE'),
  },
  fitness: {
    foods: async (q: string, signal?: AbortSignal, page = 1, lang: 'pt' | 'en' = 'en'): Promise<{ foods: FoodResult[]; attribution: string; page: number }> => fetchJSON(`/fitness/foods/?q=${encodeURIComponent(q)}&page=${page}&lang=${lang}`, true, signal),
    recentFoods: () => fetchJSON<FoodResult[]>('/fitness/foods/recent/'),
    favorites: () => fetchJSON<(FoodResult & { favorite: boolean })[]>('/fitness/favorites/'),
    saveFavorite: (food: FoodResult, source: MealEntry['source']) => mutate('/fitness/favorites/', 'POST', { name: food.name, serving_size: food.serving_size, calories: food.calories, protein_g: food.protein_g, carbs_g: food.carbs_g, fat_g: food.fat_g, source, source_id: source === 'manual' ? null : food.source_id ?? food.id }),
    updateFavorite: (id: string, favorite: boolean) => mutate(`/fitness/favorites/${id}/`, 'PATCH', { favorite }),
    createCustomFood: (food: Omit<FoodResult, 'id'>) => mutate<FoodResult>('/fitness/foods/custom/', 'POST', { ...food, source: 'manual', source_id: null }),
    storeFood: (food: FoodResult) => mutate<FoodResult>('/fitness/foods/import/', 'POST', { name: food.name, serving_size: food.serving_size, calories: food.calories, protein_g: food.protein_g, carbs_g: food.carbs_g, fat_g: food.fat_g, source: food.source ?? 'manual', source_id: food.source === 'manual' ? null : food.source_id ?? food.id }),
    day: (day: string) => fetchJSON<FitnessDay>(`/fitness/day/?day=${encodeURIComponent(day)}`),
    saveGoals: (goals: NutritionValues & { source?: 'manual' | 'calculated' }) => mutate<NutritionGoals>('/fitness/goals/', 'PUT', goals),
    goalPreview: (input: { age: number; height_cm: number; weight_kg: number; equation: 'male' | 'female'; activity_level: string; goal: string; target_weight_kg?: number | null; target_date?: string | null; duration_weeks?: number | null; weekly_rate_kg?: number | null }) => mutate<NutritionTargetPreview>('/fitness/goals/preview/', 'POST', input),
    goalHistory: () => fetchJSON<NutritionGoalHistory[]>('/fitness/goals/history/'),
    progress: (period: '7' | '30' | '90' | '180' | '365' | 'all') => fetchJSON<FitnessProgress>(`/fitness/progress/?period=${period}`),
    weightEntries: (start?: string, end?: string) => fetchJSON<WeightEntry[]>(`/fitness/weights/${start || end ? `?${new URLSearchParams({ ...(start ? { start } : {}), ...(end ? { end } : {}) })}` : ''}`),
    saveWeight: (entry: Pick<WeightEntry, 'recorded_on' | 'weight_kg'>, id?: string) => mutate<WeightEntry>(`/fitness/weights/${id ? `${id}/` : ''}`, id ? 'PATCH' : 'POST', entry),
    deleteWeight: (id: string) => mutate<void>(`/fitness/weights/${id}/`, 'DELETE'),
    waterDay: (day: string) => fetchJSON<WaterDay>(`/fitness/water/?day=${encodeURIComponent(day)}`),
    addWater: (amount_ml: number, logged_at?: string) => mutate<WaterEntry>('/fitness/water/', 'POST', { amount_ml, logged_at }),
    updateWater: (id: string, amount_ml: number) => mutate<WaterEntry>(`/fitness/water/${id}/`, 'PATCH', { amount_ml }),
    deleteWater: (id: string) => mutate<void>(`/fitness/water/${id}/`, 'DELETE'),
    saveWaterGoal: (target_ml: number) => mutate<{ target_ml: number }>('/fitness/water-goal/', 'PUT', { target_ml }),
    profile: () => fetchJSON<FitnessProfile>('/fitness/profile/'),
    updateProfile: (profile: Partial<Omit<FitnessProfile, 'id'>>) => mutate<FitnessProfile>('/fitness/profile/', 'PATCH', profile),
    addMeal: (meal: { food_name: string; quantity_g: number; meal_type: MealEntry['meal_type']; nutrients_per_100g: NutritionValues; source: MealEntry['source']; source_id: string | null; food_id?: string; eaten_at?: string }) => mutate<MealEntry>('/fitness/meals/', 'POST', meal),
    deleteMeal: (id: string) => mutate<void>(`/fitness/meals/${id}/`, 'DELETE'),
    updateMeal: (id: string, body: Partial<Pick<MealEntry, 'meal_type' | 'food_name' | 'quantity_g' | 'eaten_at'>>) => mutate<MealEntry>(`/fitness/meals/${id}/`, 'PATCH', body),
    repeatMeal: (id: string, eaten_at?: string, meal_type?: MealEntry['meal_type']) => mutate<MealEntry>(`/fitness/meals/${id}/repeat/`, 'POST', { eaten_at, meal_type }),
    recipes: () => fetchJSON<FitnessRecipe[]>('/fitness/recipes/'),
    saveRecipe: (recipe: Pick<FitnessRecipe, 'name' | 'servings' | 'instructions'> & { items: RecipeIngredient[] }, id?: string) => mutate<FitnessRecipe>(`/fitness/recipes/${id ? `${id}/` : ''}`, id ? 'PUT' : 'POST', recipe),
    deleteRecipe: (id: string) => mutate<void>(`/fitness/recipes/${id}/`, 'DELETE'),
    logRecipe: (id: string, servings: number, meal_type: MealEntry['meal_type'], eaten_at?: string) => mutate<MealEntry>(`/fitness/recipes/${id}/log/`, 'POST', { servings, meal_type, eaten_at }),
    mealPlans: () => fetchJSON<MealPlan[]>('/fitness/meal-plans/'),
    mealPlan: (id: string) => fetchJSON<MealPlan>(`/fitness/meal-plans/${id}/`),
    createMealPlan: (plan: Omit<MealPlan, 'id' | 'source_document_id'>) => mutate<MealPlan>('/fitness/meal-plans/', 'POST', plan),
    duplicateMealPlan: (id: string) => mutate<MealPlan>(`/fitness/meal-plans/${id}/duplicate/`, 'POST', {}),
    shoppingList: (start: string, end: string, planId?: string) => fetchJSON<{ food_id: string; food_name: string; source: string; quantity_g: number; meal_uses: number }[]>(`/fitness/shopping-list/?start=${start}&end=${end}${planId ? `&plan_id=${planId}` : ''}`),
    createShoppingList: (list: { title: string; start_date: string; end_date: string; plan_id?: string }) => mutate<ShoppingList>('/fitness/shopping-lists/', 'POST', list),
    findShoppingList: (planId: string, start: string, end: string) => fetchJSON<ShoppingList | null>(`/fitness/shopping-lists/?plan_id=${planId}&start=${start}&end=${end}`),
    shoppingListDetail: (id: string) => fetchJSON<ShoppingList>(`/fitness/shopping-lists/${id}/`),
    refreshShoppingList: (id: string) => mutate<ShoppingList>(`/fitness/shopping-lists/${id}/refresh/`, 'POST', {}),
    updateShoppingItem: (id: string, values: Partial<Pick<ShoppingListItem, 'purchased' | 'food_name' | 'quantity_g'>>) => mutate<ShoppingListItem>(`/fitness/shopping-list-items/${id}/`, 'PATCH', values),
    addShoppingItem: (id: string, food_name: string, quantity_g?: number) => mutate<ShoppingListItem>(`/fitness/shopping-lists/${id}/items/`, 'POST', { food_name, quantity_g }),
    deleteShoppingItem: (id: string) => mutate<void>(`/fitness/shopping-list-items/${id}/`, 'DELETE'),
    shoppingListNote: (id: string) => mutate<{ note: Note; shopping_list: ShoppingList }>(`/fitness/shopping-lists/${id}/note/`, 'POST', {}),
    updatePlannedMeal: (id: string, values: Partial<Pick<PlannedMeal, 'planned_date' | 'meal_type' | 'title'>>) => mutate<MealPlan>(`/fitness/planned-meals/${id}/`, 'PATCH', values),
    deletePlannedMeal: (id: string) => mutate<void>(`/fitness/planned-meals/${id}/`, 'DELETE'),
    updatePlannedItem: (id: string, values: { quantity_g?: number; food_id?: string }) => mutate<MealPlan>(`/fitness/planned-meal-items/${id}/`, 'PATCH', values),
    consumePlannedMeal: (id: string, quantities: Record<string, number> = {}) => mutate<MealEntry[]>(`/fitness/planned-meals/${id}/consume/`, 'POST', { quantities }),
    workouts: () => fetchJSON<WorkoutSession[]>('/fitness/workouts/'),
    updateWorkout: (id: string, values: { title: string; notes: string }) => mutate<WorkoutSession>(`/fitness/workouts/${id}/`, 'PATCH', values),
    deleteWorkout: (id: string) => mutate<void>(`/fitness/workouts/${id}/`, 'DELETE'),
    workoutTemplates: () => fetchJSON<WorkoutTemplate[]>('/fitness/workout-templates/'),
    saveWorkoutTemplate: (template: { title: string; exercise_ids: string[]; exercise_configs: ExerciseTarget[] }, id?: string) => mutate<WorkoutTemplate>(`/fitness/workout-templates/${id ? `${id}/` : ''}`, id ? 'PUT' : 'POST', template),
    deleteWorkoutTemplate: (id: string) => mutate<void>(`/fitness/workout-templates/${id}/`, 'DELETE'),
    startWorkoutTemplate: (id: string) => mutate<WorkoutDetail>(`/fitness/workout-templates/${id}/start/`, 'POST', {}),
    trainingPlans: () => fetchJSON<Omit<TrainingPlan, 'sessions'>[]>('/fitness/training-plans/'),
    trainingPlan: (id: string) => fetchJSON<TrainingPlan>(`/fitness/training-plans/${id}/`),
    startTrainingPlanSession: (planId: string, sessionId: string) => mutate<WorkoutDetail>(`/fitness/training-plans/${planId}/sessions/${sessionId}/start/`, 'POST', {}),
    availableSlots: (params: { start_date: string; end_date: string; duration_minutes: number; weekdays: number[]; window_start: string; window_end: string; timezone: string; limit?: number }) => mutate<{ slots: WorkoutSlot[]; timezone: string }>('/fitness/calendar/available-slots/', 'POST', params),
    previewTrainingSchedule: (planId: string, params: { start_date: string; duration_minutes: number; weekdays: number[]; window_start: string; window_end: string; timezone: string }) => mutate<TrainingSchedulePreview>(`/fitness/training-plans/${planId}/schedule-preview/`, 'POST', params),
    confirmTrainingSchedule: (planId: string, timezone: string, events: TrainingScheduleEntry[]) => mutate<{ events: CalendarEvent[]; scheduled_count: number }>(`/fitness/training-plans/${planId}/schedule/`, 'POST', { timezone, events }),
    cancelTrainingSchedule: (sessionId: string) => mutate<{ cancelled: boolean }>(`/fitness/training-sessions/${sessionId}/schedule/`, 'DELETE'),
    addWorkout: (title: string, notes = '') => mutate<WorkoutSession>('/fitness/workouts/', 'POST', { title, notes }),
    exerciseFilters: () => fetchJSON<ExerciseFilters>('/fitness/exercises/filters/'),
    exercises: (query = '', filters: { muscle?: string; equipment?: string; category?: string; favorites_only?: boolean; page?: number } = {}) => fetchJSON<Exercise[]>(`/fitness/exercises/?${new URLSearchParams({ q: query, ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined && value !== '')) as Record<string, string> })}`),
    exercise: (id: string) => fetchJSON<ExerciseDetail>(`/fitness/exercises/${id}/`),
    exerciseHistory: (id: string) => fetchJSON<Array<ExerciseSet & { workout_id: string; title: string; started_at: string }>>(`/fitness/exercises/${id}/history/`),
    favoriteExercise: (id: string, favorite: boolean) => mutate<{ exercise_id: string; favorite: boolean }>(`/fitness/exercises/${id}/favorite/`, 'PUT', { favorite }),
    createExercise: (exercise: Omit<Exercise, 'id' | 'custom'>) => mutate<Exercise>('/fitness/exercises/', 'POST', exercise),
    activeWorkout: () => fetchJSON<WorkoutDetail | null>('/fitness/workouts/active/'),
    workout: (id: string) => fetchJSON<WorkoutDetail>(`/fitness/workouts/${id}/`),
    startWorkout: (title: string, exercise_ids: string[], exercise_configs: ExerciseTarget[] = []) => mutate<WorkoutDetail>('/fitness/workouts/active/', 'POST', { title, exercise_ids, exercise_configs }),
    addWorkoutExercise: (sessionId: string, exerciseId: string) => mutate<WorkoutExercise>(`/fitness/workouts/${sessionId}/exercises/`, 'POST', { exercise_id: exerciseId }),
    updateWorkoutExercise: (id: string, values: Partial<ExerciseTarget & { exercise_id: string; notes: string }>) => mutate<WorkoutDetail>(`/fitness/workout-exercises/${id}/`, 'PATCH', values),
    reorderWorkoutExercises: (sessionId: string, exercise_ids: string[]) => mutate<WorkoutDetail>(`/fitness/workouts/${sessionId}/exercises/reorder/`, 'PATCH', { exercise_ids }),
    deleteWorkoutExercise: (sessionId: string, exerciseId: string) => mutate<void>(`/fitness/workouts/${sessionId}/exercises/${exerciseId}/`, 'DELETE'),
    logSet: (exerciseId: string, set_number: number, reps: number, weight_kg: number, extra: Partial<Pick<ExerciseSet, 'set_type' | 'rpe' | 'rir' | 'duration_seconds' | 'distance_km'>> = {}) => mutate<ExerciseSet>(`/fitness/workout-exercises/${exerciseId}/sets/`, 'POST', { set_number, reps, weight_kg, ...extra }),
    deleteSet: (exerciseId: string, set_number: number) => mutate<void>(`/fitness/workout-exercises/${exerciseId}/sets/${set_number}/`, 'DELETE'),
    finishWorkout: (sessionId: string) => mutate<WorkoutSession>(`/fitness/workouts/${sessionId}/finish/`, 'POST', {}),
  },
  documents: {
    list: () => fetchJSON<Document[]>('/documents/'),
    folders: () => fetchJSON<DocumentFolder[]>('/document-folders/'),
    delete: (id: string) => mutate<void>(`/documents/${id}/`, 'DELETE'),
    upload: (file: File, folder?: string) =>
      new Promise<Document>((resolve, reject) => {
        const form = new FormData()
        form.append('file', file)
        if (folder) form.append('folder', folder)
        const xhr = new XMLHttpRequest()
        xhr.open('POST', `${API_BASE}/documents/`)
        xhr.onload = () => {
          if (xhr.status === 401) return redirectToLogin()
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              resolve(JSON.parse(xhr.responseText) as Document)
            } catch {
              reject(new Error('Invalid response'))
            }
          } else {
            reject(new Error(`Upload failed: ${xhr.status}`))
          }
        }
        xhr.onerror = () => reject(new Error('Upload failed'))
        xhr.send(form)
      }),
  },
  agent: {
    plan: async (id: string) => parsePlan(await fetchJSON<unknown>(`/agent/plans/${id}/`)),
    propose: async (chat_id: string, request_id: string, action: Draft) => parsePlan(await mutate<unknown>('/agent/proposals/', 'POST', { chat_id, request_id, action, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })),
    revise: async (id: string, revision: number, actions: Draft[]) => parsePlan(await mutate<unknown>(`/agent/plans/${id}/`, 'PATCH', { revision, actions, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })),
    decide: async (id: string, revision: number, decision: 'confirm' | 'cancel', approved: string[], onStatus?: (text: string) => void) => {
      const response = await apiFetch(`/agent/plans/${id}/decision/stream/`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ revision, decision, approved }) })
      let result: ReturnType<typeof parsePlan> | undefined
      await readSSE(response, (event, data) => {
        if (event === 'status' && typeof data.text === 'string') onStatus?.(data.text)
        else if (event === 'done') result = parsePlan(data)
        else if (event === 'error') throw new Error(data.message ?? 'operation_failed')
      })
      if (!result) throw new Error('operation_failed')
      return result
    },
    undo: async (id: string, action_id: string, request_id: string) => parsePlan(await mutate<unknown>(`/agent/plans/${id}/undo/`, 'POST', { action_id, request_id })),
  },
  chat: {
    sessions: () => fetchJSON<ChatSession[]>('/chat-sessions/'),
    context: (session: string) => fetchJSON<{ estimated_tokens: number; context_limit: number; output_reserve: number; safety_margin: number; utilization: number; estimate_kind: string; summary_through_index: number }>(`/chat-sessions/${session}/context/`),
    summarize: (session: string) => mutate<{ summary_through_index: number; preserved_messages: number; estimated_tokens: number; context_limit: number; utilization: number; estimate_kind: string }>(`/chat-sessions/${session}/summarize/`, 'POST', {}),
    createSession: (title?: string) => mutate<ChatSession>('/chat-sessions/', 'POST', { title: title ?? '' }),
    sendMessage: (session: string, content: string, timezone?: string) => mutate<ChatSendResponse>('/chat-messages/', 'POST', { session, content, role: 'user', timezone }),
    streamMessage: async (
      session: string,
      content: string,
      timezone: string | undefined,
      handlers: ChatStreamHandlers,
    ) => {
      const res = await apiFetch('/chat-messages/stream/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session, content, role: 'user', timezone }),
      })
      if (!res.ok || !res.body) throw new Error(`API error: ${res.status}`)

      await readSSE(res, (event, data) => {
        if (event === 'sources') handlers.onSources?.(data.files ?? [])
        else if (event === 'status') handlers.onStatus?.(data.text ?? '')
        else if (event === 'delta') handlers.onDelta?.(data.text ?? '')
        else if (event === 'done') handlers.onDone?.(data)
        else if (event === 'error') handlers.onError?.(new Error(data.message ?? 'Stream failed'))
      })
    },
  },
}
