import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Calendar, CheckSquare, Droplets, EyeOff, FileText, Scale, StickyNote, Utensils, X } from 'lucide-react'
import { api, type CalendarEvent, type Task, type Note, type Document } from '@/lib/api'
import { Link } from 'react-router-dom'
import { useT, useLang } from '@/hooks/useUser'
import { localeOf, weekdayShorts } from '@/i18n'

const localDay = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }
const localDayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

function WeightSparkline({ weights, label }: { weights: { id: string; weight_kg: number }[]; label: string }) {
  const entries = weights.slice(0, 7).reverse()
  const min = Math.min(...entries.map(item => item.weight_kg))
  const max = Math.max(...entries.map(item => item.weight_kg))
  const point = (entry: typeof entries[number], index: number) => `${entries.length === 1 ? 50 : 4 + index * 92 / (entries.length - 1)},${20 - (entry.weight_kg - min) / Math.max(1, max - min) * 16}`
  return <svg viewBox="0 0 100 24" className="mt-2 h-7 w-full" aria-label={label}>{entries.length > 1 && <polyline points={entries.map(point).join(' ')} fill="none" stroke="var(--accent)" strokeWidth="1.5" />}{entries.map((entry, index) => <circle key={entry.id} cx={point(entry, index).split(',')[0]} cy={point(entry, index).split(',')[1]} r="1.7" fill="var(--accent)" />)}</svg>
}

