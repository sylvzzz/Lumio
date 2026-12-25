import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { motion, useReducedMotion } from 'framer-motion'
import { BicepsFlexed, Calendar, CheckSquare, FileText, Mail, StickyNote, Utensils, X } from 'lucide-react'
import { api, type CalendarEvent, type Task, type Note, type Document, type FitnessDay } from '@/lib/api'
import { Link } from 'react-router-dom'
import { useT, useLang, useUser } from '@/hooks/useUser'
import { localeOf, weekdayShorts } from '@/i18n'
import { TypingDots } from '@/components/TypingDots'

const localDay = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }
const localDayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

function NutritionPlate({ day, goal }: { day: FitnessDay; goal: number | null }) {
  const lang = useLang()
  const macros = [
    { key: 'carbs', name: lang === 'pt' ? 'Hidratos' : 'Carbohydrates', grams: day.totals.carbs_g, kcalPerGram: 4, color: '#f59e0b' },
    { key: 'fat', name: lang === 'pt' ? 'Gordura' : 'Fat', grams: day.totals.fat_g, kcalPerGram: 9, color: '#a78bfa' },
    { key: 'protein', name: lang === 'pt' ? 'Proteína' : 'Protein', grams: day.totals.protein_g, kcalPerGram: 4, color: '#22c55e' },
  ]
  const total = macros.reduce((sum, macro) => sum + macro.grams * macro.kcalPerGram, 0)
  const alreadyFull = !!goal && day.totals.calories >= goal
  const scale = goal && !alreadyFull && total > goal ? goal / total : 1
  const denominator = alreadyFull || goal == null ? Math.max(total, 1) : goal
  let angle = -90
  const slices = macros.map(macro => {
    const start = angle
    angle += denominator ? macro.grams * macro.kcalPerGram * scale / denominator * 360 : 0
    const end = angle
    const point = (degrees: number) => [50 + 49 * Math.cos(degrees * Math.PI / 180), 50 + 49 * Math.sin(degrees * Math.PI / 180)]
    const first = point(start), last = point(end)
    const path = end - start >= 359.99 ? '' : `M 50 50 L ${first[0]} ${first[1]} A 49 49 0 ${end - start > 180 ? 1 : 0} 1 ${last[0]} ${last[1]} Z`
    return { ...macro, path, start, end }
  })
  return <svg viewBox="0 0 100 100" role="img" aria-label={lang === 'pt' ? 'Calorias por macronutriente em relação ao objetivo diário' : 'Calories by macronutrient compared with the daily goal'} className="size-24 shrink-0 overflow-visible">
    <circle cx="50" cy="50" r="48" fill="var(--muted)" stroke="var(--border)" strokeWidth="2" />
    {slices.map(slice => slice.end > slice.start && <g key={slice.key}><title>{`${slice.name}: ${Math.round(slice.grams)} g · ${Math.round(slice.grams * slice.kcalPerGram)} kcal`}</title>{slice.path ? <path d={slice.path} fill={slice.color} stroke="var(--card)" strokeWidth="1.5" /> : <circle cx="50" cy="50" r="47" fill={slice.color} />}</g>)}
    <circle cx="50" cy="50" r="2" fill="var(--card)" />
  </svg>
}

function WaterGlass({ amount, target }: { amount: number; target: number | null }) {
  const lang = useLang()
  const fill = target ? Math.min(100, amount / target * 100) : Math.min(100, amount / 2000 * 100)
  return <div role="img" aria-label={lang === 'pt' ? `${amount} ml de água${target ? ` de ${target} ml` : ''}` : `${amount} ml of water${target ? ` of ${target} ml` : ''}`} className="relative h-[5.25rem] w-14 shrink-0 overflow-hidden rounded-b-xl border-2 border-sky-500/60 bg-sky-500/5" style={{ clipPath: 'polygon(0 0, 100% 0, 88% 100%, 12% 100%)' }}>
    <div className="absolute inset-x-0 bottom-0 bg-sky-400/65 transition-[height] duration-500 ease-out motion-reduce:transition-none" style={{ height: `${fill}%` }}><div className="dashboard-water-wave absolute -top-2 left-0 h-4 w-[200%] rounded-[50%] bg-sky-400/75" /></div>
  </div>
}

