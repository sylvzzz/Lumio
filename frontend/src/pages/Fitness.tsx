import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Activity, Apple, ChevronLeft, ChevronRight, Dumbbell, Heart, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { api, type CalendarEvent, type Exercise, type FitnessDay, type FoodResult, type MealEntry, type NutritionValues, type TrainingPlan, type TrainingPlanSession, type TrainingScheduleEntry, type TrainingSchedulePreview, type WorkoutDetail } from '@/lib/api'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'

type MealType = MealEntry['meal_type']
const mealNames: Record<MealType, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snacks' }
const emptyFoods: FoodResult[] = []
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const localInput = (iso: string) => { const date = new Date(iso); return `${dateKey(date)}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}` }

function MacroTrack({ label, consumed, target, tone }: { label: string; consumed: number; target: number | null; tone: string }) {
  const progress = target && target > 0 ? Math.min(100, consumed / target * 100) : 0
  return <div className="space-y-2">
    <div className="flex justify-between gap-2 text-xs"><span className="text-muted-foreground">{label}</span><span className="tabular-nums">{Math.round(consumed)} <span className="text-muted-foreground">{target === null ? 'g' : `/ ${target} g`}</span></span></div>
    <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className={`h-full rounded-full transition-[width] duration-300 ${tone}`} style={{ width: `${progress}%` }} /></div>
  </div>
}