export function Dashboard() {
  const t = useT()
  const lang = useLang()
  const locale = localeOf(lang)
  const weekDays = weekdayShorts(lang)

  const [events, setEvents] = useState<CalendarEvent[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [documents, setDocuments] = useState<Document[]>([])
  const [dismissedInsights, setDismissedInsights] = useState<string[]>(() => {
    try { const saved = JSON.parse(localStorage.getItem('lumio-dashboard-dismissed-insights') || '[]'); return Array.isArray(saved) ? saved : [] } catch { return [] }
  })
  const [fitnessHidden, setFitnessHidden] = useState(() => localStorage.getItem('lumio-dashboard-fitness-hidden') === 'true')
  const [fitnessWidgetsHidden, setFitnessWidgetsHidden] = useState<string[]>(() => { try { const saved = JSON.parse(localStorage.getItem('lumio-dashboard-fitness-widgets-hidden') || '[]'); return Array.isArray(saved) ? saved : [] } catch { return [] } })
  const [fitnessCustomize, setFitnessCustomize] = useState(false)
  const queryClient = useQueryClient()
  const fitnessDay = localDay()
  const fitness = useQuery({ queryKey: ['fitness', 'day', fitnessDay], queryFn: () => api.fitness.day(fitnessDay), enabled: !fitnessHidden, staleTime: 60_000 })
  const fitnessWeight = useQuery({ queryKey: ['fitness', 'weights'], queryFn: () => api.fitness.weightEntries(), enabled: !fitnessHidden, staleTime: 60_000 })
  const fitnessProfile = useQuery({ queryKey: ['fitness', 'profile'], queryFn: api.fitness.profile, enabled: !fitnessHidden, staleTime: 60_000 })
  const water = useQuery({ queryKey: ['fitness', 'water', fitnessDay], queryFn: () => api.fitness.waterDay(fitnessDay), enabled: !fitnessHidden, staleTime: 60_000 })
  const activeWorkout = useQuery({ queryKey: ['fitness', 'active-workout'], queryFn: api.fitness.activeWorkout, enabled: !fitnessHidden, staleTime: 30_000 })
  const quickWater = useMutation({ mutationFn: () => api.fitness.addWater(250), onMutate: async () => { const key = ['fitness', 'water', fitnessDay] as const; await queryClient.cancelQueries({ queryKey: key }); const previous = queryClient.getQueryData<Awaited<ReturnType<typeof api.fitness.waterDay>>>(key); if (previous) queryClient.setQueryData(key, { ...previous, total_ml: previous.total_ml + 250, entries: [...previous.entries, { id: 'optimistic-water', logged_at: new Date().toISOString(), amount_ml: 250 }] }); return { key, previous } }, onError: (_error, _variables, context) => { if (context?.previous) queryClient.setQueryData(context.key, context.previous) }, onSettled: () => queryClient.invalidateQueries({ queryKey: ['fitness', 'water', fitnessDay] }) })

  const hideFitness = () => {
    localStorage.setItem('lumio-dashboard-fitness-hidden', 'true')
    setFitnessHidden(true)
  }
  const showFitness = () => {
    localStorage.removeItem('lumio-dashboard-fitness-hidden')
    setFitnessHidden(false)
  }
  const toggleFitnessWidget = (id: string) => {
    const next = fitnessWidgetsHidden.includes(id) ? fitnessWidgetsHidden.filter(item => item !== id) : [...fitnessWidgetsHidden, id]
    localStorage.setItem('lumio-dashboard-fitness-widgets-hidden', JSON.stringify(next)); setFitnessWidgetsHidden(next)
  }

  useEffect(() => {
    api.calendar.list().then(setEvents).catch(() => {})
    api.tasks.list().then(setTasks).catch(() => {})
    api.notes.list().then(setNotes).catch(() => {})
    api.documents.list().then(setDocuments).catch(() => {})
  }, [])

  const today = new Date()
  const currentMonth = today.getMonth()
  const currentYear = today.getFullYear()

  const firstDay = new Date(currentYear, currentMonth, 1)
  const lastDay = new Date(currentYear, currentMonth + 1, 0)
  const daysInMonth = lastDay.getDate()
  const startWeekDay = (firstDay.getDay() + 6) % 7

  const days = []
  for (let i = 0; i < startWeekDay; i++) {
    days.push(null)
  }
  for (let i = 1; i <= daysInMonth; i++) {
    days.push(i)
  }

  const hasEvent = (day: number) => {
    if (!day) return false
    return events.some((e) => {
      const d = new Date(e.start_time)
      return d.getDate() === day && d.getMonth() === currentMonth && d.getFullYear() === currentYear
    })
  }

  const pendingTasks = tasks.filter((t) => !t.done).slice(0, 5)
  const recentNotes = notes.slice(0, 4)
  const recentDocs = documents.slice(0, 4)

  const formatTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
    } catch {
      return ''
    }
  }

  const todayEvents = events
    .filter((e) => {
      const d = new Date(e.start_time)
      return d.toDateString() === today.toDateString()
    })
    .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())
  const overdueTaskCount = tasks.filter(task => !task.done && task.due_date && task.due_date < fitnessDay).length
  const soon = new Date(); soon.setDate(soon.getDate() + 2)
  const upcomingDeadline = tasks.filter(task => !task.done && task.due_date && task.due_date >= fitnessDay && task.due_date <= localDayKey(soon)).sort((a, b) => a.due_date!.localeCompare(b.due_date!))[0]
  const nextWorkout = events.filter(event => (event.training_session_id || event.workout_session_id) && new Date(event.start_time).getTime() >= Date.now()).sort((a, b) => a.start_time.localeCompare(b.start_time))[0]
  const futureEvents = events.filter(event => new Date(event.end_time).getTime() > Date.now()).sort((a, b) => a.start_time.localeCompare(b.start_time))
  const calendarConflict = futureEvents.find((event, index) => futureEvents.slice(index + 1).some(other => new Date(event.start_time) < new Date(other.end_time) && new Date(other.start_time) < new Date(event.end_time)))
  const insights = [
    calendarConflict && { id: `conflict-${calendarConflict.id}`, text: lang === 'pt' ? `Conflito no calendário · ${calendarConflict.title}` : `Calendar conflict · ${calendarConflict.title}`, href: '/calendar' },
    overdueTaskCount > 0 && { id: `overdue-${fitnessDay}`, text: lang === 'pt' ? `${overdueTaskCount} ${overdueTaskCount === 1 ? 'tarefa está' : 'tarefas estão'} atrasadas.` : `${overdueTaskCount} ${overdueTaskCount === 1 ? 'task is' : 'tasks are'} overdue.`, href: '/tasks' },
    upcomingDeadline && { id: `deadline-${upcomingDeadline.id}`, text: lang === 'pt' ? `Prazo próximo · ${upcomingDeadline.title}` : `Upcoming deadline · ${upcomingDeadline.title}`, href: '/tasks' },
    nextWorkout && { id: `workout-${nextWorkout.id}`, text: `${lang === 'pt' ? 'Próximo treino' : 'Next workout'} · ${nextWorkout.title} · ${formatTime(nextWorkout.start_time)}`, href: '/calendar' },
  ].filter((item): item is { id: string; text: string; href: string } => !!item && !dismissedInsights.includes(item.id)).slice(0, 3)
  const dismissInsight = (id: string) => {
    const updated = [...dismissedInsights, id]
    localStorage.setItem('lumio-dashboard-dismissed-insights', JSON.stringify(updated))
    setDismissedInsights(updated)
  }

  return (
    <div className="max-w-6xl mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 mt-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="lg:col-span-3 bg-card rounded-2xl border border-border/50 overflow-hidden"
        >
          <div className="flex items-center justify-between p-3 border-b border-border/50">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-orange-500" />
              <h2 className="font-medium text-sm">
                {today.toLocaleDateString(locale, { month: 'long', year: 'numeric' })}
              </h2>
            </div>
            <Link to="/calendar" className="text-xs text-muted-foreground hover:text-foreground transition-colors">
              {t.viewCalendar}
            </Link>
          </div>
          <div className="p-3">
            <div className="grid grid-cols-7 gap-0.5 mb-1">
              {weekDays.map((d) => (
                <div key={d} className="text-center text-[11px] text-muted-foreground py-0.5">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-0.5">
              {days.slice(0, 35).map((day, i) => (
                <div
                  key={i}
                  className={`relative h-7 flex items-center justify-center text-xs rounded-md ${
                    day === today.getDate() && currentMonth === today.getMonth() && currentYear === today.getFullYear()
                      ? 'bg-accent text-white'
                      : day
                      ? 'hover:bg-accent/5'
                      : ''
                  }`}
                >
                  {day && (
                    <>
                      {day}
                      {hasEvent(day) && day !== today.getDate() && (
                        <div className="absolute bottom-0.5 w-1 h-1 rounded-full bg-orange-500" />
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
            {todayEvents.length > 0 && (
              <div className="mt-2 pt-2 border-t border-border/50 space-y-1">
                <p className="text-[11px] text-muted-foreground mb-1">{t.todaysEvents}</p>
                {todayEvents.slice(0, 2).map((event) => (
                  <div key={event.id} className="flex items-center gap-2 text-[11px]">
                    <div className="w-0.5 h-3 rounded-full" style={{ backgroundColor: event.color || '#f97316' }} />
                    <span className="font-medium">{event.title}</span>
                    <span className="text-muted-foreground">{formatTime(event.start_time)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.2 }}
          className="lg:col-span-2 bg-card rounded-2xl border border-border/50 overflow-hidden"
        >
          <div className="flex items-center justify-between p-3 border-b border-border/50">
            <div className="flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-green-500" />
              <h2 className="font-medium text-sm">{t.pendingTasks}</h2>
            </div>
            <Link to="/tasks" className="text-xs text-muted-foreground hover:text-foreground transition-colors">
              {t.viewAll}
            </Link>
          </div>
          <div className="p-3 space-y-0.5">
            {pendingTasks.length === 0 ? (
              <div className="text-center py-6">
                <CheckSquare className="w-7 h-7 text-muted-foreground/50 mx-auto mb-1" />
                <p className="text-xs text-muted-foreground">{t.noPendingTasks}</p>
              </div>
            ) : (
              pendingTasks.map((task) => (
                <div key={task.id} className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-accent/5 transition-colors">
                  <div className="w-3 h-3 rounded-full border-2 border-border" />
                  <span className="text-xs flex-1 truncate">{task.title}</span>
                </div>
              ))
            )}
          </div>
        </motion.div>
      </div>

      {!fitnessHidden && <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-4 min-w-0 rounded-2xl border border-border/50 bg-card p-3 sm:p-4">
        <div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-sm font-semibold">{lang === 'pt' ? 'Fitness hoje' : 'Fitness today'}</h2><div className="flex items-center gap-1"><button type="button" onClick={() => setFitnessCustomize(value => !value)} className="min-h-9 rounded-lg px-2 text-xs text-muted-foreground hover:bg-muted">{fitnessCustomize ? (lang === 'pt' ? 'Fechar' : 'Done') : (lang === 'pt' ? 'Personalizar' : 'Customize')}</button><button aria-label={lang === 'pt' ? 'Ocultar Fitness' : 'Hide Fitness'} onClick={hideFitness} className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"><EyeOff className="size-4" /></button></div></div>
        {fitnessCustomize && <div className="mb-3 flex flex-wrap gap-2">{[['nutrition', lang === 'pt' ? 'Alimentação' : 'Nutrition'], ['water', lang === 'pt' ? 'Água' : 'Water'], ['weight', lang === 'pt' ? 'Peso' : 'Weight'], ['workout', lang === 'pt' ? 'Treino' : 'Workout']].map(([id, label]) => <button key={id} type="button" aria-pressed={!fitnessWidgetsHidden.includes(id)} onClick={() => toggleFitnessWidget(id)} className={`min-h-9 rounded-lg border px-3 text-xs ${fitnessWidgetsHidden.includes(id) ? 'border-border text-muted-foreground' : 'border-accent/40 bg-accent/10 text-foreground'}`}>{label}</button>)}</div>}
        {fitnessProfile.isLoading ? <div role="status" className="h-20 animate-pulse rounded-xl bg-muted/50" /> : !fitnessProfile.data?.onboarding_completed && !fitnessProfile.data?.onboarding_skipped ? <Link to="/fitness" className="block rounded-xl border border-border/50 p-4 text-sm hover:bg-muted"><span className="font-medium">{lang === 'pt' ? 'Começa com o Fitness' : 'Get started with Fitness'}</span><span className="mt-1 block text-xs text-muted-foreground">{lang === 'pt' ? 'Define as tuas preferências para personalizar o acompanhamento.' : 'Set your preferences to personalize your tracking.'}</span></Link> : <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {!fitnessWidgetsHidden.includes('nutrition') && <Link to="/fitness?tab=nutrition&action=log-food" className="min-w-0 rounded-xl border border-border/50 p-3 transition-colors hover:bg-muted"><div className="flex items-center gap-2"><Utensils className="size-4 text-accent" /><span className="text-xs font-medium">{lang === 'pt' ? 'Alimentação' : 'Nutrition'}</span></div>{fitness.isLoading ? <p className="mt-3 text-xs text-muted-foreground">{lang === 'pt' ? 'A carregar…' : 'Loading…'}</p> : fitness.data?.goals.calories != null ? <><div className="mt-3 flex items-center gap-3"><div className="grid size-12 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(var(--accent) ${Math.min(100, fitness.data.totals.calories / Math.max(1, fitness.data.goals.calories) * 100)}%,var(--muted) 0)` }}><div className="grid size-9 place-items-center rounded-full bg-card text-[10px] font-semibold tabular-nums">{Math.round(fitness.data.totals.calories / fitness.data.goals.calories * 100)}%</div></div><div className="min-w-0"><p className="text-lg font-semibold tabular-nums">{Math.round(fitness.data.totals.calories).toLocaleString(locale)} <span className="text-xs font-normal text-muted-foreground">/ {fitness.data.goals.calories.toLocaleString(locale)} kcal</span></p><p className="truncate text-xs text-muted-foreground">P {Math.round(fitness.data.totals.protein_g)}/{fitness.data.goals.protein_g ?? '—'} · C {Math.round(fitness.data.totals.carbs_g)}/{fitness.data.goals.carbs_g ?? '—'} · G {Math.round(fitness.data.totals.fat_g)}/{fitness.data.goals.fat_g ?? '—'} g</p><p className="mt-0.5 text-xs text-muted-foreground">{Math.max(0, fitness.data.goals.calories - fitness.data.totals.calories).toLocaleString(locale)} kcal {lang === 'pt' ? 'restantes' : 'remaining'}</p></div></div><span className="mt-2 inline-flex min-h-8 items-center rounded-lg bg-accent px-2.5 text-xs font-medium text-accent-foreground">{lang === 'pt' ? 'Registar alimento' : 'Log food'}</span></> : <p className="mt-3 text-xs text-muted-foreground">{lang === 'pt' ? 'Regista refeições ou define objetivos.' : 'Regista refeições or define goals.'}</p>}</Link>}
          {!fitnessWidgetsHidden.includes('water') && <div className="min-w-0 rounded-xl border border-border/50 p-3"><Link to="/fitness?tab=today" className="flex items-center gap-2 hover:text-accent"><Droplets className="size-4 text-sky-500" /><span className="text-xs font-medium">{lang === 'pt' ? 'Água' : 'Water'}</span></Link>{water.data && water.data.target_ml !== null ? <><p className="mt-3 text-lg font-semibold tabular-nums">{water.data.total_ml.toLocaleString(locale)} <span className="text-xs font-normal text-muted-foreground">/ {water.data.target_ml.toLocaleString(locale)} ml</span></p><div className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-sky-500 transition-[width] duration-300" style={{ width: `${Math.min(100, water.data.total_ml / water.data.target_ml * 100)}%` }} /></div></> : <p className="mt-3 text-sm font-medium tabular-nums">{(water.data?.total_ml ?? 0).toLocaleString(locale)} ml</p>}<button disabled={quickWater.isPending} onClick={() => quickWater.mutate()} className="mt-2 min-h-8 rounded-lg border border-border px-2.5 text-xs font-medium hover:bg-muted disabled:opacity-50">+250 ml</button>{quickWater.isError && <p role="alert" className="mt-1 text-xs text-destructive">{lang === 'pt' ? 'Não foi possível registar.' : 'Could not log water.'}</p>}</div>}
          {!fitnessWidgetsHidden.includes('weight') && <Link to="/fitness?tab=today&action=log-weight" className="min-w-0 rounded-xl border border-border/50 p-3 transition-colors hover:bg-muted"><div className="flex items-center gap-2"><Scale className="size-4 text-accent" /><span className="text-xs font-medium">{lang === 'pt' ? 'Peso e progresso' : 'Weight & progress'}</span></div>{fitnessWeight.data?.[0] ? <><p className="mt-3 text-lg font-semibold tabular-nums">{Number(fitnessWeight.data[0].weight_kg).toLocaleString(locale)} kg</p>{fitnessProfile.data?.target_weight_kg != null && <p className="text-xs text-muted-foreground">{lang === 'pt' ? 'Objetivo' : 'Target'} · {fitnessProfile.data.target_weight_kg.toLocaleString(locale)} kg</p>}<WeightSparkline weights={fitnessWeight.data.slice(0, 7)} label={lang === 'pt' ? 'Evolução do peso' : 'Weight history'} /></> : <p className="mt-3 text-xs text-muted-foreground">{lang === 'pt' ? 'Ainda sem registos.' : 'No measurements yet.'}</p>}<span className="mt-1 inline-flex min-h-8 items-center rounded-lg border border-border px-2.5 text-xs">{lang === 'pt' ? 'Registar peso' : 'Log weight'}</span></Link>}
          {!fitnessWidgetsHidden.includes('workout') && <Link to="/fitness?tab=workouts" className="min-w-0 rounded-xl border border-border/50 p-3 transition-colors hover:bg-muted"><div className="flex items-center gap-2"><CheckSquare className="size-4 text-accent" /><span className="text-xs font-medium">{activeWorkout.data ? (lang === 'pt' ? 'Treino em curso' : 'Active workout') : (lang === 'pt' ? 'Treino de hoje' : "Today's workout")}</span></div>{activeWorkout.data ? <><p className="mt-3 truncate text-sm font-semibold">{activeWorkout.data.title}</p><span className="mt-2 inline-flex min-h-8 items-center rounded-lg bg-accent px-2.5 text-xs font-medium text-accent-foreground">{lang === 'pt' ? 'Retomar treino' : 'Resume workout'}</span></> : nextWorkout ? <><p className="mt-3 truncate text-sm font-semibold">{nextWorkout.title}</p><p className="text-xs text-muted-foreground">{formatTime(nextWorkout.start_time)}</p><span className="mt-2 inline-flex min-h-8 items-center rounded-lg border border-border px-2.5 text-xs">{lang === 'pt' ? 'Ver treino' : 'View workout'}</span></> : <><p className="mt-3 text-xs text-muted-foreground">{lang === 'pt' ? 'Sem treino marcado.' : 'No workout scheduled.'}</p><span className="mt-2 inline-flex min-h-8 items-center rounded-lg border border-border px-2.5 text-xs">{lang === 'pt' ? 'Começar treino' : 'Start workout'}</span></>}</Link>}
        </div>}
      </motion.section>}
      {fitnessHidden && <button onClick={showFitness} className="mt-3 min-h-9 rounded-lg px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">{lang === 'pt' ? 'Mostrar resumo Fitness' : 'Show Fitness summary'}</button>}

      {insights.length > 0 && <section aria-label={lang === 'pt' ? 'Para ti' : 'For you'} className="mt-4 rounded-2xl border border-border/50 bg-card px-4 py-3">
        <h2 className="text-sm font-medium">{lang === 'pt' ? 'Para ti' : 'For you'}</h2>
        <ul className="mt-2 divide-y divide-border/50">
          {insights.map(insight => <li key={insight.id} className="flex min-h-11 items-center gap-3 py-2 text-sm">
            <Link className="min-w-0 flex-1 text-foreground hover:text-accent" to={insight.href}>{insight.text}</Link>
            <button type="button" className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" aria-label={lang === 'pt' ? 'Dispensar sugestão' : 'Dismiss insight'} onClick={() => dismissInsight(insight.id)}><X className="size-4" /></button>
          </li>)}
        </ul>
      </section>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.3 }}
          className="bg-card rounded-2xl border border-border/50 overflow-hidden"
        >
          <div className="flex items-center justify-between p-3 border-b border-border/50">
            <div className="flex items-center gap-2">
              <StickyNote className="w-4 h-4 text-accent" />
              <h2 className="font-medium text-sm">{t.recentNotes}</h2>
            </div>
            <Link to="/notes" className="text-xs text-muted-foreground hover:text-foreground transition-colors">
              {t.viewAll}
            </Link>
          </div>
          <div className="p-3 space-y-1">
            {recentNotes.length === 0 ? (
              <div className="text-center py-5">
                <StickyNote className="w-7 h-7 text-muted-foreground/50 mx-auto mb-1" />
                <p className="text-xs text-muted-foreground">{t.noNotes}</p>
              </div>
            ) : (
              recentNotes.map((note) => (
                <div key={note.id} className="p-1.5 rounded-xl hover:bg-accent/5 transition-colors">
                  <p className="text-xs line-clamp-1 text-muted-foreground">
                    {note.content.replace(/\n/g, ' ').slice(0, 80)}
                  </p>
                </div>
              ))
            )}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.4 }}
          className="bg-card rounded-2xl border border-border/50 overflow-hidden"
        >
          <div className="flex items-center justify-between p-3 border-b border-border/50">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-red-500" />
              <h2 className="font-medium text-sm">{t.recentDocuments}</h2>
            </div>
            <Link to="/documents" className="text-xs text-muted-foreground hover:text-foreground transition-colors">
              {t.viewAll}
            </Link>
          </div>
          <div className="p-3 space-y-0.5">
            {recentDocs.length === 0 ? (
              <div className="text-center py-5">
                <FileText className="w-7 h-7 text-muted-foreground/50 mx-auto mb-1" />
                <p className="text-xs text-muted-foreground">{t.noDocuments}</p>
              </div>
            ) : (
              recentDocs.map((doc) => (
                <div key={doc.id} className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-accent/5 transition-colors">
                  <FileText className="w-3.5 h-3.5 text-muted-foreground" />
                  <span className="text-xs flex-1 truncate">{doc.filename}</span>
                </div>
              ))
            )}
          </div>
        </motion.div>
      </div>
    </div>
  )
}