export function Dashboard() {
  const reduceMotion = useReducedMotion()
  const t = useT()
  const lang = useLang()
  const { user } = useUser()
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
  const [gmailWidgetEnabled, setGmailWidgetEnabled] = useState(() => localStorage.getItem('lumio-dashboard-gmail') === 'true')
  const [gmailCountOnly, setGmailCountOnly] = useState(() => localStorage.getItem('lumio-dashboard-gmail-count-only') === 'true')
  const queryClient = useQueryClient()
  const fitnessDay = localDay()
  const fitness = useQuery({ queryKey: ['fitness', 'day', fitnessDay], queryFn: () => api.fitness.day(fitnessDay), enabled: !fitnessHidden, staleTime: 60_000 })
  const fitnessWeight = useQuery({ queryKey: ['fitness', 'weights'], queryFn: () => api.fitness.weightEntries(), enabled: !fitnessHidden, staleTime: 60_000 })
  const fitnessProfile = useQuery({ queryKey: ['fitness', 'profile'], queryFn: api.fitness.profile, enabled: !fitnessHidden, staleTime: 60_000 })
  const water = useQuery({ queryKey: ['fitness', 'water', fitnessDay], queryFn: () => api.fitness.waterDay(fitnessDay), enabled: !fitnessHidden, staleTime: 60_000 })
  const activeWorkout = useQuery({ queryKey: ['fitness', 'active-workout'], queryFn: api.fitness.activeWorkout, enabled: !fitnessHidden, staleTime: 30_000 })
  const workouts = useQuery({ queryKey: ['fitness', 'workouts'], queryFn: api.fitness.workouts, enabled: !fitnessHidden, staleTime: 60_000 })
  const gmailStatus = useQuery({ queryKey: ['gmail', 'status'], queryFn: api.gmail.status, staleTime: 300_000, refetchOnWindowFocus: false })
  const gmailRecent = useQuery({ queryKey: ['gmail', 'recent', gmailCountOnly], queryFn: () => api.gmail.recent(!gmailCountOnly), enabled: gmailWidgetEnabled && !!gmailStatus.data?.connected, staleTime: 300_000, refetchOnWindowFocus: false })
  const quickWater = useMutation({ mutationFn: () => api.fitness.addWater(250), onMutate: async () => { const key = ['fitness', 'water', fitnessDay] as const; await queryClient.cancelQueries({ queryKey: key }); const previous = queryClient.getQueryData<Awaited<ReturnType<typeof api.fitness.waterDay>>>(key); if (previous) queryClient.setQueryData(key, { ...previous, total_ml: previous.total_ml + 250, entries: [...previous.entries, { id: 'optimistic-water', logged_at: new Date().toISOString(), amount_ml: 250 }] }); return { key, previous } }, onError: (_error, _variables, context) => { if (context?.previous) queryClient.setQueryData(context.key, context.previous) }, onSettled: () => queryClient.invalidateQueries({ queryKey: ['fitness', 'water', fitnessDay] }) })

  useEffect(() => {
    if (gmailStatus.data?.connected && localStorage.getItem('lumio-dashboard-gmail') !== 'false') {
      localStorage.setItem('lumio-dashboard-gmail', 'true')
      setGmailWidgetEnabled(true)
    }
  }, [gmailStatus.data?.connected])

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
  const workoutCompletedToday = (workouts.data ?? []).some(workout => workout.ended_at && localDayKey(new Date(workout.started_at)) === fitnessDay)
  const overdueTaskCount = tasks.filter(task => !task.done && task.due_date && task.due_date < fitnessDay).length
  const soon = new Date(); soon.setDate(soon.getDate() + 2)
  const upcomingDeadline = tasks.filter(task => !task.done && task.due_date && task.due_date >= fitnessDay && task.due_date <= localDayKey(soon)).sort((a, b) => a.due_date!.localeCompare(b.due_date!))[0]
  const futureEvents = events.filter(event => new Date(event.end_time).getTime() > Date.now()).sort((a, b) => a.start_time.localeCompare(b.start_time))
  const weekAhead = new Date(today)
  weekAhead.setDate(weekAhead.getDate() + ((7 - weekAhead.getDay()) % 7))
  weekAhead.setHours(23, 59, 59, 999)
  const nextCalendarEvent = futureEvents.find(event => new Date(event.start_time).getTime() >= Date.now() && new Date(event.start_time) <= weekAhead)
  const nextEventDay = nextCalendarEvent && (new Date(nextCalendarEvent.start_time).toDateString() === today.toDateString() ? (lang === 'pt' ? 'Hoje' : 'Today') : new Date(nextCalendarEvent.start_time).toLocaleDateString(locale, { weekday: 'long' }))
  const namePrefix = user.name ? `${user.name}, ` : ''
  const nameSuffix = user.name ? `, ${user.name}` : ''
  const calendarConflict = futureEvents.find((event, index) => futureEvents.slice(index + 1).some(other => new Date(event.start_time) < new Date(other.end_time) && new Date(other.start_time) < new Date(event.end_time)))
  const taskSuggestion = overdueTaskCount > 0
    ? (lang === 'pt' ? `${overdueTaskCount} ${overdueTaskCount === 1 ? 'tarefa está' : 'tarefas estão'} atrasadas.` : `${overdueTaskCount} ${overdueTaskCount === 1 ? 'task is' : 'tasks are'} overdue.`)
    : upcomingDeadline
      ? (lang === 'pt' ? `Prazo próximo · ${upcomingDeadline.title}` : `Upcoming deadline · ${upcomingDeadline.title}`)
      : pendingTasks[0]
        ? (lang === 'pt' ? `Continua com a tarefa “${pendingTasks[0].title}”.` : `Pick up the task “${pendingTasks[0].title}”.`)
        : (lang === 'pt' ? 'Adiciona uma tarefa para organizar o teu dia.' : 'Add a task to organize your day.')
  const insights = [
    { id: `calendar-${fitnessDay}`, text: calendarConflict ? (lang === 'pt' ? `Conflito no calendário · ${calendarConflict.title}` : `Calendar conflict · ${calendarConflict.title}`) : nextCalendarEvent ? (lang === 'pt' ? `${nextEventDay} às ${formatTime(nextCalendarEvent.start_time)} tens ${nextCalendarEvent.title}${nameSuffix}.` : `${nextEventDay} at ${formatTime(nextCalendarEvent.start_time)} you have ${nextCalendarEvent.title}${nameSuffix}.`) : (lang === 'pt' ? 'Consulta o calendário para planear a tua semana.' : 'Check your calendar to plan the week.'), href: '/calendar' },
    { id: `water-${fitnessDay}`, text: water.data ? water.data.target_ml ? (lang === 'pt' ? `${namePrefix}bebeste ${water.data.total_ml.toLocaleString(locale)} ml de ${water.data.target_ml.toLocaleString(locale)} ml de água.` : `${namePrefix}you’ve had ${water.data.total_ml.toLocaleString(locale)} ml of your ${water.data.target_ml.toLocaleString(locale)} ml water goal.`) : (lang === 'pt' ? `Já registaste ${water.data.total_ml.toLocaleString(locale)} ml de água hoje.` : `You’ve logged ${water.data.total_ml.toLocaleString(locale)} ml of water today.`) : (lang === 'pt' ? 'Regista a água que beberes para acompanhares o dia.' : 'Log water as you drink to keep track today.'), href: '/fitness?tab=today' },
    { id: `tasks-${fitnessDay}`, text: taskSuggestion, href: '/tasks' },
  ].filter(item => !dismissedInsights.includes(item.id))
  const dismissInsight = (id: string) => {
    const updated = [...dismissedInsights, id]
    localStorage.setItem('lumio-dashboard-dismissed-insights', JSON.stringify(updated))
    setDismissedInsights(updated)
  }

  return (
    <div className="max-w-6xl mx-auto">
      <div className="grid grid-cols-1 gap-4 mt-6 lg:grid-cols-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className={`${gmailWidgetEnabled ? 'lg:col-span-4' : 'lg:col-span-5'} bg-card rounded-2xl border border-border/50 overflow-hidden`}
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
          className={`${gmailWidgetEnabled ? 'lg:col-span-2' : 'lg:col-span-3'} bg-card rounded-2xl border border-border/50 overflow-hidden`}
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
                <Link to="/tasks?action=create" className="mt-3 inline-flex min-h-9 items-center rounded-lg bg-accent px-3 text-xs font-medium text-accent-foreground">{lang === 'pt' ? 'Adicionar tarefa' : 'Add task'}</Link>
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

        {gmailWidgetEnabled && <section aria-label="Gmail" className="min-w-0 overflow-hidden rounded-2xl border border-border/50 bg-card lg:col-span-2">
          <div className="flex items-center justify-between gap-2 border-b border-border/50 p-3"><Link to="/inbox" className="flex min-w-0 items-center gap-2 text-sm font-medium hover:text-accent"><Mail className="size-4 shrink-0 text-red-500" /><span>Gmail</span></Link><button type="button" onClick={() => { localStorage.setItem('lumio-dashboard-gmail', 'false'); queryClient.removeQueries({ queryKey: ['gmail', 'recent'] }); setGmailWidgetEnabled(false) }} className="rounded-lg px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted">{lang === 'pt' ? 'Ocultar' : 'Hide'}</button></div>
          <div className="p-3">{gmailStatus.isLoading ? <p className="text-xs text-muted-foreground">{lang === 'pt' ? 'A verificar ligação…' : 'Checking connection…'}</p> : !gmailStatus.data?.connected ? <Link to="/settings#connected-apps" className="text-xs text-accent">{lang === 'pt' ? 'Ligar Gmail nas Definições' : 'Connect Gmail in Settings'}</Link> : gmailRecent.isLoading ? <div role="status" className="flex items-center gap-2 text-xs text-muted-foreground">{lang === 'pt' ? 'A carregar emails' : 'Loading emails'}<TypingDots reduceMotion={!!reduceMotion} /></div> : gmailRecent.isError ? <p role="status" className="text-xs text-destructive">{lang === 'pt' ? 'Não foi possível carregar.' : 'Could not load Gmail.'}</p> : <>
            <p className="mb-2 text-[11px] text-muted-foreground">{lang === 'pt' ? `${gmailRecent.data?.unread_lower_bound ?? 0}+ por ler` : `${gmailRecent.data?.unread_lower_bound ?? 0}+ unread`}</p>
            {!gmailCountOnly && <div className="space-y-1.5">{gmailRecent.data?.emails.slice(0, 2).map(email => <Link key={email.thread_id} to="/inbox" className="block min-w-0 rounded-lg px-2 py-1.5 transition-colors hover:bg-muted/60"><p className="truncate text-[11px] text-muted-foreground">{email.sender}</p><p className="truncate text-xs font-medium">{email.subject}</p></Link>)}</div>}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-1"><Link to="/inbox" className="text-xs font-medium text-accent">{lang === 'pt' ? 'Abrir caixa de entrada' : 'Open inbox'}</Link><div className="flex items-center"><button type="button" onClick={() => { const next = !gmailCountOnly; setGmailCountOnly(next); localStorage.setItem('lumio-dashboard-gmail-count-only', String(next)) }} className="rounded-lg px-2 py-1 text-[10px] text-muted-foreground hover:bg-muted">{gmailCountOnly ? (lang === 'pt' ? 'Mostrar emails' : 'Show email') : (lang === 'pt' ? 'Só contagem' : 'Count only')}</button><button type="button" aria-label={lang === 'pt' ? 'Atualizar Gmail' : 'Refresh Gmail'} disabled={gmailRecent.isFetching} onClick={() => void gmailRecent.refetch()} className="rounded-lg px-2 py-1 text-[10px] text-muted-foreground hover:bg-muted disabled:opacity-50">{lang === 'pt' ? 'Atualizar' : 'Refresh'}</button></div></div>
          </>}</div>
        </section>}
      </div>

      {!fitnessHidden && <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-4 min-w-0 rounded-2xl border border-border/50 bg-card p-3 sm:p-4">
        <div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-sm font-semibold">{lang === 'pt' ? 'Fitness hoje' : 'Fitness today'}</h2><button type="button" onClick={() => setFitnessCustomize(value => !value)} className="min-h-9 rounded-lg px-2 text-xs text-muted-foreground hover:bg-muted">{fitnessCustomize ? (lang === 'pt' ? 'Fechar' : 'Done') : (lang === 'pt' ? 'Personalizar' : 'Customize')}</button></div>
        {fitnessCustomize && <div className="mb-3 flex flex-wrap gap-2">{[['nutrition', lang === 'pt' ? 'Alimentação' : 'Nutrition'], ['water', lang === 'pt' ? 'Água' : 'Water'], ['weight', lang === 'pt' ? 'Peso' : 'Weight'], ['workout', lang === 'pt' ? 'Treino' : 'Workout']].map(([id, label]) => <button key={id} type="button" aria-pressed={!fitnessWidgetsHidden.includes(id)} onClick={() => toggleFitnessWidget(id)} className={`min-h-9 rounded-lg border px-3 text-xs ${fitnessWidgetsHidden.includes(id) ? 'border-border text-muted-foreground' : 'border-accent/40 bg-accent/10 text-foreground'}`}>{label}</button>)}<button type="button" onClick={hideFitness} className="min-h-9 rounded-lg border border-border px-3 text-xs text-muted-foreground hover:bg-muted">{lang === 'pt' ? 'Ocultar Fitness' : 'Hide Fitness'}</button></div>}
        {fitnessProfile.isLoading ? <div role="status" className="h-20 animate-pulse rounded-xl bg-muted/50" /> : !fitnessProfile.data?.onboarding_completed && !fitnessProfile.data?.onboarding_skipped ? <Link to="/fitness" className="block rounded-xl border border-border/50 p-4 text-sm hover:bg-muted"><span className="font-medium">{lang === 'pt' ? 'Começa com o Fitness' : 'Get started with Fitness'}</span><span className="mt-1 block text-xs text-muted-foreground">{lang === 'pt' ? 'Define as tuas preferências para personalizar o acompanhamento.' : 'Set your preferences to personalize your tracking.'}</span></Link> : <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {!fitnessWidgetsHidden.includes('nutrition') && <article className="min-w-0 rounded-xl border border-border/50 p-3 transition-colors hover:bg-muted/40"><Link to="/fitness?tab=nutrition" className="flex items-center gap-2"><Utensils className="size-4 text-accent" /><span className="text-xs font-medium">{lang === 'pt' ? 'Alimentação' : 'Nutrition'}</span></Link>{fitness.isLoading ? <p className="mt-3 text-xs text-muted-foreground">{lang === 'pt' ? 'A carregar…' : 'Loading…'}</p> : fitness.data ? <><div className="mt-3 flex items-center gap-3"><NutritionPlate day={fitness.data} goal={fitness.data.goals.calories} /><div className="min-w-0"><p className="text-lg font-semibold tabular-nums">{Math.round(fitness.data.totals.calories).toLocaleString(locale)} <span className="text-xs font-normal text-muted-foreground">/ {fitness.data.goals.calories?.toLocaleString(locale) ?? '—'} kcal</span></p>{fitness.data.goals.calories == null && <p className="text-[11px] text-muted-foreground">{lang === 'pt' ? 'Sem objetivo diário' : 'No daily goal'}</p>}</div></div><Link to="/fitness?tab=nutrition&action=log-food" className="mt-3 inline-flex min-h-9 items-center rounded-lg bg-accent px-3 text-xs font-medium text-accent-foreground">{lang === 'pt' ? 'Registar alimento' : 'Log food'}</Link></> : <p className="mt-3 text-xs text-muted-foreground">{lang === 'pt' ? 'Não foi possível carregar.' : 'Could not load nutrition.'}</p>}</article>}
          {!fitnessWidgetsHidden.includes('water') && <article className="min-w-0 rounded-xl border border-border/50 p-3 transition-colors hover:bg-muted/40"><Link to="/fitness?tab=today" className="flex items-center gap-2"><span className="text-xs font-medium">{lang === 'pt' ? 'Água' : 'Water'}</span></Link><div className="mt-3 flex items-center gap-3"><WaterGlass amount={water.data?.total_ml ?? 0} target={water.data?.target_ml ?? null} /><div className="min-w-0"><p className="text-lg font-semibold tabular-nums">{(water.data?.total_ml ?? 0).toLocaleString(locale)} <span className="text-xs font-normal text-muted-foreground">ml</span></p>{water.data?.target_ml != null && <p className="text-xs text-muted-foreground">{lang === 'pt' ? 'Meta' : 'Goal'} · {water.data.target_ml.toLocaleString(locale)} ml</p>}</div></div><button disabled={quickWater.isPending} onClick={() => quickWater.mutate()} className="mt-3 min-h-9 rounded-lg border border-border px-3 text-xs font-medium hover:bg-muted disabled:opacity-50">+250 ml</button>{quickWater.isError && <p role="alert" className="mt-1 text-xs text-destructive">{lang === 'pt' ? 'Não foi possível registar.' : 'Could not log water.'}</p>}</article>}
          {!fitnessWidgetsHidden.includes('weight') && <article className="min-w-0 rounded-xl border border-border/50 p-3 transition-colors hover:bg-muted/40"><Link to="/fitness?tab=progress" className="text-xs font-medium">{lang === 'pt' ? 'Peso e progresso' : 'Weight & progress'}</Link><p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{fitnessWeight.data?.[0] ? `${Number(fitnessWeight.data[0].weight_kg).toLocaleString(locale)} kg` : '—'}</p><p className="mt-1 min-h-5 text-xs text-muted-foreground">{fitnessWeight.data?.[0] && fitnessProfile.data?.target_weight_kg != null ? `${Math.abs(Number(fitnessWeight.data[0].weight_kg) - fitnessProfile.data.target_weight_kg).toLocaleString(locale)} kg ${lang === 'pt' ? 'para a meta' : 'to goal'}` : lang === 'pt' ? 'Ainda sem meta de peso' : 'No weight goal yet'}</p><Link to="/fitness?tab=today&action=log-weight" className="mt-3 inline-flex min-h-9 items-center rounded-lg border border-border px-3 text-xs font-medium">{lang === 'pt' ? 'Registar peso' : 'Log weight'}</Link></article>}
          {!fitnessWidgetsHidden.includes('workout') && <article className="min-w-0 rounded-xl border border-border/50 p-3 transition-colors hover:bg-muted/40"><Link to="/fitness?tab=workouts" className="text-xs font-medium">{lang === 'pt' ? 'Treino de hoje' : "Today's workout"}</Link><div className="mt-2 flex min-h-20 flex-nowrap items-center gap-2"><span role="img" aria-label={lang === 'pt' ? 'Braço contraído' : 'Flexed biceps'} className="fitness-flexed-arm grid size-[4.5rem] shrink-0 place-items-center"><BicepsFlexed aria-hidden="true" className="size-16 text-accent" strokeWidth={2.15} /></span>{workoutCompletedToday ? <p role="status" className="min-w-0 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">{lang === 'pt' ? 'Treino completo!' : 'Workout complete!'}</p> : activeWorkout.data ? <Link to="/fitness?tab=workouts" className="inline-flex min-h-10 shrink-0 items-center rounded-lg bg-accent px-3 text-xs font-medium text-accent-foreground">{lang === 'pt' ? 'Retomar treino' : 'Resume workout'}</Link> : <Link to="/fitness?tab=workouts" className="inline-flex min-h-10 shrink-0 items-center rounded-lg bg-accent px-3 text-xs font-medium text-accent-foreground">{lang === 'pt' ? 'Registar treino' : 'Log workout'}</Link>}</div></article>}
        </div>}
      </motion.section>}
      {fitnessHidden && <button onClick={showFitness} className="mt-3 min-h-9 rounded-lg px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">{lang === 'pt' ? 'Mostrar resumo Fitness' : 'Show Fitness summary'}</button>}

      <div className="mt-4 grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <section aria-label={lang === 'pt' ? 'Para ti' : 'For you'} className="min-w-0 overflow-hidden rounded-2xl border border-accent/25 bg-accent/[0.04]">
          <div className="flex min-h-12 items-center border-b border-accent/15 px-3"><h2 className="text-sm font-medium text-accent">{lang === 'pt' ? 'Para ti' : 'For you'}</h2></div>
          <ul className="divide-y divide-border/50 px-3">
            {insights.map(insight => <li key={insight.id} className="flex min-h-11 items-center gap-2 py-1.5 text-sm">
              <Link className="min-w-0 flex-1 text-foreground hover:text-accent" to={insight.href}>{insight.text}</Link>
              <button type="button" className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" aria-label={lang === 'pt' ? 'Dispensar sugestão' : 'Dismiss insight'} onClick={() => dismissInsight(insight.id)}><X className="size-4" /></button>
            </li>)}
          </ul>
        </section>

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
                <Link to="/notes?action=create" className="mt-3 inline-flex min-h-9 items-center rounded-lg bg-accent px-3 text-xs font-medium text-accent-foreground">{lang === 'pt' ? 'Adicionar nota' : 'Add note'}</Link>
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
                <Link to="/documents" className="mt-3 inline-flex min-h-9 items-center rounded-lg bg-accent px-3 text-xs font-medium text-accent-foreground">{lang === 'pt' ? 'Enviar ficheiro' : 'Upload file'}</Link>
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