function DailySummary({ day, data, loading, onDayChange, onSaveGoals }: {
  day: string; data?: FitnessDay; loading: boolean; onDayChange: (day: string) => void; onSaveGoals: (goals: NutritionValues) => void
}) {
  const current = new Date(`${day}T12:00:00`)
  const consumed = data?.totals.calories ?? 0
  const goals = data?.goals
  const ring = goals?.calories ? Math.min(100, consumed / goals.calories * 100) : 0
  return <section aria-label="Daily nutrition summary" className="rounded-2xl border border-border/50 bg-card px-5 py-5 sm:px-6 lg:py-6">
    <div className="mb-6 flex items-center justify-between gap-3">
      <div><h2 className="text-sm font-medium">Daily nutrition</h2><p className="mt-1 text-xs text-muted-foreground">{current.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p></div>
      <div className="flex items-center gap-1">
        {day !== dateKey(new Date()) && <button onClick={() => onDayChange(dateKey(new Date()))} className="rounded-lg px-2.5 py-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">Today</button>}
        <details className="relative mr-1">
          <summary className="cursor-pointer list-none rounded-lg px-2.5 py-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">Targets</summary>
          <form className="absolute right-0 top-10 z-20 w-64 space-y-3 rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-apple-lg" onSubmit={event => {
            event.preventDefault()
            const form = new FormData(event.currentTarget)
            onSaveGoals({ calories: Number(form.get('calories')), protein_g: Number(form.get('protein_g')), carbs_g: Number(form.get('carbs_g')), fat_g: Number(form.get('fat_g')) })
          }}>
            <p className="text-sm font-medium">Daily targets</p>
            {([
              ['calories', 'Calories · kcal', goals?.calories ?? '', 500],
              ['protein_g', 'Protein · g', goals?.protein_g ?? '', 0],
              ['carbs_g', 'Carbohydrates · g', goals?.carbs_g ?? '', 0],
              ['fat_g', 'Fat · g', goals?.fat_g ?? '', 0],
            ] as const).map(([name, label, value, min]) => <label key={name} className="block text-xs text-muted-foreground">{label}<input required name={name} type="number" min={min} className="mt-1 h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground" defaultValue={value} /></label>)}
            <button className="h-9 w-full rounded-lg bg-accent text-sm font-medium text-accent-foreground">Save targets</button>
          </form>
        </details>
        <button aria-label="Previous day" onClick={() => onDayChange(dateKey(new Date(current.getTime() - 86400000)))} className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"><ChevronLeft className="size-4" /></button>
        <button aria-label="Next day" onClick={() => onDayChange(dateKey(new Date(current.getTime() + 86400000)))} className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"><ChevronRight className="size-4" /></button>
      </div>
    </div>
    {loading ? <div className="grid gap-8 md:grid-cols-[1fr_1.2fr]"><div className="h-28 animate-pulse rounded-xl bg-muted/60" /><div className="h-24 animate-pulse rounded-xl bg-muted/60" /></div> : <div className="grid gap-7 md:grid-cols-[1fr_1.2fr] md:items-center">
      <div className="flex items-center gap-5">
        {goals?.calories ? <><div role="img" aria-label={`${Math.round(consumed)} of ${goals.calories} calories consumed`} className="relative grid size-32 shrink-0 place-items-center rounded-full transition-[background] duration-500 motion-reduce:transition-none" style={{ background: `conic-gradient(var(--accent) ${ring}%, var(--muted) 0)` }}>
          <div className="grid size-[6.4rem] place-items-center rounded-full bg-card text-center"><div><div className="text-2xl font-semibold tracking-tight tabular-nums text-card-foreground">{Math.round(consumed)}</div><div className="text-[11px] text-muted-foreground">kcal eaten</div></div></div>
        </div>
        <div className="min-w-0"><div className="text-3xl font-semibold tracking-tight tabular-nums text-foreground">{Math.max(0, goals.calories - Math.round(consumed))}</div><div className="text-sm text-muted-foreground">calories remaining</div><div className="mt-2 text-xs tabular-nums text-muted-foreground">of {goals.calories.toLocaleString()} kcal</div></div></> : <div className="min-w-0 flex-1"><div className="text-lg font-semibold tracking-tight text-foreground">No daily targets yet</div><p className="mt-1 text-sm text-muted-foreground">You can still log food. Set targets when you’re ready.</p></div>}
      </div>
      <div className="grid gap-4 sm:grid-cols-3"><MacroTrack label="Protein" consumed={data?.totals.protein_g ?? 0} target={goals?.protein_g ?? null} tone="bg-sky-500" /><MacroTrack label="Carbs" consumed={data?.totals.carbs_g ?? 0} target={goals?.carbs_g ?? null} tone="bg-amber-500" /><MacroTrack label="Fat" consumed={data?.totals.fat_g ?? 0} target={goals?.fat_g ?? null} tone="bg-rose-400" /></div>
    </div>}
  </section>
}

function FoodCard({ food, onChoose, onFavorite, favorite }: { food: FoodResult; onChoose: () => void; onFavorite?: () => void; favorite?: boolean }) {
  return <div className="flex items-center gap-2 px-3 py-2.5 transition-colors hover:bg-muted/50">
    <button onClick={onChoose} className="min-w-0 flex-1 text-left"><span className="block truncate text-sm font-medium">{food.name}</span><span className="text-xs tabular-nums text-muted-foreground">{Math.round(food.calories)} kcal · P {food.protein_g} · C {food.carbs_g} · F {food.fat_g} g / 100 g</span></button>
    {onFavorite && <button aria-label={favorite ? `Remove ${food.name} from favorites` : `Favorite ${food.name}`} onClick={onFavorite} className={`grid size-9 shrink-0 place-items-center rounded-lg transition-colors hover:bg-muted ${favorite ? 'text-rose-500' : 'text-muted-foreground'}`}><Heart className="size-4" fill={favorite ? 'currentColor' : 'none'} /></button>}
    <button onClick={onChoose} className="h-8 shrink-0 rounded-lg px-2.5 text-xs font-medium text-accent transition-colors hover:bg-accent/10">Add</button>
  </div>
}

function FoodLogger({ recent, favorites, favoriteIds, day, onFavoriteChange, onAddMeal }: {
  recent: FoodResult[]; favorites: FoodResult[]; favoriteIds: Set<string>; day: string; onFavoriteChange: (food: FoodResult, favorite: boolean) => void; onAddMeal: (food: FoodResult, type: MealType, grams: number, foodId?: string, day?: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [searched, setSearched] = useState('')
  const [selected, setSelected] = useState<FoodResult | null>(null)
  const [quantity, setQuantity] = useState('100')
  const [mealType, setMealType] = useState<MealType>('lunch')
  const [customOpen, setCustomOpen] = useState(false)
  const [customName, setCustomName] = useState('')
  const [customValues, setCustomValues] = useState({ calories: '', protein_g: '', carbs_g: '', fat_g: '' })
  const [customFood, setCustomFood] = useState<FoodResult | null>(null)
  const foods = useQuery({ queryKey: ['fitness', 'foods', searched], queryFn: ({ signal }) => api.fitness.foods(searched, signal), enabled: searched.length > 1, staleTime: 15 * 60_000 })
  const custom = useMutation({ mutationFn: () => api.fitness.createCustomFood({ name: customName.trim(), serving_size: 'Per 100 g', calories: Number(customValues.calories), protein_g: Number(customValues.protein_g), carbs_g: Number(customValues.carbs_g), fat_g: Number(customValues.fat_g) }), onSuccess: food => { setCustomFood(food); setSelected(food); setCustomOpen(false); toast.success('Custom food saved') }, onError: () => toast.error('Could not save this food') })
  const isFavorite = (food: FoodResult) => favoriteIds.has(food.source_id ?? food.id)
  const foodRows = searched ? foods.data?.foods ?? [] : favorites.length ? favorites : recent
  const collectionTitle = searched ? 'Search results' : favorites.length ? 'Favorites' : 'Recently consumed'
  const choose = (food: FoodResult) => { setCustomFood(null); setSelected(food); setQuantity('100') }

  return <>
    <section className="rounded-2xl border border-border/50 bg-card p-4 sm:p-5">
      <button onClick={() => setOpen(true)} className="flex min-h-11 w-full items-center gap-3 text-left"><span className="grid size-9 place-items-center rounded-xl bg-accent/10 text-accent"><Plus className="size-4" /></span><span className="min-w-0 flex-1"><span className="block text-sm font-medium">Add food</span><span className="block text-xs text-muted-foreground">Search foods, favorites and recent items</span></span><Search className="size-4 text-muted-foreground" /></button>
      {favorites.length > 0 && <div className="mt-3 flex gap-2 overflow-x-auto border-t border-border/40 pt-3">{favorites.slice(0, 3).map(food => <button key={food.id} onClick={() => { choose(food); setOpen(true) }} className="max-w-[45%] truncate rounded-full bg-muted px-3 py-1.5 text-xs text-foreground hover:bg-accent/10">{food.name}</button>)}</div>}
    </section>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-xl rounded-2xl p-4 sm:p-6 gap-0">
      <DialogHeader className="mb-4"><DialogTitle>Add food</DialogTitle></DialogHeader>
      <div className="space-y-3">
    <div className="flex items-center justify-between"><p className="text-xs text-muted-foreground">Search a food or create one from a verified label.</p><button onClick={() => { setCustomOpen(!customOpen); setSelected(null) }} className="rounded-lg px-2.5 py-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">{customOpen ? 'Close custom food' : 'Create custom food'}</button></div>
    <form className="flex gap-2" onSubmit={event => { event.preventDefault(); if (query.trim().length > 1) { setSelected(null); setCustomOpen(false); setSearched(query.trim()) } }}>
      <div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><input aria-label="Search foods" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search foods, e.g. arroz cozido" className="h-11 w-full rounded-xl border border-input bg-background pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-ring/40" /></div>
      <button className="h-11 rounded-xl bg-foreground px-4 text-sm font-medium text-background transition-opacity hover:opacity-85">Search</button>
    </form>
    {customOpen && <form className="mt-3 rounded-xl border border-border/50 bg-muted/30 p-3" onSubmit={event => { event.preventDefault(); custom.mutate() }}>
      <label className="mb-3 block text-xs text-muted-foreground">Food name<input required value={customName} onChange={event => setCustomName(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground" placeholder="e.g. homemade soup" /></label>
      <p className="mb-2 text-[11px] text-muted-foreground">Nutrition per 100 g, from your food label</p><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{([['calories', 'Calories · kcal'], ['protein_g', 'Protein · g'], ['carbs_g', 'Carbs · g'], ['fat_g', 'Fat · g']] as const).map(([key, label]) => <label key={key} className="text-[11px] text-muted-foreground">{label}<input required type="number" min="0" step="0.1" value={customValues[key]} onChange={event => setCustomValues(values => ({ ...values, [key]: event.target.value }))} className="mt-1 h-9 w-full rounded-lg border border-input bg-background px-2 text-sm text-foreground" /></label>)}</div><button disabled={custom.isPending} className="mt-3 h-9 rounded-lg bg-accent px-3 text-xs font-medium text-accent-foreground">Save food</button>
    </form>}
    {foods.isFetching && <p className="mt-3 text-xs text-muted-foreground">Searching nutritional database…</p>}
    {foods.isError && <p role="status" className="mt-3 rounded-lg bg-destructive/5 px-3 py-2 text-xs text-muted-foreground">Search is temporarily unavailable. Please try again.</p>}
    {!searched && !selected && !customOpen && favorites.length > 0 && <div className="mt-3 flex gap-2 border-b border-border/50 pb-2"><span className="text-[11px] font-medium text-muted-foreground">Favorites</span><span className="text-[11px] text-muted-foreground">·</span><span className="text-[11px] text-muted-foreground">Recently consumed foods are below</span></div>}
    {!selected && !customOpen && foodRows.length > 0 && <div className="mt-3 divide-y divide-border/40 rounded-xl border border-border/50"><div className="px-3 pt-2 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{collectionTitle}</div>{foodRows.map(food => <FoodCard key={`${food.id}-${food.name}`} food={food} onChoose={() => choose(food)} favorite={isFavorite(food)} onFavorite={() => onFavoriteChange(food, !isFavorite(food))} />)}</div>}
    {!searched && !selected && recent.length > 0 && favorites.length > 0 && <div className="mt-3"><p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Recently consumed</p><div className="divide-y divide-border/40 rounded-xl border border-border/50">{recent.slice(0, 4).map(food => <FoodCard key={`${food.id}-recent`} food={food} onChoose={() => choose(food)} favorite={isFavorite(food)} onFavorite={() => onFavoriteChange(food, !isFavorite(food))} />)}</div></div>}
    {searched && !foods.isFetching && !foods.isError && !(foods.data?.foods.length) && <p className="mt-3 rounded-xl border border-dashed border-border px-3 py-5 text-center text-sm text-muted-foreground">No complete nutrition listings found. You can add verified label values as a custom food.</p>}
    {selected && <div className="mt-3 rounded-xl border border-border/50 bg-muted/30 p-3">
      <div className="mb-3 flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-medium">{selected.name}</p><p className="mt-0.5 text-xs text-muted-foreground">Per 100 g · {Math.round(selected.calories)} kcal · P {selected.protein_g} · C {selected.carbs_g} · F {selected.fat_g} g</p>{selected.source === 'open_food_facts' && <p className="mt-1 text-[10px] text-muted-foreground">Product listing estimate. Check packaging when accuracy matters.</p>}</div><button onClick={() => setSelected(null)} className="rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted">Change</button></div>
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"><label className="text-xs text-muted-foreground">Amount in grams<input aria-label="Quantity in grams" inputMode="decimal" type="number" min="1" max="20000" value={quantity} onChange={event => setQuantity(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3 text-base tabular-nums text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/40" /></label><label className="text-xs text-muted-foreground">Meal<select aria-label="Meal" value={mealType} onChange={event => setMealType(event.target.value as MealType)} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm">{Object.entries(mealNames).map(([value, name]) => <option value={value} key={value}>{name}</option>)}</select></label><button disabled={!Number.isFinite(Number(quantity)) || Number(quantity) <= 0} onClick={() => { onAddMeal(selected, mealType, Number(quantity), customFood?.id ?? (selected.source === 'manual' ? selected.id : undefined), day); setOpen(false) }} className="mt-5 flex h-11 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground disabled:opacity-50"><Plus className="size-4" /> Log food</button></div>
      {Number(quantity) > 0 && Number.isFinite(Number(quantity)) && <p aria-live="polite" className="mt-3 border-t border-border/50 pt-2 text-xs tabular-nums text-muted-foreground">For {quantity} g · {Math.round(selected.calories * Number(quantity) / 100)} kcal · P {(selected.protein_g * Number(quantity) / 100).toFixed(1)} g · C {(selected.carbs_g * Number(quantity) / 100).toFixed(1)} g · F {(selected.fat_g * Number(quantity) / 100).toFixed(1)} g</p>}
    </div>}
    {searched && foods.data?.attribution && <p className="mt-2 text-[10px] text-muted-foreground">Data source: {foods.data.attribution}</p>}
    {!searched && foodRows.length === 0 && !selected && <p className="mt-3 rounded-xl border border-dashed border-border px-3 py-5 text-center text-sm text-muted-foreground">Your saved and recently consumed foods will appear here.</p>}
      </div>
      </DialogContent>
    </Dialog>
  </>
}

function MealDiary({ meals, onDelete, onRepeat, onEdit }: { meals: MealEntry[]; onDelete: (id: string) => void; onRepeat: (id: string) => void; onEdit: (id: string, values: { meal_type: MealType; food_name: string; quantity_g: number }) => void }) {
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState({ name: '', quantity: '100', type: 'lunch' as MealType })
  return <section className="rounded-2xl border border-border/50 bg-card p-4 sm:p-5"><div className="mb-1 flex items-center justify-between"><div><h2 className="text-sm font-medium">Food diary</h2><p className="mt-1 text-xs text-muted-foreground">Saved meals and nutrition snapshots</p></div><span className="text-xs text-muted-foreground">{meals.length} {meals.length === 1 ? 'item' : 'items'}</span></div>
    {(['breakfast', 'lunch', 'dinner', 'snack'] as const).map(type => {
      const entries = meals.filter(meal => meal.meal_type === type)
      const calories = entries.reduce((sum, meal) => sum + Number(meal.calories), 0)
      return <div key={type} className="mt-4"><div className="mb-1 flex justify-between border-b border-border/50 pb-2 text-xs font-medium"><span>{mealNames[type]}</span><span className="tabular-nums text-muted-foreground">{Math.round(calories)} kcal</span></div>
        {entries.length === 0 ? <p className="py-2 text-xs text-muted-foreground">Nothing logged yet</p> : entries.map(item => <div key={item.id} className="border-b border-border/30 py-2.5 last:border-0">
          {editing === item.id ? <form className="grid gap-2 sm:grid-cols-[1fr_6rem_8rem_auto]" onSubmit={event => { event.preventDefault(); onEdit(item.id, { food_name: draft.name.trim(), quantity_g: Number(draft.quantity), meal_type: draft.type }); setEditing(null) }}><input aria-label="Food name" value={draft.name} onChange={event => setDraft(value => ({ ...value, name: event.target.value }))} className="h-9 rounded-lg border border-input bg-background px-2 text-sm" /><input aria-label="Quantity in grams" type="number" min="1" value={draft.quantity} onChange={event => setDraft(value => ({ ...value, quantity: event.target.value }))} className="h-9 rounded-lg border border-input bg-background px-2 text-sm" /><select aria-label="Meal" value={draft.type} onChange={event => setDraft(value => ({ ...value, type: event.target.value as MealType }))} className="h-9 rounded-lg border border-input bg-background px-2 text-sm">{Object.entries(mealNames).map(([value, name]) => <option value={value} key={value}>{name}</option>)}</select><button className="h-9 rounded-lg bg-accent px-3 text-xs text-accent-foreground">Save</button></form> : <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="truncate text-sm">{item.food_name}</p><p className="mt-0.5 text-xs tabular-nums text-muted-foreground">{Math.round(Number(item.quantity_g))} g · P {Math.round(Number(item.protein_g))} · C {Math.round(Number(item.carbs_g))} · F {Math.round(Number(item.fat_g))} g</p></div><span className="shrink-0 text-sm tabular-nums">{Math.round(Number(item.calories))} kcal</span><div className="flex shrink-0"><button aria-label={`Edit ${item.food_name}`} onClick={() => { setEditing(item.id); setDraft({ name: item.food_name, quantity: String(item.quantity_g), type: item.meal_type }) }} className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"><Pencil className="size-3.5" /></button><button aria-label={`Repeat ${item.food_name}`} onClick={() => onRepeat(item.id)} className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"><Plus className="size-3.5" /></button><button aria-label={`Remove ${item.food_name}`} onClick={() => onDelete(item.id)} className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Trash2 className="size-3.5" /></button></div></div>}
        </div>)}
      </div>
    })}
  </section>
}

function Workouts() {
  const [section, setSection] = useState<'current' | 'programs' | 'history'>('current')
  const [title, setTitle] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [rest, setRest] = useState(0)
  const [resting, setResting] = useState(false)
  const queryClient = useQueryClient()
  const sessions = useQuery({ queryKey: ['fitness', 'workouts'], queryFn: api.fitness.workouts })
  const templates = useQuery({ queryKey: ['fitness', 'workout-templates'], queryFn: api.fitness.workoutTemplates, retry: 1 })
  const trainingPlans = useQuery({ queryKey: ['fitness', 'training-plans'], queryFn: api.fitness.trainingPlans, retry: 1 })
  const active = useQuery({ queryKey: ['fitness', 'active-workout'], queryFn: api.fitness.activeWorkout })
  const exercises = useQuery({ queryKey: ['fitness', 'exercises', search], queryFn: () => api.fitness.exercises(search) })
  const invalidate = () => { void queryClient.invalidateQueries({ queryKey: ['fitness'] }); void queryClient.invalidateQueries({ queryKey: ['calendar-events'] }) }
  const start = useMutation({ mutationFn: () => api.fitness.startWorkout(title.trim(), selectedIds), onSuccess: () => { invalidate(); setTitle(''); setSelectedIds([]); toast.success('Workout started') }, onError: () => toast.error('Could not start workout') })
  const log = useMutation({ mutationFn: ({ exerciseId, number, reps, weight }: { exerciseId: string; number: number; reps: number; weight: number }) => api.fitness.logSet(exerciseId, number, reps, weight), onSuccess: () => { invalidate(); setRest(90); setResting(true) }, onError: () => toast.error('Could not save this set') })
  const finish = useMutation({ mutationFn: api.fitness.finishWorkout, onSuccess: () => { invalidate(); setResting(false); setRest(0); toast.success('Workout complete') }, onError: () => toast.error('Could not finish workout') })
  const startTemplate = useMutation({ mutationFn: api.fitness.startWorkoutTemplate, onSuccess: () => { invalidate(); toast.success('Workout started') }, onError: () => toast.error('Could not start this workout') })
  const startPlanned = useMutation({ mutationFn: ({ planId, sessionId }: { planId: string; sessionId: string }) => api.fitness.startTrainingPlanSession(planId, sessionId), onSuccess: () => { invalidate(); toast.success('Planned workout started') }, onError: () => toast.error('Could not start planned workout') })
  const schedulePlanned = useMutation({ mutationFn: ({ sessionId, title, startsAt, minutes }: { planId: string; sessionId: string; title: string; startsAt: string; minutes: number }) => {
    const startAt = new Date(startsAt)
    return api.calendar.create({ title, description: `Lumio · Planned workout: ${title}`, start_time: startAt.toISOString(), end_time: new Date(startAt.getTime() + minutes * 60_000).toISOString(), all_day: false, color: '#34a853', training_session_id: sessionId })
  }, onSuccess: (event, input) => {
    queryClient.setQueryData<TrainingPlan | undefined>(['fitness', 'training-plan', input.planId], current => current ? {
      ...current,
      sessions: current.sessions.map(session => session.id === input.sessionId ? {
        ...session,
        calendar_event_id: event.id,
        scheduled_start_time: event.start_time,
        scheduled_end_time: event.end_time,
      } : session),
    } : current)
    void queryClient.invalidateQueries({ queryKey: ['calendar-events'] })
    void queryClient.invalidateQueries({ queryKey: ['fitness', 'training-plan', input.planId] })
    toast.success('Workout added to Calendar')
  }, onError: error => toast.error(error instanceof Error ? error.message : 'Could not schedule this workout') })
  const reschedulePlanned = useMutation({ mutationFn: ({ event, startsAt, minutes }: { event: CalendarEvent; startsAt: string; minutes: number }) => { const start = new Date(startsAt); return api.calendar.update(event.id, { title: event.title, description: event.description, start_time: start.toISOString(), end_time: new Date(start.getTime() + minutes * 60_000).toISOString(), all_day: false, color: event.color, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }) }, onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['calendar-events'] }); void queryClient.invalidateQueries({ queryKey: ['fitness', 'training-plan'] }); toast.success('Workout rescheduled') }, onError: error => toast.error(error instanceof Error ? error.message : 'Could not reschedule workout') })
  const cancelPlanned = useMutation({ mutationFn: api.fitness.cancelTrainingSchedule, onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['calendar-events'] }); void queryClient.invalidateQueries({ queryKey: ['fitness', 'training-plan'] }); toast.success('Workout removed from Calendar') }, onError: () => toast.error('Could not cancel this workout') })
  useEffect(() => { if (!resting || rest <= 0) return; const timer = window.setTimeout(() => setRest(value => value - 1), 1000); return () => window.clearTimeout(timer) }, [resting, rest])
  return <div className="space-y-4">
    <div role="tablist" aria-label="Workout sections" className="inline-flex rounded-xl border border-border/60 bg-card p-1">
      {([['current', 'Current workout'], ['programs', 'Programs'], ['history', 'History']] as const).map(([value, label]) => <button key={value} role="tab" aria-selected={section === value} onClick={() => setSection(value)} className={`min-h-9 rounded-lg px-3 text-sm transition-colors ${section === value ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>{label}</button>)}
    </div>
    {section === 'current' && (active.data ? <ActiveWorkout workout={active.data} rest={rest} resting={resting} onStopRest={() => setResting(false)} onLog={(exerciseId, number, reps, weight) => log.mutate({ exerciseId, number, reps, weight })} onFinish={() => finish.mutate(active.data!.id)} onAddExercise={exerciseId => api.fitness.addWorkoutExercise(active.data!.id, exerciseId).then(invalidate).catch(() => toast.error('Could not add exercise'))} exercises={exercises.data ?? []} search={search} onSearch={setSearch} /> : <section className="rounded-2xl border border-border/50 bg-card p-4 sm:p-5"><div className="flex items-start justify-between gap-4"><div><h2 className="text-sm font-medium">Start a workout</h2><p className="mt-1 text-xs text-muted-foreground">Choose a few movements. You can add more as you go.</p></div><Dumbbell className="size-4 text-muted-foreground" /></div><form className="mt-4 flex gap-2" onSubmit={event => { event.preventDefault(); if (title.trim()) start.mutate() }}><input aria-label="Workout name" value={title} onChange={event => setTitle(event.target.value)} placeholder="Workout name, e.g. Upper body" className="h-11 min-w-0 flex-1 rounded-xl border border-input bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/40" /><button disabled={start.isPending || !title.trim()} className="h-11 rounded-xl bg-accent px-4 text-sm font-medium text-accent-foreground disabled:opacity-50">Start</button></form><ExercisePicker exercises={exercises.data ?? []} loading={exercises.isLoading} search={search} onSearch={setSearch} selected={selectedIds} onSelect={id => setSelectedIds(ids => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id])} /></section>)}
    {section === 'programs' && <div className="space-y-4">
      {templates.isLoading && <p className="rounded-xl bg-muted/40 px-4 py-4 text-sm text-muted-foreground">Loading saved workouts…</p>}
      {templates.isError && <p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-4 text-sm text-muted-foreground">Saved workouts could not be loaded.</p>}
      {templates.data?.length ? <section className="rounded-2xl border border-border/50 bg-card p-4 sm:p-5"><h2 className="text-sm font-medium">Saved workouts</h2><div className="mt-2 divide-y divide-border/50">{templates.data.map(template => <div key={template.id} className="flex items-center gap-3 py-3"><div className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent"><Dumbbell className="size-4" /></div><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{template.title}</p><p className="truncate text-xs text-muted-foreground">{template.exercise_names.join(' · ')}</p></div><button disabled={startTemplate.isPending || !!active.data} onClick={() => startTemplate.mutate(template.id)} className="min-h-10 shrink-0 rounded-lg bg-foreground px-3 text-xs font-medium text-background disabled:opacity-50">Start</button></div>)}</div></section> : !templates.isError && !templates.isLoading && <p className="rounded-xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">Saved workout templates will appear here.</p>}
      {trainingPlans.isLoading && <p className="rounded-xl bg-muted/40 px-4 py-4 text-sm text-muted-foreground">Loading training programs…</p>}
      {trainingPlans.isError && <p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-4 text-sm text-muted-foreground">Training programs could not be loaded.</p>}
      {trainingPlans.data?.length ? <section className="rounded-2xl border border-border/50 bg-card p-4 sm:p-5"><h2 className="text-sm font-medium">Training programs</h2><div className="mt-2 divide-y divide-border/50">{trainingPlans.data.map(program => <TrainingProgram key={program.id} planId={program.id} title={program.title} objective={program.objective} weeks={program.duration_weeks} canStart={!active.data} onStart={sessionId => startPlanned.mutate({ planId: program.id, sessionId })} onSchedule={(session, startsAt, minutes) => schedulePlanned.mutateAsync({ planId: program.id, sessionId: session.id, title: session.title, startsAt, minutes })} onReschedule={(event, startsAt, minutes) => reschedulePlanned.mutateAsync({ event, startsAt, minutes })} onCancel={sessionId => cancelPlanned.mutateAsync(sessionId)} onPreview={params => api.fitness.previewTrainingSchedule(program.id, params)} onConfirm={(timezone, events) => api.fitness.confirmTrainingSchedule(program.id, timezone, events).then(result => { void queryClient.invalidateQueries({ queryKey: ['calendar-events'] }); void queryClient.invalidateQueries({ queryKey: ['fitness', 'training-plan', program.id] }); toast.success(`${result.scheduled_count} workouts added to Calendar`); return result })} />)}</div></section> : !trainingPlans.isError && !trainingPlans.isLoading && <p className="rounded-xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">Training programs created with Lumio will appear here.</p>}
    </div>}
    {section === 'history' && <section className="rounded-2xl border border-border/50 bg-card p-4 sm:p-5"><h2 className="text-sm font-medium">Training history</h2>{sessions.isLoading ? <div className="mt-4 h-20 animate-pulse rounded-xl bg-muted/60" /> : sessions.isError ? <p role="status" className="py-8 text-sm text-muted-foreground">Training history could not be loaded.</p> : sessions.data?.length ? <div className="mt-2 divide-y divide-border/50">{sessions.data.map(workout => <div key={workout.id} className="flex items-center gap-3 py-3"><div className="grid size-9 place-items-center rounded-xl bg-accent/10 text-accent"><Dumbbell className="size-4" /></div><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{workout.title}</p><p className="text-xs text-muted-foreground">{new Date(workout.started_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</p></div><span className="text-xs text-muted-foreground">{workout.ended_at ? 'Completed' : 'Active'}</span></div>)}</div> : <p className="py-8 text-sm text-muted-foreground">Your sessions will appear here.</p>}</section>}
  </div>
}

function ExercisePicker({ exercises, loading, search, onSearch, selected, onSelect }: { exercises: Exercise[]; loading: boolean; search: string; onSearch: (value: string) => void; selected: string[]; onSelect: (id: string) => void }) {
  return <div className="mt-4"><label className="relative block"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><input aria-label="Search exercises" value={search} onChange={event => onSearch(event.target.value)} placeholder="Find an exercise" className="h-10 w-full rounded-xl border border-input bg-background pl-9 pr-3 text-sm" /></label>{selected.length > 0 && <p className="mt-2 text-xs text-muted-foreground">{selected.length} selected</p>}<div className="mt-2 max-h-64 divide-y divide-border/40 overflow-y-auto rounded-xl border border-border/50">{loading ? <p className="p-4 text-xs text-muted-foreground">Loading exercises…</p> : exercises.map(exercise => <button key={exercise.id} onClick={() => onSelect(exercise.id)} className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted/50 ${selected.includes(exercise.id) ? 'bg-accent/5' : ''}`}><span className={`grid size-8 shrink-0 place-items-center rounded-lg ${selected.includes(exercise.id) ? 'bg-accent text-accent-foreground' : 'bg-muted text-muted-foreground'}`}>{selected.includes(exercise.id) ? '✓' : <Dumbbell className="size-4" />}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{exercise.name}</span><span className="text-xs text-muted-foreground">{exercise.muscle_group} · {exercise.equipment}</span></span></button>)}</div></div>
}

