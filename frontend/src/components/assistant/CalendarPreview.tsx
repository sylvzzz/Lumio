import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useCalendarEvents } from '@/hooks/use-calendar'
import { useLang, useT } from '@/hooks/useUser'
import { localeOf, weekdayShorts } from '@/i18n'
import { cn } from '@/lib/utils'
import { eventOnDay, isSameDay, monthGrid } from '@/lib/calendar'
import type { CalendarEvent } from '@/lib/api'
import type { Fields } from '@/lib/assistant'
import { useLabel } from './labels'

export function CalendarPreview({ ids = [], date, proposed, renderEvent }: { ids?: string[]; date?: string; proposed?: Fields; renderEvent?: (event: CalendarEvent) => React.ReactNode }) {
  const lang = useLang()
  const t = useT()
  const l = useLabel()
  const locale = localeOf(lang)
  const { data: events, isPending, isError } = useCalendarEvents()
  const initial = proposed?.start_time ? new Date(proposed.start_time) : date ? new Date(`${date}T12:00:00`) : new Date(events?.find(e => ids.includes(e.id))?.start_time ?? Date.now())
  const [selected, setSelected] = useState(initial)
  const [month, setMonth] = useState(initial)
  const proposal = proposed?.start_time && proposed.end_time ? { ...proposed, id: 'preview', title: proposed.title ?? '', start_time: proposed.start_time, end_time: proposed.end_time, color: proposed.color ?? '#0071e3' } : null
  const all = [...(events ?? []), ...(proposal ? [proposal] : [])]
  const highlighted = (id: string) => id === 'preview' || ids.includes(id)
  const current = all.filter(event => eventOnDay(event, selected))
  const move = (offset: number) => { const next = new Date(month.getFullYear(), month.getMonth() + offset, 1); setMonth(next); setSelected(next) }
  if (isPending) return <p role="status" className="text-xs text-muted-foreground">{l('A carregar calendário…', 'Loading calendar…')}</p>
  if (isError) return <p role="alert" className="text-xs text-muted-foreground">{l('Calendário indisponível.', 'Calendar unavailable.')}</p>
  return <div className="rounded-xl border border-border/50 bg-card overflow-hidden">
    <div className="flex items-center justify-between gap-1 px-2 py-1.5">
      <Button variant="ghost" size="icon" aria-label={t.prevMonth} onClick={() => move(-1)}><ChevronLeft /></Button>
      <span className="text-xs font-semibold text-center capitalize">{month.toLocaleDateString(locale, { month: 'long', year: 'numeric' })}</span>
      <Button variant="ghost" size="icon" aria-label={t.nextMonth} onClick={() => move(1)}><ChevronRight /></Button>
    </div>
    <div className="grid grid-cols-7 border-b border-border/30">{weekdayShorts(lang).map((name, i) => <span key={i} className="text-[10px] text-muted-foreground text-center py-1">{name}</span>)}</div>
    <div className="grid grid-cols-7">{monthGrid(month).map(day => {
      const dayEvents = all.filter(event => eventOnDay(event, day))
      return <button key={day.toISOString()} type="button" aria-label={`${day.toLocaleDateString(locale)} (${dayEvents.length})`} aria-pressed={isSameDay(day, selected)} onClick={() => setSelected(day)} className={cn('min-w-0 min-h-9 border-b border-r border-border/20 flex flex-col items-center justify-center gap-1 text-[11px] hover:bg-muted', day.getMonth() !== month.getMonth() && 'text-muted-foreground/50', isSameDay(day, selected) && 'bg-accent/15 font-semibold', isSameDay(day, new Date()) && 'text-accent')}>
        <span className={cn('rounded-full size-5 flex items-center justify-center', dayEvents.some(e => highlighted(e.id)) && 'bg-accent text-accent-foreground')}>{day.getDate()}</span>
        <span className="h-1.5 flex gap-0.5">{dayEvents.slice(0, 3).map(e => <span key={e.id} className="size-1.5 rounded-full" style={{ backgroundColor: e.color }} />)}</span>
      </button>
    })}</div>
    <div className="p-2 space-y-2"><p className="text-xs font-medium capitalize">{selected.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      {current.length === 0 && <p className="text-xs text-muted-foreground">{l('Sem eventos.', 'No events.')}</p>}
      {current.map(e => <div key={e.id} className={cn('rounded-lg border-l-2 px-2 py-1 text-xs min-w-0', highlighted(e.id) && 'bg-accent/10')} style={{ borderColor: e.color }}>
        {e.id !== 'preview' && renderEvent ? renderEvent(e as CalendarEvent) : <><p className="font-medium break-words">{e.title}{e.id === 'preview' && ` · ${l('Proposta', 'Proposed')}`}</p><p className="text-muted-foreground">{e.all_day ? t.allDay : `${new Date(e.start_time).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })} – ${new Date(e.end_time).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}`}</p></>}
      </div>)}
    </div>
  </div>
}
