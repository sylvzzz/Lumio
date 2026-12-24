import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Activity, Apple, ChevronLeft, ChevronRight, Dumbbell, Heart, Pencil, Plus, Search, Trash2, Droplets, Scale, LineChart } from 'lucide-react'
import { toast } from 'sonner'
import { api, type CalendarEvent, type Exercise, type FitnessDay, type FitnessProfile, type FoodResult, type MealEntry, type NutritionValues, type TrainingPlan, type TrainingPlanSession, type TrainingScheduleEntry, type TrainingSchedulePreview, type WorkoutDetail } from '@/lib/api'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useLang } from '@/hooks/useUser'

type MealType = MealEntry['meal_type']
const mealNames: Record<MealType, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snacks' }
const tx = (pt: boolean, ptText: string, enText: string) => pt ? ptText : enText
const emptyFoods: FoodResult[] = []
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const localInput = (iso: string) => { const date = new Date(iso); return `${dateKey(date)}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}` }

function FitnessOnboarding({ profile, onDone, initialStep = 0 }: { profile: FitnessProfile; onDone: () => void; initialStep?: number }) {
  const pt = useLang() === 'pt'
  const client = useQueryClient()
  const [step, setStep] = useState(initialStep || profile.onboarding_step || 0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof api.fitness.goalPreview>> | null>(null)
  const [values, setValues] = useState({
    age: profile.age?.toString() ?? '', height: profile.height_cm?.toString() ?? '', weight: profile.weight_kg?.toString() ?? '', equation: profile.energy_equation ?? 'female' as 'male' | 'female',
    goal: profile.goal_type ?? '', targetWeight: profile.target_weight_kg?.toString() ?? '', timeline: 'rate', duration: '', rate: '', targetDate: profile.target_date ?? '', activity: profile.activity_level ?? 'moderate', frequency: String(profile.preferred_training_days.length || 3), dietary: profile.dietary_preferences.join(', '), allergies: profile.allergies.join(', '),
  })
  const weightGoal = ['lose_weight', 'gain_weight', 'build_muscle'].includes(values.goal)
  const update = (key: keyof typeof values, value: string) => { setValues(current => ({ ...current, [key]: value })); setPreview(null); setError('') }
  const persist = async (onboarding_step: number) => {
    await api.fitness.updateProfile({
      age: values.age ? Number(values.age) : profile.age, height_cm: values.height ? Number(values.height) : null,
      weight_kg: values.weight ? Number(values.weight.replace(',', '.')) : null, energy_equation: values.equation,
      goal_type: values.goal || null, target_weight_kg: weightGoal && values.targetWeight ? Number(values.targetWeight.replace(',', '.')) : null,
      target_date: weightGoal ? values.targetDate || null : null, weekly_rate_kg: weightGoal && values.rate ? Number(values.rate.replace(',', '.')) * (values.goal === 'lose_weight' ? -1 : 1) : null,
      activity_level: values.activity, preferred_training_days: Array.from({ length: Number(values.frequency) }, (_, index) => index),
      dietary_preferences: values.dietary.split(',').map(value => value.trim()).filter(Boolean), allergies: values.allergies.split(',').map(value => value.trim()).filter(Boolean),
      measurement_system: 'metric', onboarding_step,
    })
    await client.invalidateQueries({ queryKey: ['fitness', 'profile'] })
  }
  const next = async () => {
    const current = step
    if (current === 2 && !values.goal) { setError(tx(pt, 'Escolhe um objetivo ou seleciona apenas registar alimentação.', 'Choose a goal or select nutrition tracking only.')); return }
    setSaving(true); setError('')
    try { await persist(current + 1); setStep(current + 1) } catch { setError(tx(pt, 'Não foi possível guardar este passo. Tenta novamente.', 'Could not save this step. Try again.')) } finally { setSaving(false) }
  }
  const skip = async () => {
    setSaving(true)
    try { await api.fitness.updateProfile({ onboarding_skipped: true, onboarding_step: step }); await client.invalidateQueries({ queryKey: ['fitness', 'profile'] }); onDone() }
    catch { setError(tx(pt, 'Não foi possível guardar. Tenta novamente.', 'Could not save. Try again.')) } finally { setSaving(false) }
  }
  const calculate = async () => {
    if (preview || values.goal === 'track_only') return
    if (!values.age || !values.height || !values.weight) { setError(tx(pt, 'Para calcular objetivos, volta atrás e indica idade, altura e peso.', 'To calculate targets, go back and enter your age, height and weight.')); return }
    setSaving(true); setError('')
    try {
      const body: Parameters<typeof api.fitness.goalPreview>[0] = {
        age: Number(values.age), height_cm: Number(values.height.replace(',', '.')), weight_kg: Number(values.weight.replace(',', '.')),
        equation: values.equation, activity_level: values.activity,
        goal: values.goal === 'build_muscle' ? 'gain_weight' : values.goal,
        ...(weightGoal && values.targetWeight ? { target_weight_kg: Number(values.targetWeight.replace(',', '.')) } : {}),
        ...(weightGoal && values.targetWeight && values.timeline === 'date' && values.targetDate ? { target_date: values.targetDate } : {}),
        ...(weightGoal && values.targetWeight && values.timeline === 'duration' && values.duration ? { duration_weeks: Number(values.duration) } : {}),
        ...(weightGoal && values.targetWeight && values.timeline === 'rate' && values.rate ? { weekly_rate_kg: Number(values.rate.replace(',', '.')) * (values.goal === 'lose_weight' ? -1 : 1) } : {}),
      }
      const result = await api.fitness.goalPreview(body); setPreview(result)
    } catch (reason) { setError(reason instanceof Error ? reason.message : tx(pt, 'Não foi possível calcular os objetivos.', 'Could not calculate targets.')) }
    finally { setSaving(false) }
  }
  const finish = async (accept: boolean) => {
    setSaving(true); setError('')
    try {
      if (accept && preview) await api.fitness.saveGoals({ calories: preview.calories, protein_g: preview.protein_g, carbs_g: preview.carbs_g, fat_g: preview.fat_g, source: 'calculated' })
      if (values.weight) await api.fitness.saveWeight({ recorded_on: dateKey(new Date()), weight_kg: Number(values.weight.replace(',', '.')) })
      await api.fitness.updateProfile({ onboarding_completed: true, onboarding_skipped: false, onboarding_step: 7 })
      await client.invalidateQueries({ queryKey: ['fitness'] }); onDone()
    } catch { setError(tx(pt, 'Não foi possível guardar o resumo. Tenta novamente.', 'Could not save your summary. Try again.')) } finally { setSaving(false) }
  }
  const titles = pt ? ['Bem-vindo ao Fitness', 'Sobre ti', 'O teu objetivo', 'Configurar o objetivo', 'Movimento diário', 'Preferências alimentares', 'Os teus objetivos sugeridos'] : ['Welcome to Fitness', 'About you', 'Your goal', 'Set up your goal', 'Daily movement', 'Food preferences', 'Your suggested targets']
  const inputClass = 'mt-1 h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/40'
  const field = (label: string, content: React.ReactNode, help?: string) => <label className="block text-sm font-medium text-foreground">{label}{content}<span className="mt-1 block text-xs font-normal text-muted-foreground">{help}</span></label>
  return <div className="fixed inset-0 z-50 overflow-y-auto bg-background/95 px-4 py-6 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="fitness-onboarding-title">
    <div className="mx-auto flex min-h-full max-w-2xl items-center"><section className="w-full rounded-2xl border border-border/50 bg-card p-5 shadow-apple-lg sm:p-8">
      <div className="mb-6 flex items-center justify-between"><span className="text-xs font-medium text-muted-foreground">{step === 0 ? tx(pt, 'Opcional', 'Optional') : `${tx(pt, 'Passo', 'Step')} ${step} ${tx(pt, 'de', 'of')} 6`}</span><button disabled={saving} onClick={skip} className="min-h-10 rounded-lg px-3 text-sm text-muted-foreground hover:bg-muted">{tx(pt, 'Explorar sem configurar', 'Explore without setup')}</button></div>
      {step > 0 && <div className="mb-6 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-accent transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${step / 6 * 100}%` }} /></div>}
      <h1 id="fitness-onboarding-title" className="text-2xl font-semibold tracking-tight text-foreground">{titles[step]}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{step === 0 ? tx(pt, 'Regista refeições, acompanha objetivos e organiza os teus treinos. Começa pelo que te for útil.', 'Log meals, follow your goals and plan workouts. Start with what is useful to you.') : step === 1 ? tx(pt, 'Usamos estes dados apenas para uma estimativa inicial. Podes alterá-los mais tarde.', 'We use this information for an initial estimate. You can change it later.') : step === 6 ? tx(pt, 'São estimativas editáveis. Não precisas de objetivos nutricionais para registar refeições.', 'These are editable estimates. You do not need nutrition targets to log meals.') : ''}</p>
      <div className="mt-6 space-y-4">
        {step === 0 && <div className="rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">{tx(pt, 'A configuração é opcional e não usa IA. Podes começar já a explorar os treinos e a alimentação.', 'Setup is optional and does not use AI. You can explore workouts and nutrition now.')}</div>}
        {step === 1 && <div className="grid gap-4 sm:grid-cols-2">{field(tx(pt, 'Idade', 'Age'), <input className={inputClass} type="number" min="13" max="110" value={values.age} onChange={event => update('age', event.target.value)} />, tx(pt, 'A estimativa energética só é apresentada entre os 19 e 78 anos.', 'Energy estimates are only available for ages 19–78.'))}{field(tx(pt, 'Altura (cm)', 'Height (cm)'), <input className={inputClass} inputMode="decimal" value={values.height} onChange={event => update('height', event.target.value)} />)}{field(tx(pt, 'Peso atual (kg)', 'Current weight (kg)'), <input className={inputClass} inputMode="decimal" value={values.weight} onChange={event => update('weight', event.target.value)} />)}{field(tx(pt, 'Equação de energia', 'Energy equation'), <select className={inputClass} value={values.equation} onChange={event => update('equation', event.target.value)}><option value="female">{tx(pt, 'Feminina', 'Female')}</option><option value="male">{tx(pt, 'Masculina', 'Male')}</option></select>, tx(pt, 'Escolhe a equação adequada; o Lumio não a infere do teu perfil.', 'Choose the suitable equation; Lumio does not infer it from your profile.'))}</div>}
        {step === 2 && <div className="grid gap-2 sm:grid-cols-2">{[['lose_weight', 'Perder peso', 'Lose weight'], ['gain_weight', 'Ganhar peso', 'Gain weight'], ['build_muscle', 'Desenvolver músculo', 'Build muscle'], ['maintain', 'Manter o peso', 'Maintain weight'], ['recomposition', 'Recomposição corporal', 'Body recomposition'], ['general_fitness', 'Melhorar a condição física', 'Improve fitness'], ['track_only', 'Só registar alimentação', 'Track nutrition only']].map(([value, p, e]) => <button key={value} onClick={() => update('goal', value)} className={`min-h-12 rounded-xl border px-3 text-left text-sm transition-colors ${values.goal === value ? 'border-accent bg-accent/10 text-foreground' : 'border-border/60 hover:bg-muted'}`}>{tx(pt, p, e)}</button>)}</div>}
        {step === 3 && values.goal !== 'maintain' && values.goal !== 'general_fitness' && values.goal !== 'track_only' && <div className="space-y-4">{(values.goal === 'lose_weight' || values.goal === 'gain_weight' || values.goal === 'build_muscle') && field(tx(pt, 'Peso desejado (kg)', 'Target weight (kg)'), <input className={inputClass} inputMode="decimal" value={values.targetWeight} onChange={event => update('targetWeight', event.target.value)} />, tx(pt, 'Opcional. A diferença total é calculada a partir do peso atual.', 'Optional. Total weight change is calculated from your current weight.'))}{values.targetWeight && <>{field(tx(pt, 'Como queres definir o prazo?', 'How would you like to set the timeline?'), <select className={inputClass} value={values.timeline} onChange={event => update('timeline', event.target.value)}><option value="rate">{tx(pt, 'Ritmo semanal', 'Weekly rate')}</option><option value="duration">{tx(pt, 'Duração', 'Duration')}</option><option value="date">{tx(pt, 'Data desejada', 'Target date')}</option></select>)}{values.timeline === 'rate' && field(tx(pt, 'Ritmo por semana (kg)', 'Weekly rate (kg)'), <input className={inputClass} inputMode="decimal" value={values.rate} onChange={event => update('rate', event.target.value)} />, tx(pt, 'A perda é limitada a 0,5 kg/semana e o ganho a 0,25 kg/semana.', 'Loss is limited to 0.5 kg/week and gain to 0.25 kg/week.'))}{values.timeline === 'duration' && field(tx(pt, 'Duração (semanas)', 'Duration (weeks)'), <input className={inputClass} type="number" min="1" max="260" value={values.duration} onChange={event => update('duration', event.target.value)} />)}{values.timeline === 'date' && field(tx(pt, 'Data desejada', 'Target date'), <input className={inputClass} type="date" value={values.targetDate} onChange={event => update('targetDate', event.target.value)} />)}</>}</div>}
        {step === 3 && (values.goal === 'maintain' || values.goal === 'general_fitness' || values.goal === 'track_only' || values.goal === 'recomposition') && <p className="rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">{tx(pt, 'Não é necessário definir um peso alvo para este objetivo.', 'You do not need a target weight for this goal.')}</p>}
        {step === 4 && <div className="grid gap-4 sm:grid-cols-2">{field(tx(pt, 'Atividade diária', 'Daily activity'), <select className={inputClass} value={values.activity} onChange={event => update('activity', event.target.value)}><option value="sedentary">{tx(pt, 'Pouco movimento no dia a dia', 'Mostly sitting during the day')}</option><option value="light">{tx(pt, 'Algumas caminhadas ou movimento leve', 'Some walking or light movement')}</option><option value="moderate">{tx(pt, 'Movimento regular durante o dia', 'Regular movement through the day')}</option><option value="active">{tx(pt, 'Trabalho ou rotina bastante ativa', 'Physically active work or routine')}</option><option value="very_active">{tx(pt, 'Muito ativo na maioria dos dias', 'Very active most days')}</option></select>)}{field(tx(pt, 'Treinos por semana', 'Workouts per week'), <select className={inputClass} value={values.frequency} onChange={event => update('frequency', event.target.value)}>{[0,1,2,3,4,5,6,7].map(count => <option key={count} value={count}>{count}</option>)}</select>)}</div>}
        {step === 5 && <div className="space-y-4">{field(tx(pt, 'Preferências alimentares (opcional)', 'Food preferences (optional)'), <input className={inputClass} value={values.dietary} onChange={event => update('dietary', event.target.value)} placeholder={tx(pt, 'vegetariana, mediterrânica…', 'vegetarian, Mediterranean…')} />, tx(pt, 'Separa várias opções por vírgulas.', 'Separate multiple preferences with commas.'))}{field(tx(pt, 'Alergias (opcional)', 'Allergies (optional)'), <input className={inputClass} value={values.allergies} onChange={event => update('allergies', event.target.value)} placeholder={tx(pt, 'amendoim, marisco…', 'peanuts, shellfish…')} />)}</div>}
        {step === 6 && (values.goal === 'track_only' ? <div className="rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">{tx(pt, 'Podes registar alimentação sem definir calorias ou macros.', 'You can log meals without setting calorie or macro targets.')}</div> : preview ? <div className="grid grid-cols-2 gap-3">{[[tx(pt, 'Manutenção', 'Maintenance'), `${preview.maintenance_kcal.toLocaleString(pt ? 'pt-PT' : 'en-GB')} kcal`], [tx(pt, 'Objetivo diário', 'Daily target'), `${preview.calories.toLocaleString(pt ? 'pt-PT' : 'en-GB')} kcal`], [tx(pt, 'Proteína', 'Protein'), `${preview.protein_g} g`], [tx(pt, 'Hidratos de carbono', 'Carbohydrates'), `${preview.carbs_g} g`], [tx(pt, 'Gordura', 'Fat'), `${preview.fat_g} g`], [tx(pt, 'Prazo estimado', 'Estimated timeline'), preview.assumptions.estimated_weeks ? `${preview.assumptions.estimated_weeks} ${tx(pt, 'semanas', 'weeks')}` : tx(pt, 'Sem previsão', 'No estimate')]].map(([label, value]) => <div key={label} className="rounded-xl border border-border/50 bg-background p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-lg font-semibold tabular-nums text-foreground">{value}</p></div>)}</div> : saving ? <p role="status" className="text-sm text-muted-foreground">{tx(pt, 'A calcular…', 'Calculating…')}</p> : <button onClick={calculate} className="min-h-11 rounded-xl border border-border px-4 text-sm">{tx(pt, 'Calcular novamente', 'Calculate preview')}</button>)}
        {preview && step === 6 && <p className="text-xs text-muted-foreground">{tx(pt, 'Estimativa Mifflin–St Jeor; o nível de atividade inclui os treinos. Os resultados variam e não são uma previsão garantida.', 'Mifflin–St Jeor estimate; activity includes workouts. Results vary and are not a guaranteed prediction.')}</p>}
        {error && <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
      </div>
      <div className="mt-7 flex flex-wrap justify-between gap-3">{step > 0 ? <button disabled={saving} onClick={() => setStep(value => value - 1)} className="min-h-11 rounded-xl border border-border px-4 text-sm hover:bg-muted">{tx(pt, 'Voltar', 'Back')}</button> : <span />}{step < 6 ? <button disabled={saving} onClick={() => step === 0 ? setStep(1) : void next()} className="min-h-11 rounded-xl bg-accent px-5 text-sm font-medium text-accent-foreground disabled:opacity-50">{tx(pt, 'Continuar', 'Continue')}</button> : <div className="flex gap-2"><button disabled={saving} onClick={() => void finish(false)} className="min-h-11 rounded-xl border border-border px-4 text-sm">{tx(pt, 'Continuar sem objetivos', 'Continue without targets')}</button><button disabled={saving || (!preview && values.goal !== 'track_only')} onClick={() => void finish(!!preview)} className="min-h-11 rounded-xl bg-accent px-5 text-sm font-medium text-accent-foreground">{values.goal === 'track_only' ? tx(pt, 'Começar a registar', 'Start tracking') : tx(pt, 'Guardar e continuar', 'Save and continue')}</button></div>}</div>
    </section></div>
  </div>
}

function WeightCard() {
  const pt = useLang() === 'pt'
  const client = useQueryClient()
  const [amount, setAmount] = useState('')
  const [recordedOn, setRecordedOn] = useState(dateKey(new Date()))
  const [editing, setEditing] = useState<string | null>(null)
  const weights = useQuery({ queryKey: ['fitness', 'weights'], queryFn: () => api.fitness.weightEntries() })
  const save = useMutation({ mutationFn: (id?: string) => {
    const parsed = Number(amount.replace(',', '.'))
    if (!Number.isFinite(parsed) || parsed < 20 || parsed > 500) throw new Error('range')
    return api.fitness.saveWeight({ recorded_on: recordedOn, weight_kg: parsed }, id)
  }, onSuccess: () => { setAmount(''); setEditing(null); client.invalidateQueries({ queryKey: ['fitness', 'weights'] }); client.invalidateQueries({ queryKey: ['fitness', 'profile'] }) } })
  const remove = useMutation({ mutationFn: api.fitness.deleteWeight, onSuccess: () => { client.invalidateQueries({ queryKey: ['fitness', 'weights'] }); client.invalidateQueries({ queryKey: ['fitness', 'profile'] }) } })
  const entries = weights.data ?? []
  const latest = entries[0]
  const change = entries.length > 1 ? Number(latest.weight_kg) - Number(entries[1].weight_kg) : null
  const beginEdit = (entry: typeof entries[number]) => { setEditing(entry.id); setAmount(String(entry.weight_kg)); setRecordedOn(entry.recorded_on) }
  return <section className="rounded-2xl border border-border/50 bg-card p-4 sm:p-5">
    <div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent"><Scale className="size-5" /></span><div className="min-w-0 flex-1"><h2 className="text-sm font-semibold">{tx(pt, 'Peso', 'Weight')}</h2>{weights.isLoading ? <p className="mt-1 text-xs text-muted-foreground">{tx(pt, 'A carregar…', 'Loading…')}</p> : latest ? <div className="mt-1 flex items-baseline gap-2"><span className="text-2xl font-semibold tracking-tight tabular-nums">{Number(latest.weight_kg).toLocaleString(pt ? 'pt-PT' : 'en-GB')} kg</span><span className="text-xs text-muted-foreground">{change === null ? tx(pt, 'primeiro registo', 'latest') : `${change > 0 ? '+' : ''}${change.toLocaleString(pt ? 'pt-PT' : 'en-GB')} kg`}</span></div> : <p className="mt-1 text-sm text-muted-foreground">{tx(pt, 'Ainda sem registos.', 'No measurements yet.')}</p>}</div></div>
    <form className="mt-4 grid grid-cols-[1fr_1.2fr_auto] items-end gap-2" onSubmit={event => { event.preventDefault(); save.mutate(editing ?? undefined) }}><label className="min-w-0 text-xs text-muted-foreground">{tx(pt, 'Peso (kg)', 'Weight (kg)')}<input aria-label={tx(pt, 'Peso em kg', 'Weight in kg')} inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground" /></label><label className="min-w-0 text-xs text-muted-foreground">{tx(pt, 'Data', 'Date')}<input aria-label={tx(pt, 'Data do peso', 'Weight date')} type="date" value={recordedOn} onChange={event => setRecordedOn(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-input bg-background px-2 text-sm text-foreground" /></label><button disabled={!amount || save.isPending} className="h-11 rounded-xl bg-accent px-3 text-sm font-medium text-accent-foreground disabled:opacity-50">{editing ? tx(pt, 'Guardar', 'Save') : tx(pt, 'Registar', 'Log')}</button></form>
    {save.isError && <p role="alert" className="mt-2 text-xs text-destructive">{tx(pt, 'Introduz um peso válido entre 20 e 500 kg.', 'Enter a valid weight from 20 to 500 kg.')}</p>}
    {entries.length > 0 && <div className="mt-3 divide-y divide-border/40">{entries.slice(0, 3).map(entry => <div key={entry.id} className="flex min-h-10 items-center gap-2 text-xs"><span className="flex-1 text-muted-foreground">{new Date(`${entry.recorded_on}T12:00:00`).toLocaleDateString(pt ? 'pt-PT' : 'en-GB', { dateStyle: 'medium' })}</span><span className="font-medium tabular-nums">{Number(entry.weight_kg).toLocaleString(pt ? 'pt-PT' : 'en-GB')} kg</span><button aria-label={`${tx(pt, 'Editar peso', 'Edit weight')} ${entry.recorded_on}`} onClick={() => beginEdit(entry)} className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted"><Pencil className="size-3.5" /></button><button aria-label={`${tx(pt, 'Apagar peso', 'Delete weight')} ${entry.recorded_on}`} onClick={() => remove.mutate(entry.id)} className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-destructive"><Trash2 className="size-3.5" /></button></div>)}</div>}
  </section>
}

function WaterCard({ day }: { day: string }) {
  const pt = useLang() === 'pt'
  const client = useQueryClient()
  const [custom, setCustom] = useState('')
  const [goal, setGoal] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const water = useQuery({ queryKey: ['fitness', 'water', day], queryFn: () => api.fitness.waterDay(day) })
  const add = useMutation({ mutationFn: (ml: number) => api.fitness.addWater(ml), onSuccess: () => client.invalidateQueries({ queryKey: ['fitness', 'water', day] }) })
  const edit = useMutation({ mutationFn: ({ id, amount }: { id: string; amount: number }) => api.fitness.updateWater(id, amount), onSuccess: () => { setEditing(null); setCustom(''); client.invalidateQueries({ queryKey: ['fitness', 'water', day] }) } })
  const remove = useMutation({ mutationFn: api.fitness.deleteWater, onSuccess: () => client.invalidateQueries({ queryKey: ['fitness', 'water', day] }) })
  const saveGoal = useMutation({ mutationFn: () => api.fitness.saveWaterGoal(Number(goal)), onSuccess: () => { setGoal(''); client.invalidateQueries({ queryKey: ['fitness', 'water', day] }) } })
  const current = water.data?.total_ml ?? 0
  const target = water.data?.target_ml
  const progress = target ? Math.min(100, current / target * 100) : 0
  return <section className="rounded-2xl border border-border/50 bg-card p-4 sm:p-5">
    <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-sky-500/10 text-sky-600"><Droplets className="size-5" /></span><div className="min-w-0 flex-1"><h2 className="text-sm font-semibold">{tx(pt, 'Água', 'Water')}</h2><p className="mt-1 text-sm tabular-nums"><strong className="text-lg">{current.toLocaleString(pt ? 'pt-PT' : 'en-GB')} ml</strong>{target ? <span className="text-muted-foreground"> / {target.toLocaleString(pt ? 'pt-PT' : 'en-GB')} ml</span> : <span className="ml-2 text-xs text-muted-foreground">{tx(pt, 'define um objetivo opcional', 'optional target')}</span>}</p></div></div>
    {target && <div role="progressbar" aria-label={tx(pt, 'Progresso de água', 'Water progress')} aria-valuenow={current} aria-valuemax={target} className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-sky-500 transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${progress}%` }} /></div>}
    <div className="mt-3 flex flex-wrap gap-2">{[150, 250, 500].map(ml => <button key={ml} disabled={add.isPending} onClick={() => add.mutate(ml)} className="min-h-10 rounded-xl border border-border px-3 text-xs font-medium hover:bg-muted">+{ml} ml</button>)}<form className="flex min-w-0 flex-1 gap-2" onSubmit={event => { event.preventDefault(); const amount = Number(custom); if (amount > 0 && amount <= 5000) { add.mutate(amount); setCustom('') } }}><input aria-label={tx(pt, 'Outra quantidade em ml', 'Custom amount in ml')} inputMode="numeric" value={custom} onChange={event => setCustom(event.target.value)} placeholder={tx(pt, 'Outra quantidade', 'Other amount')} className="h-10 min-w-0 flex-1 rounded-xl border border-input bg-background px-3 text-xs" /><button disabled={!custom || add.isPending} className="h-10 rounded-xl bg-accent px-3 text-xs font-medium text-accent-foreground disabled:opacity-50">{tx(pt, 'Adicionar', 'Add')}</button></form></div>
    <div className="mt-3 flex items-center gap-2"><input aria-label={tx(pt, 'Objetivo de água em ml', 'Water target in ml')} inputMode="numeric" value={goal || target?.toString() || ''} onChange={event => setGoal(event.target.value)} placeholder={tx(pt, 'Objetivo opcional em ml', 'Optional target in ml')} className="h-10 min-w-0 flex-1 rounded-xl border border-input bg-background px-3 text-xs" /><button disabled={!goal || saveGoal.isPending} onClick={() => saveGoal.mutate()} className="h-10 rounded-xl border border-border px-3 text-xs font-medium hover:bg-muted">{tx(pt, 'Guardar objetivo', 'Save target')}</button></div>
    {water.data?.entries.length ? <div className="mt-2 flex flex-wrap gap-1.5">{water.data.entries.map(entry => <span key={entry.id} className="inline-flex items-center gap-1 rounded-lg bg-muted px-2 py-1 text-xs tabular-nums"><button aria-label={`${tx(pt, 'Editar', 'Edit')} ${entry.amount_ml} ml`} onClick={() => { setEditing(entry.id); setCustom(String(entry.amount_ml)) }}>{entry.amount_ml} ml</button><button aria-label={`${tx(pt, 'Remover', 'Remove')} ${entry.amount_ml} ml`} onClick={() => remove.mutate(entry.id)} className="px-1 text-muted-foreground hover:text-destructive">×</button></span>)}</div> : null}
    {editing && <form className="mt-2 flex gap-2" onSubmit={event => { event.preventDefault(); const amount = Number(custom); if (amount > 0 && amount <= 5000) edit.mutate({ id: editing, amount }) }}><input aria-label={tx(pt, 'Editar quantidade de água em ml', 'Edit water amount in ml')} inputMode="numeric" value={custom} onChange={event => setCustom(event.target.value)} className="h-10 min-w-0 flex-1 rounded-xl border border-input bg-background px-3 text-xs" /><button disabled={!custom || edit.isPending} className="h-10 rounded-xl bg-accent px-3 text-xs font-medium text-accent-foreground">{tx(pt, 'Guardar', 'Save')}</button><button type="button" onClick={() => { setEditing(null); setCustom('') }} className="h-10 rounded-xl border border-border px-3 text-xs">{tx(pt, 'Cancelar', 'Cancel')}</button></form>}
  </section>
}

function ProgressChart({ title, data, color = 'var(--accent)', unit = '' }: { title: string; data: { label: string; value: number }[]; color?: string; unit?: string }) {
  const pt = useLang() === 'pt'
  if (!data.length) return <section className="rounded-2xl border border-border/50 bg-card p-4 sm:p-5"><h2 className="text-sm font-semibold">{title}</h2><div className="grid min-h-28 place-items-center text-center"><p className="text-sm text-muted-foreground">{tx(pt, 'Ainda não há dados neste período.', 'No data in this period yet.')}</p></div></section>
  const values = data.map(point => point.value)
  const min = Math.min(...values); const max = Math.max(...values); const spread = Math.max(max - min, 1)
  const points = data.map((point, index) => `${data.length === 1 ? 50 : 8 + index * 84 / (data.length - 1)},${78 - (point.value - min) / spread * 62}`).join(' ')
  return <section className="rounded-2xl border border-border/50 bg-card p-4 sm:p-5"><div className="flex items-baseline justify-between gap-2"><h2 className="text-sm font-semibold">{title}</h2><span className="text-xs tabular-nums text-muted-foreground">{min === max ? max.toLocaleString(pt ? 'pt-PT' : 'en-GB') : `${min.toLocaleString(pt ? 'pt-PT' : 'en-GB')} – ${max.toLocaleString(pt ? 'pt-PT' : 'en-GB')}`} {unit}</span></div><svg viewBox="0 0 100 90" role="img" aria-label={title} className="mt-4 h-40 w-full overflow-visible"><line x1="5" x2="95" y1="80" y2="80" stroke="var(--border)" strokeWidth="1" /><polyline points={points} fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />{data.map((point, index) => { const x = data.length === 1 ? 50 : 8 + index * 84 / (data.length - 1); const y = 78 - (point.value - min) / spread * 62; return <circle key={point.label} cx={x} cy={y} r="2" fill={color}><title>{`${point.label}: ${point.value}${unit}`}</title></circle> })}</svg><div className="flex justify-between gap-2 text-[10px] text-muted-foreground"><span>{data[0].label}</span><span>{data.at(-1)?.label}</span></div></section>
}

function ProgressPage() {
  const pt = useLang() === 'pt'
  const [period, setPeriod] = useState<'7' | '30' | '90' | '365' | 'all'>('30')
  const progress = useQuery({ queryKey: ['fitness', 'progress', period], queryFn: () => api.fitness.progress(period) })
  const profile = useQuery({ queryKey: ['fitness', 'profile'], queryFn: api.fitness.profile })
  const goalHistory = useQuery({ queryKey: ['fitness', 'goal-history'], queryFn: api.fitness.goalHistory })
  const data = progress.data
  const dateLabel = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(pt ? 'pt-PT' : 'en-GB', { day: 'numeric', month: 'short' })
  const points = (rows: { date: string; calories?: number; protein_g?: number; carbs_g?: number; fat_g?: number; count?: number; volume_kg_reps?: number }[], key: 'calories' | 'protein_g' | 'carbs_g' | 'fat_g' | 'count' | 'volume_kg_reps') => rows.map(row => ({ label: dateLabel(row.date), value: Number(row[key] ?? 0) }))
  const weightData = [...(data?.weights ?? [])].reverse().map(entry => ({ label: dateLabel(entry.recorded_on), value: Number(entry.weight_kg) }))
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold tracking-tight">{tx(pt, 'O teu progresso', 'Your progress')}</h2><p className="mt-1 text-sm text-muted-foreground">{tx(pt, 'Evolução com base nos teus registos.', 'Trends based on your records.')}</p></div><div className="flex rounded-xl border border-border/60 bg-card p-1" role="group" aria-label={tx(pt, 'Período do progresso', 'Progress period')}>{(['7','30','90','365','all'] as const).map(value => <button key={value} aria-pressed={period === value} onClick={() => setPeriod(value)} className={`min-h-9 rounded-lg px-2.5 text-xs ${period === value ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>{value === 'all' ? tx(pt, 'Tudo', 'All') : `${value}d`}</button>)}</div></div>
    {profile.data?.target_weight_kg != null && <p className="rounded-xl bg-muted/40 px-4 py-3 text-sm">{tx(pt, 'Peso desejado', 'Target weight')}: <strong className="tabular-nums">{profile.data.target_weight_kg.toLocaleString(pt ? 'pt-PT' : 'en-GB')} kg</strong>{profile.data.target_date && ` · ${tx(pt, 'até', 'by')} ${new Date(`${profile.data.target_date}T12:00:00`).toLocaleDateString(pt ? 'pt-PT' : 'en-GB')}`}</p>}
    {progress.isLoading ? <div className="grid gap-4 md:grid-cols-2"><div className="h-56 animate-pulse rounded-2xl bg-muted/60" /><div className="h-56 animate-pulse rounded-2xl bg-muted/60" /></div> : progress.isError ? <p role="alert" className="rounded-xl bg-destructive/10 p-4 text-sm text-destructive">{tx(pt, 'Não foi possível carregar o progresso.', 'Could not load progress.')}</p> : <div className="grid gap-4 md:grid-cols-2"><ProgressChart title={tx(pt, 'Peso', 'Weight')} data={weightData} unit="kg" /><ProgressChart title={tx(pt, 'Calorias registadas', 'Calories logged')} data={points(data?.nutrition ?? [], 'calories')} unit="kcal" /><ProgressChart title={tx(pt, 'Proteína', 'Protein')} data={points(data?.nutrition ?? [], 'protein_g')} unit="g" /><ProgressChart title={tx(pt, 'Hidratos de carbono', 'Carbohydrates')} data={points(data?.nutrition ?? [], 'carbs_g')} unit="g" /><ProgressChart title={tx(pt, 'Gordura', 'Fat')} data={points(data?.nutrition ?? [], 'fat_g')} unit="g" /><ProgressChart title={tx(pt, 'Treinos concluídos', 'Completed workouts')} data={points(data?.workouts ?? [], 'count')} /><ProgressChart title={tx(pt, 'Volume de treino', 'Workout volume')} data={points(data?.workouts ?? [], 'volume_kg_reps')} unit="kg × reps" /></div>}
    {goalHistory.isError && <p role="status" className="text-xs text-muted-foreground">{tx(pt, 'O histórico de objetivos está indisponível.', 'Goal history is unavailable.')}</p>}
    {!!goalHistory.data?.length && <details className="rounded-xl border border-border/50 bg-card px-4 py-3"><summary className="cursor-pointer text-sm font-medium">{tx(pt, 'Histórico de objetivos', 'Goal history')}</summary><ul className="mt-2 divide-y divide-border/40">{goalHistory.data.slice(0, 5).map(goal => <li key={goal.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-xs"><span className="text-muted-foreground">{new Date(goal.created_at).toLocaleDateString(pt ? 'pt-PT' : 'en-GB', { dateStyle: 'medium' })}</span><strong className="tabular-nums">{goal.calories} kcal · P {goal.protein_g} · C {goal.carbs_g} · G {goal.fat_g} g</strong><span className="text-muted-foreground">{goal.source === 'calculated' ? tx(pt, 'Calculado', 'Calculated') : tx(pt, 'Manual', 'Manual')}</span></li>)}</ul></details>}
  </div>
}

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
  const pt = useLang() === 'pt'
  const current = new Date(`${day}T12:00:00`)
  const consumed = data?.totals.calories ?? 0
  const goals = data?.goals
  const ring = goals?.calories ? Math.min(100, consumed / goals.calories * 100) : 0
  return <section aria-label={tx(pt, 'Resumo nutricional diário', 'Daily nutrition summary')} className="rounded-2xl border border-border/50 bg-card px-5 py-5 sm:px-6 lg:py-6">
    <div className="mb-6 flex items-center justify-between gap-3">
      <div><h2 className="text-sm font-medium">{tx(pt, 'Alimentação de hoje', 'Daily nutrition')}</h2><p className="mt-1 text-xs text-muted-foreground">{current.toLocaleDateString(pt ? 'pt-PT' : 'en-GB', { weekday: 'long', month: 'long', day: 'numeric' })}</p></div>
      <div className="flex items-center gap-1">
        {day !== dateKey(new Date()) && <button onClick={() => onDayChange(dateKey(new Date()))} className="rounded-lg px-2.5 py-2 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">{tx(pt, 'Hoje', 'Today')}</button>}
        <details className="relative mr-1">
          <summary className="cursor-pointer list-none rounded-lg px-2.5 py-2 text-xs font-medium text-accent transition-colors hover:bg-muted">{tx(pt, 'Editar objetivos', 'Edit goals')}</summary>
          <form className="absolute right-0 top-10 z-20 w-64 space-y-3 rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-apple-lg" onSubmit={event => {
            event.preventDefault()
            const form = new FormData(event.currentTarget)
            onSaveGoals({ calories: Number(form.get('calories')), protein_g: Number(form.get('protein_g')), carbs_g: Number(form.get('carbs_g')), fat_g: Number(form.get('fat_g')) })
          }}>
            <p className="text-sm font-medium">{tx(pt, 'Objetivos diários', 'Daily targets')}</p>
            {([
              ['calories', tx(pt, 'Calorias · kcal', 'Calories · kcal'), goals?.calories ?? '', 500],
              ['protein_g', tx(pt, 'Proteína · g', 'Protein · g'), goals?.protein_g ?? '', 0],
              ['carbs_g', tx(pt, 'Hidratos de carbono · g', 'Carbohydrates · g'), goals?.carbs_g ?? '', 0],
              ['fat_g', tx(pt, 'Gordura · g', 'Fat · g'), goals?.fat_g ?? '', 0],
            ] as const).map(([name, label, value, min]) => <label key={name} className="block text-xs text-muted-foreground">{label}<input required name={name} type="number" min={min} className="mt-1 h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground" defaultValue={value} /></label>)}
            <button className="h-9 w-full rounded-lg bg-accent text-sm font-medium text-accent-foreground">{tx(pt, 'Guardar objetivos', 'Save targets')}</button>
          </form>
        </details>
        <button aria-label="Previous day" onClick={() => onDayChange(dateKey(new Date(current.getTime() - 86400000)))} className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"><ChevronLeft className="size-4" /></button>
        <button aria-label="Next day" onClick={() => onDayChange(dateKey(new Date(current.getTime() + 86400000)))} className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"><ChevronRight className="size-4" /></button>
      </div>
    </div>
    {loading ? <div className="grid gap-8 md:grid-cols-[1fr_1.2fr]"><div className="h-28 animate-pulse rounded-xl bg-muted/60" /><div className="h-24 animate-pulse rounded-xl bg-muted/60" /></div> : <div className="grid gap-7 md:grid-cols-[1fr_1.2fr] md:items-center">
      <div className="flex items-center gap-5">
        {goals?.calories ? <><div role="img" aria-label={`${Math.round(consumed)} of ${goals.calories} calories consumed`} className="relative grid size-32 shrink-0 place-items-center rounded-full transition-[background] duration-500 motion-reduce:transition-none" style={{ background: `conic-gradient(var(--accent) ${ring}%, var(--muted) 0)` }}>
          <div className="grid size-[6.4rem] place-items-center rounded-full bg-card text-center"><div><div className="text-2xl font-semibold tracking-tight tabular-nums text-card-foreground">{Math.round(consumed)}</div><div className="text-[11px] text-muted-foreground">{tx(pt, 'kcal consumidas', 'kcal eaten')}</div></div></div>
        </div>
        <div className="min-w-0"><div className="text-3xl font-semibold tracking-tight tabular-nums text-foreground">{Math.max(0, goals.calories - Math.round(consumed))}</div><div className="text-sm text-muted-foreground">{tx(pt, 'calorias restantes', 'calories remaining')}</div><div className="mt-2 text-xs tabular-nums text-muted-foreground">{tx(pt, 'de', 'of')} {goals.calories.toLocaleString(pt ? 'pt-PT' : 'en-GB')} kcal</div></div></> : <div className="min-w-0 flex-1"><div className="text-lg font-semibold tracking-tight text-foreground">{tx(pt, 'Ainda sem objetivos diários', 'No daily targets yet')}</div><p className="mt-1 text-sm text-muted-foreground">{tx(pt, 'Podes registar alimentação e definir objetivos quando quiseres.', 'You can still log food and set targets when you’re ready.')}</p></div>}
      </div>
      <div className="grid gap-4 sm:grid-cols-3"><MacroTrack label={tx(pt, 'Proteína', 'Protein')} consumed={data?.totals.protein_g ?? 0} target={goals?.protein_g ?? null} tone="bg-sky-500" /><MacroTrack label={tx(pt, 'Hidratos', 'Carbs')} consumed={data?.totals.carbs_g ?? 0} target={goals?.carbs_g ?? null} tone="bg-amber-500" /><MacroTrack label={tx(pt, 'Gordura', 'Fat')} consumed={data?.totals.fat_g ?? 0} target={goals?.fat_g ?? null} tone="bg-rose-400" /></div>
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

function FoodLogger({ recent, favorites, favoriteIds, day, onFavoriteChange, onAddMeal, openTrigger = 0 }: {
  recent: FoodResult[]; favorites: FoodResult[]; favoriteIds: Set<string>; day: string; onFavoriteChange: (food: FoodResult, favorite: boolean) => void; onAddMeal: (food: FoodResult, type: MealType, grams: number, foodId?: string, day?: string) => void; openTrigger?: number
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
  useEffect(() => { if (openTrigger > 0) setOpen(true) }, [openTrigger])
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

function TodayPage({ day, setDay, diary, onOpenFood, onOpenWorkouts, onEditGoals }: { day: string; setDay: (day: string) => void; diary: { data?: FitnessDay; isLoading: boolean; isError: boolean }; onOpenFood: () => void; onOpenWorkouts: () => void; onEditGoals: () => void }) {
  const pt = useLang() === 'pt'
  const events = useQuery({ queryKey: ['calendar', 'events'], queryFn: api.calendar.list, staleTime: 60_000 })
  const todayEvents = (events.data ?? []).filter(event => event.training_session_id && event.start_time.startsWith(day))
  const currentDate = new Date(`${day}T12:00:00`)
  return <div className="space-y-4">
    <div className="flex items-center justify-between gap-3"><div><h2 className="text-lg font-semibold tracking-tight">{currentDate.toLocaleDateString(pt ? 'pt-PT' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</h2><p className="mt-1 text-sm text-muted-foreground">{tx(pt, 'Resumo do teu dia', 'Your daily overview')}</p></div><div className="flex gap-1"><button aria-label={tx(pt, 'Dia anterior', 'Previous day')} onClick={() => setDay(dateKey(new Date(currentDate.getTime() - 86400000)))} className="grid size-10 place-items-center rounded-xl hover:bg-muted"><ChevronLeft className="size-4" /></button><button aria-label={tx(pt, 'Próximo dia', 'Next day')} onClick={() => setDay(dateKey(new Date(currentDate.getTime() + 86400000)))} className="grid size-10 place-items-center rounded-xl hover:bg-muted"><ChevronRight className="size-4" /></button></div></div>
    <div className="grid gap-3 sm:grid-cols-3"><button onClick={onOpenFood} className="flex min-h-14 items-center gap-3 rounded-xl bg-accent px-4 text-left text-sm font-medium text-accent-foreground hover:opacity-90"><Plus className="size-4" />{tx(pt, 'Registar alimentação', 'Log food')}</button><button onClick={onOpenWorkouts} className="flex min-h-14 items-center gap-3 rounded-xl border border-border bg-card px-4 text-left text-sm font-medium hover:bg-muted"><Dumbbell className="size-4" />{tx(pt, 'Começar treino', 'Start workout')}</button><button onClick={onEditGoals} className="flex min-h-14 items-center gap-3 rounded-xl border border-border bg-card px-4 text-left text-sm font-medium hover:bg-muted"><Pencil className="size-4" />{tx(pt, 'Editar objetivos', 'Edit goals')}</button></div>
    <DailySummary day={day} data={diary.data} loading={diary.isLoading} onDayChange={setDay} onSaveGoals={() => onEditGoals()} />
    {diary.isError && <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{tx(pt, 'Não foi possível carregar a alimentação de hoje.', 'Could not load today’s nutrition.')}</p>}
    <div className="grid items-start gap-4 lg:grid-cols-2"><WeightCard /><WaterCard day={day} /></div>
    <section className="rounded-2xl border border-border/50 bg-card p-4 sm:p-5"><div className="flex items-center justify-between gap-3"><div><h2 className="text-sm font-semibold">{tx(pt, 'Treino de hoje', 'Today’s workout')}</h2>{events.isLoading ? <p className="mt-1 text-xs text-muted-foreground">{tx(pt, 'A carregar…', 'Loading…')}</p> : events.isError ? <p role="status" className="mt-1 text-xs text-muted-foreground">{tx(pt, 'A agenda está indisponível.', 'Calendar is unavailable.')}</p> : todayEvents.length ? <ul className="mt-2 space-y-1">{todayEvents.map(event => <li key={event.id} className="text-sm">{event.title} <span className="text-xs text-muted-foreground">{new Date(event.start_time).toLocaleTimeString(pt ? 'pt-PT' : 'en-GB', { hour: '2-digit', minute: '2-digit' })}</span></li>)}</ul> : <p className="mt-1 text-sm text-muted-foreground">{tx(pt, 'Não tens treinos planeados para hoje.', 'No workout is planned today.')}</p>}</div><button onClick={onOpenWorkouts} className="min-h-10 rounded-xl border border-border px-3 text-xs font-medium hover:bg-muted">{tx(pt, 'Ver treinos', 'View workouts')}</button></div></section>
    {diary.data?.meals.length === 0 && <p className="text-sm text-muted-foreground">{tx(pt, 'Ainda não registaste refeições hoje. Começa por adicionar uma.', 'No meals logged today yet. Add your first meal.')}</p>}
  </div>
}

export function Fitness() {
  const [day, setDay] = useState(() => dateKey(new Date()))
  const [tab, setTab] = useState<'today' | 'nutrition' | 'workouts' | 'progress'>('today')
  const [nutritionSection, setNutritionSection] = useState<'diary' | 'planner' | 'shopping'>('diary')
  const [foodTrigger, setFoodTrigger] = useState(0)
  const [wizardOpen, setWizardOpen] = useState(false)
  const [wizardStart, setWizardStart] = useState(0)
  const pt = useLang() === 'pt'
  const [params] = useSearchParams()
  useEffect(() => { if (params.get('tab') === 'workouts') setTab('workouts'); else if (params.get('tab') === 'progress') setTab('progress'); else if (params.get('tab') === 'nutrition') setTab('nutrition') }, [params])
  const queryClient = useQueryClient()
  const diary = useQuery({ queryKey: ['fitness', 'day', day], queryFn: () => api.fitness.day(day) })
  const profile = useQuery({ queryKey: ['fitness', 'profile'], queryFn: api.fitness.profile })
  const recent = useQuery({ queryKey: ['fitness', 'recent'], queryFn: api.fitness.recentFoods, enabled: tab === 'nutrition' })
  const favorites = useQuery({ queryKey: ['fitness', 'favorites'], queryFn: api.fitness.favorites, enabled: tab === 'nutrition' })
  const refreshNutrition = () => { void queryClient.invalidateQueries({ queryKey: ['fitness', 'day'] }); void queryClient.invalidateQueries({ queryKey: ['fitness', 'recent'] }); void queryClient.invalidateQueries({ queryKey: ['fitness', 'progress'] }) }
  const addMeal = useMutation({ mutationFn: ({ food, type, grams, foodId }: { food: FoodResult; type: MealType; grams: number; foodId?: string }) => {
    if (!Number.isFinite(grams) || grams <= 0) throw new Error('Enter a valid amount')
    return api.fitness.addMeal({ food_name: food.name, quantity_g: grams, meal_type: type, source: food.source ?? 'open_food_facts', source_id: food.source === 'manual' ? null : food.source_id ?? food.id,
      food_id: foodId, eaten_at: `${day}T12:00:00`, nutrients_per_100g: { calories: food.calories, protein_g: food.protein_g, carbs_g: food.carbs_g, fat_g: food.fat_g } })
  }, onSuccess: () => { refreshNutrition(); toast.success('Food added to your diary') }, onError: () => toast.error('Could not add food') })
  const removeMeal = useMutation({ mutationFn: api.fitness.deleteMeal, onSuccess: refreshNutrition, onError: () => toast.error('Could not remove food') })
  const repeatMeal = useMutation({ mutationFn: ({ id, day }: { id: string; day: string }) => api.fitness.repeatMeal(id, `${day}T12:00:00`), onSuccess: () => { refreshNutrition(); toast.success('Meal repeated') }, onError: () => toast.error('Could not repeat meal') })
  const editMeal = useMutation({ mutationFn: ({ id, values }: { id: string; values: { meal_type: MealType; food_name: string; quantity_g: number } }) => api.fitness.updateMeal(id, values), onSuccess: refreshNutrition, onError: () => toast.error('Could not update meal') })
  const goals = useMutation({ mutationFn: api.fitness.saveGoals, onSuccess: refreshNutrition, onError: () => toast.error('Could not update targets') })
  const recentFoods = recent.data ?? emptyFoods
  const favoriteFoods = favorites.data ?? emptyFoods
  const favoriteIds = useMemo(() => new Set(favoriteFoods.flatMap(food => [food.id, food.source_id ?? ''])), [favoriteFoods])
  const favorite = useMutation({ mutationFn: ({ food, value }: { food: FoodResult; value: boolean }) => {
    const saved = favoriteFoods.find(item => item.id === food.id || (item.source_id && item.source_id === (food.source_id ?? food.id)))
    if (saved) return api.fitness.updateFavorite(saved.id, value)
    if (value) return api.fitness.saveFavorite(food, food.source ?? 'open_food_facts')
    return Promise.resolve(undefined)
  },
  onSuccess: () => queryClient.invalidateQueries({ queryKey: ['fitness', 'favorites'] }), onError: () => toast.error('Could not update favorites') })
  const showGoalSetup = () => { setWizardStart(1); setWizardOpen(true) }
  const finishWizard = async () => { setWizardOpen(false); await profile.refetch(); refreshNutrition() }
  return <main className="mx-auto w-full max-w-6xl px-4 pb-12 pt-6 sm:px-7 lg:px-10">
    <header className="mb-6 flex flex-wrap items-center justify-between gap-4"><h1 className="text-3xl font-semibold tracking-tight sm:text-[2rem]">Fitness</h1>
      <div className="flex max-w-full overflow-x-auto rounded-xl border border-border/60 bg-card p-1" role="tablist" aria-label={tx(pt, 'Secções de Fitness', 'Fitness sections')}>
        {([['today', 'Hoje', 'Today', Activity], ['nutrition', 'Alimentação', 'Nutrition', Apple], ['workouts', 'Treinos', 'Workouts', Dumbbell], ['progress', 'Progresso', 'Progress', LineChart]] as const).map(([value, p, e, Icon]) => <button key={value} onClick={() => setTab(value)} className={`flex h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm transition-colors ${tab === value ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'}`} role="tab" aria-selected={tab === value}><Icon className="size-4" />{tx(pt, p, e)}</button>)}
      </div>
    </header>
    {profile.isError && <p role="alert" className="mb-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{tx(pt, 'Não foi possível carregar o perfil Fitness.', 'Could not load the Fitness profile.')}</p>}
    {tab === 'today' && <TodayPage day={day} setDay={setDay} diary={diary} onOpenFood={() => { setTab('nutrition'); setNutritionSection('diary'); setFoodTrigger(value => value + 1) }} onOpenWorkouts={() => setTab('workouts')} onEditGoals={showGoalSetup} />}
    {tab === 'progress' && <ProgressPage />}
    {tab === 'nutrition' && <div className="space-y-4">
      <div className="inline-flex max-w-full overflow-x-auto rounded-xl border border-border/60 bg-card p-1" role="tablist" aria-label="Nutrition sections">{([['diary', 'Diary'], ['planner', 'Meal planner'], ['shopping', 'Shopping list']] as const).map(([value, label]) => <button key={value} role="tab" aria-selected={nutritionSection === value} onClick={() => setNutritionSection(value)} className={`min-h-10 shrink-0 rounded-lg px-3 text-sm transition-colors ${nutritionSection === value ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>{label}</button>)}</div>
      {nutritionSection === 'diary' && <><DailySummary day={day} data={diary.data} loading={diary.isLoading} onDayChange={setDay} onSaveGoals={value => goals.mutate(value)} />{diary.isError && <p role="status" className="rounded-xl bg-destructive/5 px-3 py-2 text-xs text-muted-foreground">{tx(pt, 'Não foi possível carregar o resumo nutricional.', 'Nutrition summary could not be loaded. Try again.')}</p>}<div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.8fr)]"><MealDiary meals={diary.data?.meals ?? []} onDelete={id => removeMeal.mutate(id)} onRepeat={id => repeatMeal.mutate({ id, day })} onEdit={(id, values) => editMeal.mutate({ id, values })} /><div className="xl:sticky xl:top-20"><FoodLogger recent={recentFoods} favorites={favoriteFoods} favoriteIds={favoriteIds} day={day} onFavoriteChange={(food, value) => favorite.mutate({ food, value })} onAddMeal={(food, type, grams, foodId) => addMeal.mutate({ food, type, grams, foodId })} openTrigger={foodTrigger} /></div></div></>}
      {nutritionSection === 'planner' && <MealPlans view="planner" onChanged={refreshNutrition} />}
      {nutritionSection === 'shopping' && <MealPlans view="shopping" onChanged={refreshNutrition} />}
    </div>}
    {tab === 'workouts' && <Workouts />}
    {profile.data && (!profile.data.onboarding_completed && !profile.data.onboarding_skipped || wizardOpen) && <FitnessOnboarding profile={profile.data} initialStep={wizardStart || profile.data.onboarding_step} onDone={() => void finishWizard()} />}
  </main>
}
