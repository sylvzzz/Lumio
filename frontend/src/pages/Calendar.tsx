import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { startOfDay, addDays, dateKey, isSameDay, monthGrid } from '@/lib/calendar'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useCalendarEvents } from '@/hooks/use-calendar'
import { EventDetail } from '@/components/EventDetail'
import { EventDialog } from '@/components/EventDialog'
import { cn } from '@/lib/utils'
import type { CalendarEvent } from '@/lib/api'
import { useT, useLang } from '@/hooks/useUser'
import { localeOf, weekdayShorts, type TextKey } from '@/i18n'
import { api } from '@/lib/api'
import { toast } from 'sonner'

interface CalTexts {
  formatTime: (iso: string) => string
  timeRange: (event: CalendarEvent) => string
  dayLabel: (d: Date) => string
}

function makeTexts(locale: string, t: Record<TextKey, string>): CalTexts {
  const formatTime = (iso: string) =>
    new Date(iso).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit', hour12: true })
  return {
    formatTime,
    timeRange: (event) => {
      if (event.all_day) return t.allDay
      const start = new Date(event.start_time)
      const end = new Date(event.end_time)
      if (isSameDay(start, end)) {
        return `${formatTime(event.start_time)} – ${formatTime(event.end_time)}`
      }
      const short = (d: Date) => d.toLocaleDateString(locale, { month: 'short', day: 'numeric' })
      return `${short(start)} – ${short(end)}`
    },
    dayLabel: (d) => {
      const diff = Math.round((startOfDay(d).getTime() - startOfDay(new Date()).getTime()) / 86400000)
      if (diff === 0) return t.today
      if (diff === 1) return t.tomorrow
      if (diff === -1) return t.yesterday
      return d.toLocaleDateString(locale, { weekday: 'long', month: 'short', day: 'numeric' })
    },
  }
}

