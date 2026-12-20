import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useLabel } from './labels'
import type { ChatSession } from '@/lib/api'

export function ChatSessions({ sessions, selected, onSelect, onNew, disabled }: { sessions?: ChatSession[]; selected?: string; onSelect: (id: string) => void; onNew?: () => void; disabled?: boolean }) {
  const l = useLabel()
  return <div className="flex items-center gap-2 min-w-0">
    {!!sessions?.length && <select aria-label={l('Conversas', 'Conversations')} className="min-w-0 flex-1 bg-secondary/60 border border-border/40 rounded-lg px-2 py-1.5 text-xs" value={selected ?? ''} disabled={disabled} onChange={e => onSelect(e.target.value)}>{sessions.map(session => <option key={session.id} value={session.id}>{session.title} · {new Date(session.updated_at ?? session.created_at).toLocaleDateString()}</option>)}</select>}
    {onNew && <Button variant="ghost" size="sm" disabled={disabled} onClick={onNew} aria-label={l('Nova conversa', 'New conversation')}><Plus className="size-4" />{l('Nova', 'New')}</Button>}
  </div>
}
