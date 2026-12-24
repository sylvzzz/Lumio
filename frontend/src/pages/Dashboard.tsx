import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Calendar, CheckSquare, EyeOff, FileText, StickyNote, X } from 'lucide-react'
import { api, type CalendarEvent, type Task, type Note, type Document } from '@/lib/api'
import { Link } from 'react-router-dom'
import { useT, useLang } from '@/hooks/useUser'
import { localeOf, weekdayShorts } from '@/i18n'

const localDay = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }
const localDayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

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
  const fitnessDay = localDay()
  const fitness = useQuery({ queryKey: ['fitness', 'day', fitnessDay], queryFn: () => api.fitness.day(fitnessDay), enabled: !fitnessHidden, staleTime: 60_000 })
  const fitnessWeight = useQuery({ queryKey: ['fitness', 'weights'], queryFn: () => api.fitness.weightEntries(), enabled: !fitnessHidden, staleTime: 60_000 })

  const hideFitness = () => {
    localStorage.setItem('lumio-dashboard-fitness-hidden', 'true')
    setFitnessHidden(true)
  }
  const showFitness = () => {
    localStorage.removeItem('lumio-dashboard-fitness-hidden')
    setFitnessHidden(false)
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

      {!fitnessHidden && <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-4 rounded-2xl border border-border/50 bg-card px-4 py-3">
        <div className="grid min-w-0 grid-cols-2 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:gap-3">
          <div className="col-span-2 min-w-0 sm:col-span-1">
            <Link to="/fitness" className="text-sm font-medium hover:text-accent">{lang === 'pt' ? 'Fitness hoje' : 'Fitness today'}</Link>
            {fitness.isLoading ? <p className="mt-1 text-xs text-muted-foreground">{lang === 'pt' ? 'A carregar…' : 'Loading…'}</p> : fitness.isError ? <p role="status" className="mt-1 text-xs text-muted-foreground">{lang === 'pt' ? 'Resumo indisponível.' : 'Summary unavailable.'}</p> : fitness.data && <p className="mt-1 text-xs tabular-nums text-muted-foreground">
              {fitness.data.totals.calories.toLocaleString(locale)} kcal {lang === 'pt' ? 'registadas' : 'logged'}
              {fitness.data.goals.calories !== null && ` · ${fitness.data.goals.calories.toLocaleString(locale)} kcal ${lang === 'pt' ? 'objetivo' : 'target'}`}
              {fitness.data.goals.protein_g !== null && ` · ${Math.round(fitness.data.totals.protein_g)} / ${fitness.data.goals.protein_g} g ${lang === 'pt' ? 'proteína' : 'protein'}`}
            {fitnessWeight.data?.[0] && ` · ${lang === 'pt' ? 'Peso' : 'Weight'} ${Number(fitnessWeight.data[0].weight_kg).toLocaleString(locale)} kg`}
            {todayEvents.find(event => event.training_session_id) && ` · ${lang === 'pt' ? 'Treino' : 'Workout'}: ${todayEvents.find(event => event.training_session_id)?.title}`}
            </p>}
          </div>
          <Link to="/fitness?tab=nutrition" className="flex min-h-10 items-center justify-center whitespace-nowrap rounded-lg border border-border px-2 py-2 text-xs font-medium hover:bg-muted sm:px-3">{lang === 'pt' ? 'Registar alimentação' : 'Log food'}</Link>
          <Link to="/fitness" className="flex min-h-10 items-center justify-center whitespace-nowrap rounded-lg bg-accent px-2 py-2 text-xs font-medium text-accent-foreground hover:opacity-90 sm:px-3">{lang === 'pt' ? 'Abrir Fitness' : 'Open Fitness'}</Link>
          <button aria-label={lang === 'pt' ? 'Ocultar resumo Fitness' : 'Hide Fitness summary'} onClick={hideFitness} className="col-span-2 grid size-10 justify-self-end place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground sm:col-span-1"><EyeOff className="size-4" /></button>
        </div>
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