function TrainingProgram({ planId, title, objective, weeks, canStart, onStart, onSchedule, onReschedule, onCancel, onPreview, onConfirm }: {
  planId: string; title: string; objective: string; weeks: number; canStart: boolean
  onStart: (sessionId: string) => void
  onSchedule: (session: TrainingPlanSession, startsAt: string, minutes: number) => Promise<CalendarEvent>
  onReschedule: (event: CalendarEvent, startsAt: string, minutes: number) => Promise<CalendarEvent>
  onCancel: (sessionId: string) => Promise<unknown>
  onPreview: (params: { start_date: string; duration_minutes: number; weekdays: number[]; window_start: string; window_end: string; timezone: string }) => Promise<TrainingSchedulePreview>
  onConfirm: (timezone: string, events: TrainingScheduleEntry[]) => Promise<{ events: CalendarEvent[]; scheduled_count: number }>
}) {
  const plan = useQuery({ queryKey: ['fitness', 'training-plan', planId], queryFn: () => api.fitness.trainingPlan(planId) })
  const [expanded, setExpanded] = useState(false)
  const [scheduleId, setScheduleId] = useState<string | null>(null)
  const [startsAt, setStartsAt] = useState('')
  const [minutes, setMinutes] = useState(60)
  const [localLinks, setLocalLinks] = useState<Record<string, CalendarEvent>>({})
  const [proposal, setProposal] = useState<TrainingSchedulePreview | null>(null)
  const [proposalTimes, setProposalTimes] = useState<Record<string, { start: string; minutes: number }>>({})
  const [editingProposalId, setEditingProposalId] = useState<string | null>(null)
  const [programStart, setProgramStart] = useState('')
  const [days, setDays] = useState<number[]>([])
  const [windowStart, setWindowStart] = useState('18:00')
  const [windowEnd, setWindowEnd] = useState('21:00')
  const [bulkMinutes, setBulkMinutes] = useState(60)
  const [busy, setBusy] = useState(false)
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Lisbon'
  const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  const openSchedule = (session: TrainingPlanSession) => {
    if (!plan.data) return
    const first = new Date(`${plan.data.starts_on}T18:00:00`)
    const mondayIndex = (first.getDay() + 6) % 7
    first.setDate(first.getDate() + ((session.weekday - mondayIndex + 7) % 7) + ((session.week_number - 1) * 7))
    setStartsAt(`${dateKey(first)}T18:00`)
    setMinutes(session.estimated_minutes)
    setScheduleId(session.id)
  }
  const requestPreview = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    try {
      const currentDays = days.length ? days : [...new Set((plan.data?.sessions ?? []).map(session => session.weekday))]
      const next = await onPreview({ start_date: programStart || plan.data?.starts_on || dateKey(new Date()), duration_minutes: bulkMinutes, weekdays: currentDays, window_start: windowStart, window_end: windowEnd, timezone: tz })
      setProposal(next)
      setProposalTimes(Object.fromEntries(next.scheduled.map(item => [item.session_id, { start: localInput(item.start_time), minutes: item.duration_minutes ?? 60 }])))
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not find available times') }
    finally { setBusy(false) }
  }
  const confirmProposal = async () => {
    if (!proposal) return
    setBusy(true)
    try {
      const events = proposal.scheduled.map(item => {
        const draft = proposalTimes[item.session_id]
        const start = new Date(draft.start)
        return { session_id: item.session_id, start_time: start.toISOString(), end_time: new Date(start.getTime() + draft.minutes * 60_000).toISOString() }
      })
      const saved = await onConfirm(tz, events)
      setLocalLinks(current => ({ ...current, ...Object.fromEntries(saved.events.flatMap(event => event.training_session_id ? [[event.training_session_id, event]] : [])) }))
      setProposal(null)
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Availability changed. Review the schedule again.') }
    finally { setBusy(false) }
  }
  return <details open={expanded} className="py-3"><summary onClick={event => { event.preventDefault(); setExpanded(value => !value) }} className="cursor-pointer list-none"><span className="block text-sm font-medium">{title}</span><span className="mt-1 block text-xs text-muted-foreground">{objective} · {weeks} weeks</span></summary>
    {plan.isLoading ? <div className="mt-3 h-12 animate-pulse rounded-lg bg-muted/60" /> : plan.isError ? <p role="status" className="mt-3 text-sm text-muted-foreground">Program schedule could not be loaded.</p> : <>
      <form onSubmit={requestPreview} className="mt-3 rounded-xl border border-border/50 p-3">
        <p className="text-sm font-medium">Schedule program</p><p className="mt-1 text-xs text-muted-foreground">{weeks} weeks · {plan.data?.sessions.length ?? 0} workouts. Lumio checks your Calendar before proposing times.</p>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"><label className="text-xs text-muted-foreground">Start date<input aria-label="Program start date" type="date" value={programStart || plan.data?.starts_on || ''} onChange={event => setProgramStart(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3 text-base text-foreground" /></label><label className="text-xs text-muted-foreground">Workout minutes<input aria-label="Program workout duration" type="number" min="10" max="240" step="5" value={bulkMinutes} onChange={event => setBulkMinutes(Number(event.target.value))} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3 text-base text-foreground" /></label><label className="text-xs text-muted-foreground">Time from<input aria-label="Preferred time from" type="time" value={windowStart} onChange={event => setWindowStart(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3 text-base text-foreground" /></label><label className="text-xs text-muted-foreground">Time until<input aria-label="Preferred time until" type="time" value={windowEnd} onChange={event => setWindowEnd(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3 text-base text-foreground" /></label></div>
        <fieldset className="mt-3"><legend className="text-xs text-muted-foreground">Training days</legend><div className="mt-1 flex flex-wrap gap-1">{weekdays.map((weekday, index) => <label key={weekday} className="cursor-pointer"><input className="peer sr-only" type="checkbox" checked={(days.length ? days : [...new Set((plan.data?.sessions ?? []).map(session => session.weekday))]).includes(index)} onChange={() => setDays(current => { const base = current.length ? current : [...new Set((plan.data?.sessions ?? []).map(session => session.weekday))]; return base.includes(index) ? base.filter(day => day !== index) : [...base, index].sort() })} /><span className="inline-flex h-8 items-center rounded-full border border-border px-2.5 text-xs peer-checked:border-accent peer-checked:bg-accent/10 peer-checked:text-foreground">{weekday.slice(0, 3)}</span></label>)}</div></fieldset>
        <button disabled={busy || !plan.data?.sessions.length} className="mt-3 h-9 rounded-lg bg-foreground px-3 text-xs font-medium text-background disabled:opacity-50">{busy ? 'Finding times…' : 'Find available times'}</button>
        {proposal && <div className="mt-3 border-t border-border/50 pt-3"><p className="text-sm font-medium">Schedule preview</p><p className="mt-1 text-xs text-muted-foreground">{proposal.scheduled.length} of {proposal.total_sessions} workouts · {proposal.timezone}</p>
          {proposal.conflicts.length > 0 && <p className="mt-2 rounded-lg bg-amber-500/10 px-2.5 py-2 text-xs text-amber-800 dark:text-amber-300">{proposal.conflicts.length} existing event conflict{proposal.conflicts.length === 1 ? '' : 's'} considered.</p>}
          {proposal.unscheduled.map((item, index) => <p key={`${item.session_id}-${index}`} className="mt-2 rounded-lg bg-destructive/5 px-2.5 py-2 text-xs text-muted-foreground">{item.title}: {item.reason}</p>)}
          <div className="mt-2 divide-y divide-border/40">{[...proposal.scheduled].sort((a, b) => new Date(proposalTimes[a.session_id]?.start ?? a.start_time).getTime() - new Date(proposalTimes[b.session_id]?.start ?? b.start_time).getTime()).map(item => { const draft = proposalTimes[item.session_id]; const startAt = new Date(draft.start); const endAt = new Date(startAt.getTime() + draft.minutes * 60_000); const formatDate = (date: Date) => date.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }); const formatTime = (date: Date) => date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); return <div key={item.session_id} className="py-3"><div className="flex items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-xs font-semibold tabular-nums text-accent">{formatTime(startAt)}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-foreground">{item.title}</p><p className="mt-0.5 text-xs text-muted-foreground">{formatDate(startAt)} · {formatTime(startAt)}–{formatTime(endAt)} · {draft.minutes} min</p></div><button type="button" aria-label={`Adjust ${item.title}`} onClick={() => setEditingProposalId(current => current === item.session_id ? null : item.session_id)} className="min-h-10 shrink-0 rounded-lg border border-border px-3 text-xs font-medium hover:bg-muted">{editingProposalId === item.session_id ? 'Done' : 'Adjust'}</button></div>{editingProposalId === item.session_id && <div className="mt-3 grid gap-3 rounded-xl bg-muted/40 p-3 sm:grid-cols-[minmax(0,1fr)_8rem]"><label className="text-xs text-muted-foreground">Date and start time<input aria-label={`${item.title} start`} type="datetime-local" value={draft.start} onChange={event => setProposalTimes(current => ({ ...current, [item.session_id]: { ...draft, start: event.target.value } }))} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3 text-base text-foreground" /></label><label className="text-xs text-muted-foreground">Duration · minutes<input aria-label={`${item.title} duration`} type="number" min="10" max="240" step="5" value={draft.minutes} onChange={event => setProposalTimes(current => ({ ...current, [item.session_id]: { ...draft, minutes: Number(event.target.value) } }))} className="mt-1 h-11 w-full rounded-lg border border-input bg-background px-3 text-base tabular-nums text-foreground" /></label></div>}</div> })}</div>
          <div className="sticky bottom-2 mt-3 flex gap-2 rounded-xl border border-border/60 bg-popover/95 p-2 text-popover-foreground shadow-apple-md backdrop-blur"><button type="button" disabled={busy || proposal.scheduled.length === 0} onClick={() => void confirmProposal()} className="min-h-11 flex-1 rounded-lg bg-accent px-3 text-sm font-medium text-accent-foreground disabled:opacity-50">{busy ? 'Saving…' : `Confirm ${proposal.scheduled.length} workouts`}</button><button type="button" disabled={busy} onClick={() => setProposal(null)} className="min-h-11 rounded-lg px-3 text-sm text-muted-foreground">Cancel</button></div>
        </div>}
      </form>
      {plan.data?.sessions.map(session => {
        const scheduled = localLinks[session.id] ?? (session.calendar_event_id && session.scheduled_start_time ? { id: session.calendar_event_id, title: session.title, description: 'Lumio · Planned workout', start_time: session.scheduled_start_time, end_time: session.scheduled_end_time ?? session.scheduled_start_time, all_day: false, color: '#34a853', training_session_id: session.id, workout_session_id: session.workout_session_id } satisfies CalendarEvent : null)
        const workoutStarted = !!(session.workout_session_id || scheduled?.workout_session_id)
        return <article key={session.id} aria-label={`${session.title}, week ${session.week_number}`} className="mt-3 rounded-xl bg-muted/40 p-3"><div className="flex items-center justify-between gap-2"><div><p className="text-xs font-medium">Week {session.week_number} · {weekdays[session.weekday]}</p><p className="mt-1 text-sm font-medium">{session.title} <span className="text-xs font-normal text-muted-foreground">· {session.estimated_minutes} min</span></p></div><button disabled={!canStart || !!session.workout_session_id} onClick={() => onStart(session.id)} className="h-9 shrink-0 rounded-lg bg-foreground px-3 text-xs font-medium text-background disabled:opacity-40">{session.workout_session_id ? 'Started' : 'Start'}</button></div>
          {scheduled ? <><a href={`/calendar?entity=${scheduled.id}`} className="mt-2 inline-flex text-xs text-accent underline-offset-2 hover:underline">Scheduled · {new Date(scheduled.start_time).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })} · View in Calendar</a>{workoutStarted ? <p className="mt-2 text-xs text-muted-foreground">Workout started; history is linked to this event.</p> : <div className="mt-2 flex gap-2"><button onClick={() => { setScheduleId(session.id); setStartsAt(localInput(scheduled.start_time)); setMinutes(Math.max(10, Math.round((new Date(scheduled.end_time).getTime() - new Date(scheduled.start_time).getTime()) / 60000))) }} className="h-8 rounded-lg border border-border px-3 text-xs">Reschedule</button><button onClick={() => void onCancel(session.id).then(() => setLocalLinks(current => { const next = { ...current }; delete next[session.id]; return next })).catch(() => undefined)} className="h-8 rounded-lg px-3 text-xs text-muted-foreground hover:text-destructive">Cancel workout</button></div>}</> : <button onClick={() => openSchedule(session)} className="mt-2 h-8 rounded-lg border border-border px-3 text-xs font-medium">Schedule</button>}
          {scheduleId === session.id && <form className="mt-2 flex flex-wrap items-center gap-2" onSubmit={event => { event.preventDefault(); if (!startsAt) return; void (scheduled ? onReschedule(scheduled, startsAt, minutes) : onSchedule(session, startsAt, minutes)).then(saved => { setLocalLinks(current => ({ ...current, [session.id]: saved })); setScheduleId(null) }).catch(() => undefined) }}><label className="sr-only" htmlFor={`schedule-${session.id}`}>Workout start time</label><input id={`schedule-${session.id}`} required type="datetime-local" value={startsAt} onChange={event => setStartsAt(event.target.value)} className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-2 text-xs" /><label className="sr-only" htmlFor={`duration-${session.id}`}>Workout duration</label><input id={`duration-${session.id}`} aria-label="Workout duration" type="number" min="10" max="240" step="5" value={minutes} onChange={event => setMinutes(Number(event.target.value))} className="h-9 w-20 rounded-lg border border-input bg-background px-2 text-xs" /><button type="submit" className="h-9 rounded-lg bg-accent px-3 text-xs font-medium text-accent-foreground">{scheduled ? 'Save time' : 'Add to Calendar'}</button><button type="button" onClick={() => setScheduleId(null)} className="h-9 px-2 text-xs text-muted-foreground">Cancel</button></form>}
          <ul className="mt-2 space-y-1">{session.exercises.map(exercise => <li key={exercise.id} className="text-xs text-muted-foreground">{exercise.name} · {exercise.target_sets} × {exercise.rep_min}–{exercise.rep_max}</li>)}</ul>
        </article>
      })}
    </>}
  </details>
}