export function Calendar() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const shouldReduceMotion = useReducedMotion()
  const t = useT()
  const lang = useLang()
  const locale = localeOf(lang)
  const dayNames = weekdayShorts(lang)
  const { data: events, isLoading } = useCalendarEvents()
  const cal = makeTexts(locale, t)
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null)
  const startWorkout = useMutation({ mutationFn: (id: string) => api.calendar.startWorkout(id), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['fitness'] }); void queryClient.invalidateQueries({ queryKey: ['calendar-events'] }); toast.success(lang === 'pt' ? 'Treino iniciado' : 'Workout started'); setDetailOpen(false); navigate('/fitness?tab=workouts') }, onError: () => toast.error(lang === 'pt' ? 'Não foi possível iniciar o treino' : 'Could not start this workout') })
  const deleteEvent = useMutation({ mutationFn: api.calendar.delete, onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['calendar-events'] }); void queryClient.invalidateQueries({ queryKey: ['fitness', 'training-plan'] }); toast.success(lang === 'pt' ? 'Evento cancelado' : 'Event cancelled'); setDetailOpen(false); setSelectedEvent(null); if (target) setParams({}, { replace: true }) }, onError: () => toast.error(lang === 'pt' ? 'Não foi possível cancelar o evento' : 'Could not cancel this event') })
  const [detailOpen, setDetailOpen] = useState(false)
  const [params, setParams] = useSearchParams()
  const target = params.get('entity')
  useEffect(() => {
    const event = events?.find(e => e.id === target)
    if (event) {
      setSelectedEvent(event)
      setDetailOpen(true)
      const date = new Date(event.start_time)
      setViewDate(new Date(date.getFullYear(), date.getMonth(), 1))
    }
  }, [target, events])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null)
  const [dialogDate, setDialogDate] = useState<Date | null>(null)
  const [viewDate, setViewDate] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const [dir, setDir] = useState(0)

  const today = startOfDay(new Date())
  const monthKey = `${viewDate.getFullYear()}-${viewDate.getMonth()}`

  const grid = useMemo(() => monthGrid(viewDate), [viewDate])

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>()
    for (const event of events ?? []) {
      const start = startOfDay(new Date(event.start_time))
      const end = startOfDay(new Date(event.end_time))
      for (let day = start; day <= end; day = addDays(day, 1)) {
        const key = dateKey(day)
        const list = map.get(key)
        if (list) list.push(event)
        else map.set(key, [event])
      }
    }
    return map
  }, [events])

  const upcoming = useMemo(() => {
    const filtered = (events ?? [])
      .filter((e) => new Date(e.end_time) >= today)
      .slice()
      .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())
      .slice(0, 12)
    const groups: { key: string; label: string; events: CalendarEvent[] }[] = []
    for (const event of filtered) {
      const key = dateKey(new Date(event.start_time))
      const last = groups[groups.length - 1]
      if (last && last.key === key) last.events.push(event)
      else groups.push({ key, label: cal.dayLabel(new Date(event.start_time)), events: [event] })
    }
    return groups
  }, [events, today, cal])

  const openEvent = (event: CalendarEvent) => {
    setSelectedEvent(event)
    setDetailOpen(true)
  }

  const goPrev = () => {
    setDir(-1)
    setViewDate((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))
  }

  const goNext = () => {
    setDir(1)
    setViewDate((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))
  }

  const goToday = () => {
    const now = new Date()
    setViewDate(new Date(now.getFullYear(), now.getMonth(), 1))
  }

  const openCreateDialog = (date: Date | null) => {
    setEditingEvent(null)
    setDialogDate(date)
    setDialogOpen(true)
  }

  const monthLabel = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1)
    .toLocaleDateString(locale, { month: 'long', year: 'numeric' })

  return (
    <div className="max-w-5xl mx-auto animate-fade-in">
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">{t.calendarTitle}</h1>
          <p className="text-muted-foreground text-sm mt-1">{t.calendarSubtitle}</p>
        </div>
        <motion.button
          onClick={() => openCreateDialog(null)}
          className="flex items-center gap-1.5 px-4 py-2 min-h-11 sm:min-h-0 rounded-xl bg-accent text-white text-[13px] font-medium hover:bg-accent/90 transition-colors shrink-0"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.97 }}
        >
          <Plus className="w-4 h-4" strokeWidth={1.5} />
          {t.newEvent}
        </motion.button>
      </div>

      {isLoading ? (
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          <div className="flex-1 w-full min-w-0 bg-card/50 rounded-2xl border border-border/20 p-5 animate-pulse">
            <div className="h-7 w-56 rounded bg-muted-foreground/20" />
            <div className="mt-5 grid grid-cols-7 gap-px">
              {Array.from({ length: 42 }).map((_, i) => (
                <div key={i} className="h-16 rounded bg-muted-foreground/10" />
              ))}
            </div>
          </div>
          <div className="w-full lg:w-80 shrink-0 bg-card/50 rounded-2xl border border-border/20 p-5 animate-pulse">
            <div className="h-4 w-24 rounded bg-muted-foreground/20" />
            <div className="mt-5 space-y-3">
              <div className="h-3 w-full rounded bg-muted-foreground/10" />
              <div className="h-3 w-3/4 rounded bg-muted-foreground/10" />
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          <div className="flex-1 w-full min-w-0">
            <div className="bg-card rounded-2xl border border-border/30 shadow-sm overflow-hidden">
              <div className="relative flex items-center justify-between px-4 pt-4 pb-2">
                <div className="flex items-center gap-1">
                  <button
                    onClick={goToday}
                    className="hidden sm:block rounded-lg border border-border/50 bg-card px-3 py-1.5 text-[12px] font-medium text-foreground shadow-sm hover:bg-muted/60 active:scale-95 transition-all"
                  >
                    {t.today}
                  </button>
                  <button
                    onClick={goPrev}
                    aria-label={t.prevMonth}
                    className="h-11 w-11 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg text-muted-foreground hover:bg-muted/60 hover:text-foreground active:scale-90 transition-all"
                  >
                    <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                  <button
                    onClick={goNext}
                    aria-label={t.nextMonth}
                    className="h-11 w-11 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg text-muted-foreground hover:bg-muted/60 hover:text-foreground active:scale-90 transition-all"
                  >
                    <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                </div>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.h2
                    key={monthKey}
                    initial={shouldReduceMotion ? {} : { opacity: 0, y: 6 }}
                    animate={shouldReduceMotion ? {} : { opacity: 1, y: 0 }}
                    exit={shouldReduceMotion ? {} : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.18, ease: [0.42, 0, 0.58, 1] }}
                    className="absolute inset-x-0 text-center pointer-events-none text-[13px] sm:text-[15px] font-semibold tracking-tight"
                  >
                    {monthLabel}
                  </motion.h2>
                </AnimatePresence>
                <div className="hidden sm:block w-24 shrink-0" />
              </div>

              <div className="grid grid-cols-7 border-b border-border/30">
                {dayNames.map((name) => (
                  <div
                    key={name}
                    className="py-2 text-center text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
                  >
                    {name}
                  </div>
                ))}
              </div>

              <AnimatePresence mode="wait" initial={false} custom={dir}>
                <motion.div
                  key={monthKey}
                  custom={dir}
                  initial={shouldReduceMotion ? {} : { opacity: 0, x: dir * 20 }}
                  animate={shouldReduceMotion ? {} : { opacity: 1, x: 0 }}
                  exit={shouldReduceMotion ? {} : { opacity: 0, x: dir * -20 }}
                  transition={{ duration: 0.2, ease: [0.42, 0, 0.58, 1] }}
                >
                  <div className="grid grid-cols-7">
                    {grid.map((day, i) => {
                      const inMonth = day.getMonth() === viewDate.getMonth()
                      const isToday = isSameDay(day, today)
                      const key = dateKey(day)
                      const dayEvents = (eventsByDay.get(key) ?? []).slice(0, 3)
                      const moreCount = (eventsByDay.get(key) ?? []).length - dayEvents.length
                      return (
                        <div
                          key={key}
                          className={cn(
                            'h-[76px] sm:h-[92px] lg:h-[108px] overflow-hidden border-b border-r border-border/30 p-1 sm:p-1.5 transition-colors cursor-pointer',
                            i % 7 === 6 && 'border-r-0',
                            i >= 35 && 'border-b-0',
                            !inMonth && 'bg-muted/20',
                            isToday && 'bg-accent/[0.04]',
                            'hover:bg-muted/40',
                          )}
                          onClick={() => openCreateDialog(day)}
                        >
                          <div className="flex items-center justify-center">
                            <span
                              className={cn(
                                'flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-medium',
                                isToday
                                  ? 'bg-accent text-white shadow-sm'
                                  : inMonth
                                    ? 'text-foreground'
                                    : 'text-muted-foreground/40',
                              )}
                            >
                              {day.getDate()}
                            </span>
                          </div>
                          <div className="mt-1.5 space-y-1 px-0.5">
                            {dayEvents.map((event) => (
                              <button
                                key={event.id}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  openEvent(event)
                                }}
                                className="block w-full truncate rounded-md px-1.5 py-[3px] text-left text-[10px] font-medium text-white hover:opacity-90 transition-opacity"
                                style={{ backgroundColor: event.color }}
                              >
                                {event.title}
                              </button>
                            ))}
                            {moreCount > 0 && (
                              <p className="px-1.5 text-[10px] font-medium text-muted-foreground">
                                +{moreCount} {t.more}
                              </p>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          <div className="w-full lg:w-80 shrink-0">
            <div className="bg-card rounded-2xl border border-border/30 shadow-sm p-4 sm:p-6">
              <div className="flex items-center gap-2.5 mb-5">
                <CalendarIcon className="w-4.5 h-4.5 text-muted-foreground" strokeWidth={1.5} />
                <h2 className="text-[15px] font-semibold tracking-tight">{t.upcoming}</h2>
              </div>

              {upcoming.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-8 text-center">
                  <CalendarIcon className="w-8 h-8 text-muted-foreground/30" strokeWidth={1} />
                  <p className="text-[13px] font-medium text-foreground">{t.nothingScheduled}</p>
                  <p className="text-[12px] text-muted-foreground">{t.calendarCaughtUp}</p>
                </div>
              ) : (
                <motion.div
                  className="space-y-5"
                  initial="hidden"
                  animate="show"
                  variants={{
                    hidden: {},
                    show: { transition: { staggerChildren: 0.05 } },
                  }}
                >
                  {upcoming.map((group) => (
                    <div key={group.key}>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                        {group.label}
                      </p>
                      <div className="space-y-0.5">
                        {group.events.map((event) => (
                          <motion.button
                            key={event.id}
                            variants={{
                              hidden: { opacity: 0, x: -6 },
                              show: { opacity: 1, x: 0, transition: { type: 'spring' as const, stiffness: 300, damping: 25 } },
                            }}
                            whileHover={shouldReduceMotion ? {} : { x: 2 }}
                            whileTap={shouldReduceMotion ? {} : { scale: 0.98 }}
                            onClick={() => openEvent(event)}
                            className="w-full text-left flex items-start gap-3 rounded-xl px-2.5 py-2 hover:bg-muted/60 transition-colors"
                          >
                            <div
                              className="w-2 h-2 rounded-full shrink-0 mt-1.5"
                              style={{ backgroundColor: event.color }}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-[13px] font-medium text-foreground truncate">{event.title}</p>
                              <p className="text-[11px] text-muted-foreground mt-0.5">{cal.timeRange(event)}</p>
                            </div>
                          </motion.button>
                        ))}
                      </div>
                    </div>
                  ))}
                </motion.div>
              )}
            </div>
          </div>
        </div>
      )}

      <EventDialog
        open={dialogOpen}
        initialDate={dialogDate}
        event={editingEvent}
        onClose={() => {
          setDialogOpen(false)
          setDialogDate(null)
          setEditingEvent(null)
        }}
      />

      <EventDetail
        event={selectedEvent}
        open={detailOpen}
        onStartWorkout={() => selectedEvent && startWorkout.mutate(selectedEvent.id)}
        onOpenFitness={() => { setDetailOpen(false); navigate('/fitness?tab=workouts') }}
        onDelete={() => selectedEvent && deleteEvent.mutate(selectedEvent.id)}
        onEdit={() => { setEditingEvent(selectedEvent); setDetailOpen(false); setDialogOpen(true); if (target) setParams({}, { replace: true }) }}
        onClose={() => {
          setDetailOpen(false)
          setSelectedEvent(null)
          if (target) setParams({}, { replace: true })
        }}
      />
    </div>
  )
}
