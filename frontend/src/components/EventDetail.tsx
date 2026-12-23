import { Calendar, Clock, Dumbbell, Pencil, Trash2 } from 'lucide-react'
import type { CalendarEvent } from '@/lib/api'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useT, useLang } from '@/hooks/useUser'
import { localeOf } from '@/i18n'

interface EventDetailProps {
  event: CalendarEvent | null
  open: boolean
  onClose: () => void
  onEdit?: () => void
  onStartWorkout?: () => void
  onOpenFitness?: () => void
  onDelete?: () => void
}

export function EventDetail({ event, open, onClose, onEdit, onStartWorkout, onOpenFitness, onDelete }: EventDetailProps) {
  const t = useT()
  const lang = useLang()
  const locale = localeOf(lang)

  const long: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }
  const formatAllDayRange = (ev: CalendarEvent) => {
    const start = new Date(ev.start_time)
    const end = new Date(ev.end_time)
    if (start.toDateString() === end.toDateString()) {
      return start.toLocaleDateString(locale, long)
    }
    const short: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric' }
    return `${start.toLocaleDateString(locale, short)} – ${end.toLocaleDateString(locale, long)}`
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md rounded-2xl p-4 sm:p-6 gap-0">
        <DialogHeader className="p-0 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: event?.color }} />
            <DialogTitle className="text-[15px] font-semibold text-left">
              {event?.title || t.event}
            </DialogTitle>
          </div>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex items-center gap-3 text-[13px] text-muted-foreground">
            <Calendar className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            <span>{event ? (event.all_day ? formatAllDayRange(event) : new Date(event.start_time).toLocaleDateString(locale, {
              weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
            })) : ''}</span>
          </div>
          {!event?.all_day && (
            <div className="flex items-center gap-3 text-[13px] text-muted-foreground">
              <Clock className="w-4 h-4 shrink-0" strokeWidth={1.5} />
              <span>
                {event?.start_time && new Date(event.start_time).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })}
                {' – '}
                {event?.end_time && new Date(event.end_time).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })}
              </span>
            </div>
          )}
          {event?.description && (
            <div className="bg-secondary/30 rounded-xl p-4 text-[13px] text-foreground leading-relaxed mt-2">
              {event.description}
            </div>
          )}
        </div>
        {onEdit && event && <button className="flex items-center justify-center gap-2 text-sm bg-accent text-accent-foreground rounded-xl min-h-10 mt-4" onClick={onEdit}><Pencil className="size-4" />{lang === 'pt' ? 'Editar evento' : 'Edit event'}</button>}
        {event?.training_session_id && event.workout_session_id ? <div role="status" className="mt-3 rounded-xl bg-muted/50 px-3 py-2 text-xs text-muted-foreground">{lang === 'pt' ? 'Treino iniciado; histórico preservado.' : 'Workout started; history is preserved.'}</div> : null}
        {event?.training_session_id && !event.workout_session_id && onStartWorkout && <button className="flex items-center justify-center gap-2 text-sm bg-foreground text-background rounded-xl min-h-10 mt-2" onClick={onStartWorkout}><Dumbbell className="size-4" />{lang === 'pt' ? 'Iniciar treino' : 'Start workout'}</button>}
        {event?.training_session_id && onOpenFitness && <button className="flex items-center justify-center gap-2 text-sm border border-border rounded-xl min-h-10 mt-2" onClick={onOpenFitness}><Dumbbell className="size-4" />{lang === 'pt' ? 'Abrir Fitness' : 'Open Fitness'}</button>}
        {onDelete && event && <button className="flex items-center justify-center gap-2 text-sm text-destructive rounded-xl min-h-10 mt-2" onClick={onDelete}><Trash2 className="size-4" />{lang === 'pt' ? 'Cancelar evento' : 'Cancel event'}</button>}
      </DialogContent>
    </Dialog>
  )
}