function ActiveWorkout({ workout, rest, resting, onStopRest, onLog, onFinish, onAddExercise, exercises, search, onSearch }: { workout: WorkoutDetail; rest: number; resting: boolean; onStopRest: () => void; onLog: (exerciseId: string, number: number, reps: number, weight: number) => void; onFinish: () => void; onAddExercise: (exerciseId: string) => void; exercises: Exercise[]; search: string; onSearch: (value: string) => void }) {
  const [index, setIndex] = useState(0)
  useEffect(() => { setIndex(value => Math.min(value, Math.max(0, workout.exercises.length - 1))) }, [workout.exercises.length])
  const current = workout.exercises[index]
  return <section aria-label="Active workout" className="mx-auto w-full max-w-2xl rounded-2xl border border-border/50 bg-card p-4 sm:p-6">
    <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs font-medium uppercase tracking-wide text-accent">Workout in progress</p><h2 className="mt-1 truncate text-xl font-semibold tracking-tight">{workout.title}</h2><p className="mt-1 text-xs tabular-nums text-muted-foreground">Started {new Date(workout.started_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} · {workout.exercises.length} exercises</p></div><button onClick={onFinish} className="min-h-11 shrink-0 rounded-lg bg-foreground px-4 text-sm font-medium text-background">Finish</button></div>
    <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-accent transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${workout.exercises.length ? (index + 1) / workout.exercises.length * 100 : 0}%` }} /></div>
    {resting && <button onClick={onStopRest} aria-live="polite" className="mt-4 flex min-h-14 w-full items-center justify-between rounded-xl bg-accent/10 px-4 text-sm text-foreground"><span>Rest timer · tap to stop</span><span className="text-lg font-semibold tabular-nums">{Math.floor(rest / 60)}:{String(rest % 60).padStart(2, '0')}</span></button>}
    {current ? <><div className="mt-5 flex items-center justify-between"><span className="text-xs text-muted-foreground">Exercise {index + 1} of {workout.exercises.length}</span><div className="flex gap-2"><button disabled={index === 0} onClick={() => setIndex(value => Math.max(0, value - 1))} className="min-h-10 rounded-lg border border-border px-3 text-xs disabled:opacity-40">Previous</button><button disabled={index >= workout.exercises.length - 1} onClick={() => setIndex(value => Math.min(workout.exercises.length - 1, value + 1))} className="min-h-10 rounded-lg border border-border px-3 text-xs disabled:opacity-40">Next</button></div></div><ExerciseBlock key={current.id} exercise={current} onLog={onLog} /></> : <p className="py-10 text-center text-sm text-muted-foreground">Add an exercise to start tracking this workout.</p>}
    <details className="mt-5 border-t border-border/50 pt-4"><summary className="cursor-pointer text-sm font-medium">Add exercise</summary><div className="mt-3"><input aria-label="Search exercises to add" value={search} onChange={event => onSearch(event.target.value)} placeholder="Search movements" className="h-11 w-full rounded-lg border border-input bg-background px-3 text-base text-foreground" /><div className="mt-2 grid gap-2">{exercises.filter(exercise => !workout.exercises.some(item => item.exercise_id === exercise.id)).slice(0, 5).map(exercise => <button key={exercise.id} onClick={() => onAddExercise(exercise.id)} className="min-h-11 rounded-lg border border-border px-3 text-left text-sm hover:bg-muted">+ {exercise.name}</button>)}</div></div></details>
  </section>
}

function ExerciseBlock({ exercise, onLog }: { exercise: WorkoutDetail['exercises'][number]; onLog: (id: string, number: number, reps: number, weight: number) => void }) {
  const [reps, setReps] = useState(String(exercise.previous?.reps ?? 8))
  const [weight, setWeight] = useState(String(exercise.previous?.weight_kg ?? 0))
  const number = exercise.sets.length + 1
  return <div className="mt-5 border-t border-border/50 pt-4"><div className="flex items-start justify-between gap-3"><div><h3 className="text-lg font-semibold tracking-tight">{exercise.name}</h3><p className="mt-0.5 text-xs text-muted-foreground">{exercise.muscle_group} · {exercise.equipment}</p></div><span className="rounded-full bg-muted px-3 py-1.5 text-xs font-medium tabular-nums text-foreground">Set {number}</span></div>{exercise.previous && <p className="mt-3 rounded-lg bg-muted/50 px-3 py-2 text-xs tabular-nums text-foreground">Previous · {exercise.previous.weight_kg} kg × {exercise.previous.reps}</p>}<p className="mt-2 text-xs leading-relaxed text-muted-foreground">{exercise.instructions}</p><div className="mt-4 grid grid-cols-2 gap-3"><label className="text-xs text-muted-foreground">Repetitions<input aria-label={`${exercise.name} reps`} inputMode="numeric" type="number" min="1" value={reps} onChange={event => setReps(event.target.value)} className="mt-1 h-14 w-full rounded-xl border border-input bg-background px-4 text-xl font-semibold tabular-nums text-foreground" /></label><label className="text-xs text-muted-foreground">Weight · kg<input aria-label={`${exercise.name} weight`} inputMode="decimal" type="number" min="0" step="0.5" value={weight} onChange={event => setWeight(event.target.value)} className="mt-1 h-14 w-full rounded-xl border border-input bg-background px-4 text-xl font-semibold tabular-nums text-foreground" /></label></div><button onClick={() => onLog(exercise.id, number, Number(reps), Number(weight))} className="mt-3 min-h-12 w-full rounded-xl bg-accent px-4 text-sm font-semibold text-accent-foreground">Log set · {number}</button><div className="mt-3 flex flex-wrap gap-2">{exercise.sets.map(set => <span key={set.id} className="rounded-lg bg-muted px-3 py-2 text-xs tabular-nums text-foreground">{set.set_number} · {set.weight_kg} kg × {set.reps}</span>)}</div></div>
}

function MealPlans({ onChanged, view }: { onChanged: () => void; view: 'planner' | 'shopping' }) {
  const navigate = useNavigate()
  const client = useQueryClient()
  const [manualItem, setManualItem] = useState('')
  const plans = useQuery({ queryKey: ['fitness', 'meal-plans'], queryFn: api.fitness.mealPlans, retry: 1 })
  const [selected, setSelected] = useState('')
  const selectedPlan = plans.data?.find(item => item.id === selected) ?? plans.data?.[0]
  const detail = useQuery({ queryKey: ['fitness', 'meal-plan', selectedPlan?.id], queryFn: () => api.fitness.mealPlan(selectedPlan!.id), enabled: !!selectedPlan })
  const plan = detail.data
  const shop = useQuery({ queryKey: ['fitness', 'shopping-list', plan?.id, plan?.start_date, plan?.end_date], queryFn: () => api.fitness.findShoppingList(plan!.id, plan!.start_date, plan!.end_date), enabled: !!plan })
  const duplicate = useMutation({ mutationFn: api.fitness.duplicateMealPlan, onSuccess: value => { client.invalidateQueries({ queryKey: ['fitness', 'meal-plans'] }); setSelected(value.id); toast.success('Meal plan duplicated') }, onError: () => toast.error('Could not duplicate meal plan') })
  const consume = useMutation({ mutationFn: (id: string) => api.fitness.consumePlannedMeal(id), onSuccess: () => { onChanged(); client.invalidateQueries({ queryKey: ['fitness', 'meal-plans'] }); toast.success('Planned meal added to your diary') }, onError: () => toast.error('Could not log planned meal') })
  const createList = useMutation({ mutationFn: () => api.fitness.createShoppingList({ title: `Shopping · ${plan!.title}`, start_date: plan!.start_date, end_date: plan!.end_date, plan_id: plan!.id }), onSuccess: () => client.invalidateQueries({ queryKey: ['fitness', 'shopping-list'] }), onError: () => toast.error('Could not create shopping list') })
  const toggleItem = useMutation({ mutationFn: ({ id, purchased }: { id: string; purchased: boolean }) => api.fitness.updateShoppingItem(id, { purchased }), onSuccess: () => client.invalidateQueries({ queryKey: ['fitness', 'shopping-list'] }), onError: () => toast.error('Could not update shopping item') })
  const addShoppingItem = useMutation({ mutationFn: ({ id, name }: { id: string; name: string }) => api.fitness.addShoppingItem(id, name), onSuccess: () => { setManualItem(''); client.invalidateQueries({ queryKey: ['fitness', 'shopping-list'] }) }, onError: () => toast.error('Could not add shopping item') })
  const removeShoppingItem = useMutation({ mutationFn: api.fitness.deleteShoppingItem, onSuccess: () => client.invalidateQueries({ queryKey: ['fitness', 'shopping-list'] }), onError: () => toast.error('Could not remove shopping item') })
  const openNote = useMutation({ mutationFn: (id: string) => api.fitness.shoppingListNote(id), onSuccess: result => { client.invalidateQueries({ queryKey: ['notes'] }); navigate(`/notes?entity=${result.note.id}`) }, onError: () => toast.error('Could not open shopping note') })
  const updateQuantity = useMutation({ mutationFn: ({ id, quantity_g }: { id: string; quantity_g: number }) => api.fitness.updatePlannedItem(id, { quantity_g }), onSuccess: result => { client.setQueryData(['fitness', 'meal-plan', result.id], result); client.invalidateQueries({ queryKey: ['fitness', 'shopping-list'] }) }, onError: () => toast.error('Could not update planned quantity') })
  const deleteMeal = useMutation({ mutationFn: api.fitness.deletePlannedMeal, onSuccess: () => { client.invalidateQueries({ queryKey: ['fitness', 'meal-plan', plan?.id] }); client.invalidateQueries({ queryKey: ['fitness', 'shopping-list'] }) }, onError: () => toast.error('Could not remove planned meal') })
  return <section className="rounded-2xl border border-border/50 bg-card p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-medium">Meal plans</h2><p className="mt-1 text-xs text-muted-foreground">Planned food stays separate from your diary until you log it.</p></div>{selectedPlan && <button onClick={() => duplicate.mutate(selectedPlan.id)} disabled={duplicate.isPending} className="h-9 rounded-lg border border-border px-3 text-xs font-medium transition-colors hover:bg-muted disabled:opacity-50">Duplicate plan</button>}</div>
    {plans.isLoading || (selectedPlan && detail.isLoading) ? <div className="mt-4 h-16 animate-pulse rounded-xl bg-muted/60" /> : plans.isError || detail.isError ? <p role="alert" className="mt-4 rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-5 text-sm text-muted-foreground">Meal plans could not be loaded. Please try again.</p> : !plan ? <p className="mt-4 rounded-xl bg-muted/40 px-4 py-5 text-sm text-muted-foreground">Meal plans created with Lumio appear here.</p> : <>
      <label className="mt-4 block text-xs text-muted-foreground">Saved plan<select aria-label="Saved meal plan" value={plan.id} onChange={event => setSelected(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground">{plans.data?.map(item => <option key={item.id} value={item.id}>{item.title} · {item.start_date}–{item.end_date}</option>)}</select></label>
      {view === 'planner' && <div className="mt-3 divide-y divide-border/50 rounded-xl border border-border/50">{plan.meals.map(meal => { const consumed = meal.items.every(item => item.consumed); return <div key={meal.id} className="flex flex-wrap items-start gap-3 p-3"><div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><p className="text-xs font-medium text-muted-foreground">{meal.planned_date} · {mealNames[meal.meal_type]}</p><button aria-label={`Remove ${meal.title || mealNames[meal.meal_type]}`} onClick={() => deleteMeal.mutate(meal.id)} className="rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted">Remove</button></div>{meal.items.map(item => <label key={item.id} className="mt-1 flex items-center justify-between gap-2 text-sm"><span className="truncate">{item.food_name}</span><span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground"><input aria-label={`${item.food_name} planned grams`} inputMode="decimal" type="number" min="1" max="20000" defaultValue={item.quantity_g} onBlur={event => { const value = Number(event.currentTarget.value); if (value > 0 && value !== Number(item.quantity_g)) updateQuantity.mutate({ id: item.id, quantity_g: value }) }} className="w-16 rounded border border-transparent bg-transparent px-1 text-right tabular-nums text-foreground hover:border-border focus:border-border focus:outline-none" />g</span></label>)}<p className="mt-2 text-[11px] tabular-nums text-muted-foreground">{Math.round(meal.totals.calories)} kcal · P {Math.round(meal.totals.protein_g)} g · C {Math.round(meal.totals.carbs_g)} g · F {Math.round(meal.totals.fat_g)} g</p></div><button onClick={() => consume.mutate(meal.id)} disabled={consume.isPending || consumed} className="h-10 rounded-lg bg-accent px-3 text-xs font-medium text-accent-foreground disabled:cursor-default disabled:opacity-50">{consumed ? 'Logged' : 'Log meal'}</button></div> })}</div>}
      {view === 'shopping' && <div className="mt-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-medium">Shopping list</p><p className="mt-1 text-xs text-muted-foreground">Planned ingredients · {plan.start_date} to {plan.end_date}</p></div>{shop.data ? <button onClick={() => openNote.mutate(shop.data!.id)} disabled={openNote.isPending} className="min-h-10 rounded-lg border border-border px-3 text-xs font-medium hover:bg-muted">{shop.data.note_id ? 'Open in Notes' : 'Save to Notes'}</button> : <button onClick={() => createList.mutate()} disabled={createList.isPending || shop.isLoading} className="min-h-10 rounded-lg bg-accent px-3 text-xs font-medium text-accent-foreground">Create list</button>}</div>{shop.isLoading ? <p className="mt-2 text-xs text-muted-foreground">Loading list…</p> : shop.data?.items.length ? <ul className="mt-3 divide-y divide-border/40 rounded-xl border border-border/50">{shop.data.items.map(item => <li key={item.id} className="flex min-h-12 items-center gap-3 px-3 py-2"><input type="checkbox" aria-label={`Mark ${item.food_name} purchased`} checked={item.purchased} onChange={event => toggleItem.mutate({ id: item.id, purchased: event.target.checked })} className="size-4 accent-[var(--accent)]" /><span className={`min-w-0 flex-1 text-sm ${item.purchased ? 'text-muted-foreground line-through' : 'text-foreground'}`}>{item.food_name}</span><span className="text-xs tabular-nums text-muted-foreground">{item.quantity_g === null ? '—' : `${item.quantity_g} g`}</span><button aria-label={`Remove ${item.food_name} from shopping list`} onClick={() => removeShoppingItem.mutate(item.id)} className="min-h-9 rounded px-2 text-xs text-muted-foreground hover:bg-muted">Remove</button></li>)}</ul> : shop.data && <p className="mt-3 text-sm text-muted-foreground">No ingredients in this plan yet.</p>}{shop.data && <form className="mt-3 flex gap-2" onSubmit={event => { event.preventDefault(); if (manualItem.trim()) addShoppingItem.mutate({ id: shop.data!.id, name: manualItem.trim() }) }}><input aria-label="Manual shopping item" value={manualItem} onChange={event => setManualItem(event.target.value)} placeholder="Add an item" className="h-11 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm" /><button disabled={!manualItem.trim() || addShoppingItem.isPending} className="min-h-11 rounded-lg border border-border px-4 text-sm font-medium hover:bg-muted disabled:opacity-50">Add item</button></form>}</div>}
    </>}
  </section>
}

export function Fitness() {
  const [day, setDay] = useState(() => dateKey(new Date()))
  const [tab, setTab] = useState<'nutrition' | 'workouts'>('nutrition')
  const [nutritionSection, setNutritionSection] = useState<'diary' | 'planner' | 'shopping'>('diary')
  const [params] = useSearchParams()
  useEffect(() => { if (params.get('tab') === 'workouts') setTab('workouts') }, [params])
  const queryClient = useQueryClient()
  const diary = useQuery({ queryKey: ['fitness', 'day', day], queryFn: () => api.fitness.day(day) })
  const recent = useQuery({ queryKey: ['fitness', 'recent'], queryFn: api.fitness.recentFoods, enabled: tab === 'nutrition' })
  const favorites = useQuery({ queryKey: ['fitness', 'favorites'], queryFn: api.fitness.favorites, enabled: tab === 'nutrition' })
  const refreshNutrition = () => { queryClient.invalidateQueries({ queryKey: ['fitness', 'day'] }); queryClient.invalidateQueries({ queryKey: ['fitness', 'recent'] }) }
  const addMeal = useMutation({ mutationFn: ({ food, type, grams, foodId }: { food: FoodResult; type: MealType; grams: number; foodId?: string }) => {
    if (!Number.isFinite(grams) || grams <= 0) throw new Error('Enter a valid amount')
    return api.fitness.addMeal({ food_name: food.name, quantity_g: grams, meal_type: type, source: food.source ?? 'open_food_facts', source_id: food.source === 'manual' ? null : food.source_id ?? food.id,
      food_id: foodId, eaten_at: `${day}T12:00:00`, nutrients_per_100g: { calories: food.calories, protein_g: food.protein_g, carbs_g: food.carbs_g, fat_g: food.fat_g } })
  }, onSuccess: () => { refreshNutrition(); toast.success('Food added to your diary') }, onError: () => toast.error('Could not add food') })
  const removeMeal = useMutation({ mutationFn: api.fitness.deleteMeal, onSuccess: refreshNutrition, onError: () => toast.error('Could not remove food') })
  const repeatMeal = useMutation({ mutationFn: ({ id, day }: { id: string; day: string }) => api.fitness.repeatMeal(id, `${day}T12:00:00`), onSuccess: () => { refreshNutrition(); toast.success('Meal repeated') }, onError: () => toast.error('Could not repeat meal') })
  const editMeal = useMutation({ mutationFn: ({ id, values }: { id: string; values: { meal_type: MealType; food_name: string; quantity_g: number } }) => api.fitness.updateMeal(id, values), onSuccess: refreshNutrition, onError: () => toast.error('Could not update meal') })
  const goals = useMutation({ mutationFn: api.fitness.saveGoals, onSuccess: refreshNutrition, onError: () => toast.error('Could not update targets') })
  const favorite = useMutation({ mutationFn: ({ food, value }: { food: FoodResult; value: boolean }) => {
    const saved = favoriteFoods.find(item => item.id === food.id || (item.source_id && item.source_id === (food.source_id ?? food.id)))
    if (saved) return api.fitness.updateFavorite(saved.id, value)
    if (value) return api.fitness.saveFavorite(food, food.source ?? 'open_food_facts')
    return Promise.resolve(undefined)
  },
  onSuccess: () => queryClient.invalidateQueries({ queryKey: ['fitness', 'favorites'] }), onError: () => toast.error('Could not update favorites') })
  const recentFoods = recent.data ?? emptyFoods
  const favoriteFoods = favorites.data ?? emptyFoods
  const favoriteIds = useMemo(() => new Set(favoriteFoods.flatMap(food => [food.id, food.source_id ?? ''])), [favoriteFoods])
  return <main className="mx-auto w-full max-w-6xl px-4 pb-12 pt-6 sm:px-7 lg:px-10">
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground"><Activity className="size-3.5 text-accent" /> Personal wellbeing</p><h1 className="text-3xl font-semibold tracking-tight sm:text-[2rem]">Fitness</h1><p className="mt-1 text-sm text-muted-foreground">A little more awareness, one day at a time.</p></div>
      <div className="flex max-w-full overflow-x-auto rounded-xl border border-border/60 bg-card p-1" role="tablist" aria-label="Fitness sections"><button onClick={() => setTab('nutrition')} className={`flex h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm transition-colors ${tab === 'nutrition' ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'}`} role="tab" aria-selected={tab === 'nutrition'}><Apple className="size-4" /> Nutrition</button><button onClick={() => setTab('workouts')} className={`flex h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm transition-colors ${tab === 'workouts' ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'}`} role="tab" aria-selected={tab === 'workouts'}><Dumbbell className="size-4" /> Workouts</button></div>
    </header>
    {tab === 'nutrition' ? <div className="space-y-4">
      <div className="inline-flex max-w-full overflow-x-auto rounded-xl border border-border/60 bg-card p-1" role="tablist" aria-label="Nutrition sections">{([['diary', 'Diary'], ['planner', 'Meal planner'], ['shopping', 'Shopping list']] as const).map(([value, label]) => <button key={value} role="tab" aria-selected={nutritionSection === value} onClick={() => setNutritionSection(value)} className={`min-h-10 shrink-0 rounded-lg px-3 text-sm transition-colors ${nutritionSection === value ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>{label}</button>)}</div>
      {nutritionSection === 'diary' && <><DailySummary day={day} data={diary.data} loading={diary.isLoading} onDayChange={setDay} onSaveGoals={value => goals.mutate(value)} />{diary.isError && <p role="status" className="rounded-xl bg-destructive/5 px-3 py-2 text-xs text-muted-foreground">Nutrition summary could not be loaded. Try again.</p>}<div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.8fr)]"><MealDiary meals={diary.data?.meals ?? []} onDelete={id => removeMeal.mutate(id)} onRepeat={id => repeatMeal.mutate({ id, day })} onEdit={(id, values) => editMeal.mutate({ id, values })} /><div className="xl:sticky xl:top-20"><FoodLogger recent={recentFoods} favorites={favoriteFoods} favoriteIds={favoriteIds} day={day} onFavoriteChange={(food, value) => favorite.mutate({ food, value })} onAddMeal={(food, type, grams, foodId) => addMeal.mutate({ food, type, grams, foodId })} /></div></div></>}
      {nutritionSection === 'planner' && <MealPlans view="planner" onChanged={refreshNutrition} />}
      {nutritionSection === 'shopping' && <MealPlans view="shopping" onChanged={refreshNutrition} />}
    </div> : <Workouts />}
  </main>
}
