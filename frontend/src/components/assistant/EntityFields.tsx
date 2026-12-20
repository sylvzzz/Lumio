import type { Fields, Kind } from '@/lib/assistant'
import { useLabel } from './labels'

const inputClass = 'w-full min-w-0 rounded-lg border border-border/60 bg-background px-2.5 py-2 text-sm focus:ring-2 focus:ring-accent/20'

function localInput(iso?: string) {
  if (!iso) return ''
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export function FieldEditor({ kind, value, onChange }: { kind: Kind; value: Fields; onChange: (value: Fields) => void }) {
  const l = useLabel()
  const patch = (fields: Fields) => onChange({ ...value, ...fields })
  const checkbox = (label: string, field: 'done' | 'is_pinned' | 'all_day') => <label className="flex items-center gap-2 min-h-9"><input type="checkbox" checked={!!value[field]} onChange={e => patch({ [field]: e.target.checked })} className="accent-accent size-4" />{label}</label>
  return <div className="space-y-2 text-xs">
    {kind === 'note' ? <>
      <label className="block">{l('Título e conteúdo', 'Title and content')}<textarea className={`${inputClass} mt-1 min-h-28 resize-y`} value={value.content ?? ''} onChange={e => patch({ content: e.target.value })} /></label>
      {checkbox(l('Fixar nota', 'Pin note'), 'is_pinned')}
    </> : <label className="block">{l('Título', 'Title')}<input className={`${inputClass} mt-1`} value={value.title ?? ''} onChange={e => patch({ title: e.target.value })} /></label>}
    {kind === 'task' && <>
      <label className="block">{l('Prioridade', 'Priority')}<select className={`${inputClass} mt-1`} value={value.priority ?? 'normal'} onChange={e => patch({ priority: e.target.value as Fields['priority'] })}><option value="low">{l('Baixa', 'Low')}</option><option value="normal">{l('Normal', 'Normal')}</option><option value="high">{l('Alta', 'High')}</option></select></label>
      <label className="block">{l('Prazo', 'Due date')}<input type="date" className={`${inputClass} mt-1`} value={value.due_date ?? ''} onChange={e => patch({ due_date: e.target.value || null })} /></label>
      {checkbox(l('Concluída', 'Completed'), 'done')}
    </>}
    {kind === 'event' && <>
      <label className="block">{l('Descrição', 'Description')}<textarea className={`${inputClass} mt-1 resize-y`} value={value.description ?? ''} onChange={e => patch({ description: e.target.value })} /></label>
      {checkbox(l('Dia inteiro', 'All day'), 'all_day')}
      {(['start_time', 'end_time'] as const).map(field => <label className="block" key={field}>{field === 'start_time' ? l('Início', 'Start') : l('Fim', 'End')}<input type="datetime-local" className={`${inputClass} mt-1`} value={localInput(value[field])} onChange={e => { if (e.target.value) patch({ [field]: new Date(e.target.value).toISOString() }) }} /></label>)}
      <label className="flex items-center justify-between">{l('Cor', 'Color')}<input aria-label={l('Cor', 'Color')} type="color" value={value.color ?? '#0071e3'} onChange={e => patch({ color: e.target.value })} /></label>
    </>}
  </div>
}

export function EntityPreview({ kind, value, previous }: { kind: Kind; value: Fields; previous?: Fields | null }) {
  const l = useLabel()
  const labels: Partial<Record<keyof Fields, string>> = { title: l('Título', 'Title'), content: l('Conteúdo', 'Content'), is_pinned: l('Fixada', 'Pinned'), done: l('Concluída', 'Completed'), priority: l('Prioridade', 'Priority'), due_date: l('Prazo', 'Due date'), description: l('Descrição', 'Description'), start_time: l('Início', 'Start'), end_time: l('Fim', 'End'), all_day: l('Dia inteiro', 'All day'), color: l('Cor', 'Color') }
  const keys: (keyof Fields)[] = kind === 'note' ? ['content', 'is_pinned'] : kind === 'task' ? ['title', 'done', 'priority', 'due_date'] : ['title', 'description', 'start_time', 'end_time', 'all_day', 'color']
  const format = (key: keyof Fields, data: Fields) => {
    const v = data[key]
    if (typeof v === 'boolean') return v ? l('Sim', 'Yes') : l('Não', 'No')
    if (key === 'priority') return v === 'high' ? l('Alta', 'High') : v === 'low' ? l('Baixa', 'Low') : l('Normal', 'Normal')
    if ((key === 'start_time' || key === 'end_time') && typeof v === 'string') return new Date(v).toLocaleString()
    return v || '—'
  }
  return <dl className="space-y-2 text-xs min-w-0">{keys.map(key => <div key={key} className="min-w-0">
    <dt className="text-muted-foreground">{labels[key]}</dt>
    {previous && previous[key] !== value[key] && <dd className="whitespace-pre-wrap break-words line-through text-muted-foreground/90 mt-0.5">{format(key, previous)}</dd>}
    <dd className="whitespace-pre-wrap break-words font-medium mt-0.5">{format(key, value)}</dd>
  </div>)}</dl>
}
