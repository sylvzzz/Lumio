import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, CalendarDays, CheckCircle2, Circle, ExternalLink, Pencil, StickyNote } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useNotes } from '@/hooks/use-notes'
import { useTasks } from '@/hooks/use-tasks'
import { useCalendarEvents } from '@/hooks/use-calendar'
import { editableFields, type EntityRef, type Fields, type VisualBlock } from '@/lib/assistant'
import { FieldEditor } from './EntityFields'
import { CalendarPreview } from './CalendarPreview'
import { useAgentActions } from './use-agent-actions'
import { useLabel } from './labels'

export interface VisualProps { block: VisualBlock; chat: string; onSend: (text: string) => void }

const paths = { note: 'notes', task: 'tasks', event: 'calendar', meal: 'fitness', meal_plan: 'fitness', shopping_list: 'fitness', training_plan: 'fitness', nutrition_goals: 'fitness', fitness_profile: 'settings', workout_template: 'fitness' }
function Section({ title, children }: { title?: string; children: React.ReactNode }) {
  return <section className="rounded-xl border border-border/50 p-3 space-y-3 min-w-0 text-left bg-card">{title && <h3 className="text-sm font-semibold break-words">{title}</h3>}{children}</section>
}

export function LiveEntity({ entity, chat }: { entity: EntityRef; chat: string }) {
  const l = useLabel()
  const notes = useNotes()
  const tasks = useTasks()
  const events = useCalendarEvents()
  const query = entity.kind === 'note' ? notes : entity.kind === 'task' ? tasks : events
  const value = query.data?.find(e => e.id === entity.id) as Fields | undefined
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<Fields>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<{ id: string; fields: string } | null>(null)
  const dispatcher = useAgentActions()
  async function propose(fields: Fields) {
    if (busy) return
    setBusy(true); setError('')
    const serialized = JSON.stringify(fields)
    if (request.current?.fields !== serialized) request.current = { id: crypto.randomUUID(), fields: serialized }
    try {
      await dispatcher.propose(chat, request.current.id, { kind: entity.kind, entity_id: entity.id, operation: 'update', fields, depends_on: [] })
      setEditing(false)
      request.current = null
    } catch { setError(l('Não foi possível preparar a alteração.', 'Could not prepare the change.')) }
    finally { setBusy(false) }
  }
  if (query.isPending) return <p className="text-xs text-muted-foreground" role="status">{l('A carregar…', 'Loading…')}</p>
  if (!value) return <p className="text-xs text-muted-foreground">{l('Entidade indisponível ou eliminada.', 'Entity unavailable or deleted.')}</p>
  const title = value.title ?? value.content?.split('\n')[0] ?? l('Sem título', 'Untitled')
  return <div className="rounded-lg border border-border/40 p-2.5 space-y-2 min-w-0">
    <div className="flex gap-2 items-start min-w-0">
      {entity.kind === 'task' ? <button type="button" className="shrink-0 rounded-full focus-visible:ring-2 focus-visible:ring-accent" disabled={busy} aria-label={value.done ? l('Propor reabertura', 'Propose reopening') : l('Propor conclusão', 'Propose completion')} aria-pressed={!!value.done} onClick={() => void propose({ done: !value.done })}>{value.done ? <CheckCircle2 className="size-5 text-accent" /> : <Circle className="size-5 text-muted-foreground" />}</button> : entity.kind === 'note' ? <StickyNote className="size-4 text-muted-foreground shrink-0" /> : <CalendarDays className="size-4 text-muted-foreground shrink-0" />}
      <div className="flex-1 min-w-0"><p className={`font-medium text-sm break-words ${value.done ? 'line-through text-muted-foreground' : ''}`}>{title}</p>
        {entity.kind === 'task' && <p className="text-xs text-muted-foreground">{value.priority === 'high' ? l('Prioridade alta', 'High priority') : value.priority === 'low' ? l('Prioridade baixa', 'Low priority') : l('Prioridade normal', 'Normal priority')}{value.due_date && ` · ${l('Até', 'Due')} ${value.due_date}`}</p>}
        {entity.kind === 'event' && <p className="text-xs text-muted-foreground">{value.start_time && new Date(value.start_time).toLocaleString()} – {value.end_time && new Date(value.end_time).toLocaleString()}</p>}
      </div>
    </div>
    {entity.kind === 'note' && value.content && <details><summary className="text-xs text-muted-foreground cursor-pointer line-clamp-2">{value.content.split('\n').slice(1).join(' ').slice(0, 100) || l('Ver nota', 'View note')}</summary><p className="whitespace-pre-wrap break-words text-xs mt-2">{value.content}</p></details>}
    {entity.kind === 'event' && value.description && <p className="text-xs text-muted-foreground break-words">{value.description}</p>}
    {editing && <FieldEditor kind={entity.kind} value={draft} onChange={setDraft} />}
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    <div className="flex flex-wrap gap-1 items-center">
      {editing ? <><Button className="bg-accent text-accent-foreground" disabled={busy} size="sm" onClick={() => void propose(editableFields(entity.kind, draft))}>{l('Pré-visualizar', 'Preview changes')}</Button><Button variant="ghost" disabled={busy} size="sm" onClick={() => setEditing(false)}>{l('Cancelar', 'Cancel')}</Button></> : <>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => { setDraft(editableFields(entity.kind, value)); setEditing(true) }}><Pencil className="size-3" />{l('Editar', 'Edit')}</Button>
        <Link className="inline-flex items-center gap-1 text-xs text-accent hover:underline px-2 py-2" to={`/${paths[entity.kind]}?entity=${entity.id}`}><ExternalLink className="size-3" />{l('Abrir', 'Open')}</Link>
      </>}
      {busy && <span role="status" className="text-xs text-muted-foreground">{l('A preparar…', 'Preparing…')}</span>}
    </div>
  </div>
}

export function EntityList({ block, chat }: VisualProps) {
  const l = useLabel()
  const [filter, setFilter] = useState('all')
  const tasks = useTasks()
  const taskList = block.refs.some(r => r.kind === 'task')
  const refs = block.refs.filter(r => r.kind !== 'task' || filter === 'all' || tasks.data?.find(t => t.id === r.id)?.done === (filter === 'done'))
  return <Section title={block.title}>
    {taskList && block.refs.length > 1 && <select aria-label={l('Filtrar tarefas', 'Filter tasks')} className="w-full text-xs bg-secondary rounded-lg px-2 py-2" value={filter} onChange={e => setFilter(e.target.value)}><option value="all">{l('Todas', 'All')}</option><option value="active">{l('Pendentes', 'Pending')}</option><option value="done">{l('Concluídas', 'Completed')}</option></select>}
    {refs.map(ref => <LiveEntity key={`${ref.kind}:${ref.id}`} entity={ref} chat={chat} />)}
    {refs.length === 0 && <p className="text-xs text-muted-foreground">{l('Sem resultados.', 'No results.')}</p>}
  </Section>
}

export function CalendarBlock({ block, chat }: VisualProps) {
  const events = useCalendarEvents()
  const ids = block.refs.filter(r => r.kind === 'event').map(r => r.id)
  const first = events.data?.find(e => ids.includes(e.id))
  const date = first ? new Date(first.start_time) : null
  const dateString = date && `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  return <Section title={block.title}><CalendarPreview key={dateString || block.date || 'default'} ids={ids} date={dateString || block.date} renderEvent={event => <LiveEntity entity={{ kind: 'event', id: event.id }} chat={chat} />} /></Section>
}

export function Chart({ block }: VisualProps) {
  const l = useLabel()
  const m = block.metrics!
  const total = m.completed + m.pending
  const ratio = total ? Math.round(m.completed / total * 100) : 0
  const statusData = [{ label: l('Concluídas', 'Completed'), value: m.completed }, { label: l('Pendentes', 'Pending'), value: m.pending }]
  const points = block.type === 'pie_chart' || block.type === 'bar_chart' ? statusData : m.daily
  const max = Math.max(1, ...points.map(p => p.value))
  const coordinates = points.map((point, i) => `${points.length === 1 ? 150 : 16 + i * 268 / (points.length - 1)},${110 - point.value / max * 95}`)
  return <Section title={block.title || l('Produtividade', 'Productivity')}>
    <div className="grid grid-cols-2 gap-2 text-xs"><div className="bg-secondary/60 rounded-lg p-2"><p className="text-muted-foreground">{l('Concluídas', 'Completed')}</p><strong className="text-lg font-semibold">{m.completed}</strong></div><div className="bg-secondary/60 rounded-lg p-2"><p className="text-muted-foreground">{l('Pendentes', 'Pending')}</p><strong className="text-lg font-semibold">{m.pending}</strong></div></div>
    {block.type === 'pie_chart' ? <div className="flex items-center justify-center gap-3 flex-wrap"><div role="img" aria-label={`${ratio}% ${l('concluídas', 'complete')}`} className="size-24 rounded-full flex items-center justify-center" style={{ background: `conic-gradient(var(--accent) ${ratio}%, var(--border) ${ratio}%)` }}><div className="size-16 rounded-full bg-card flex items-center justify-center font-semibold">{ratio}%</div></div><div className="text-xs space-y-2">{statusData.map((p, i) => <p key={p.label}><span className={`inline-block size-2 rounded-full mr-1 ${i === 0 ? 'bg-accent' : 'bg-border'}`} />{p.label} {p.value}</p>)}</div></div> : block.type === 'progress' ? <><progress className="w-full h-3 accent-accent" max={100} value={ratio} aria-label={l('Taxa de conclusão', 'Completion rate')} /><p className="text-sm font-medium">{ratio}% {l('de conclusão', 'complete')}</p></> : block.type === 'bar_chart' ? <div className="space-y-2">{points.map(p => <div key={p.label}><div className="flex justify-between gap-2 text-xs"><span>{p.label}</span><b>{p.value}</b></div><div className="h-3 rounded-full bg-secondary overflow-hidden mt-1"><div className="h-full rounded-full bg-accent" style={{ width: `${p.value / max * 100}%` }} /></div></div>)}</div> : <div><p className="text-xs text-muted-foreground">{l('Conclusões por dia no período', 'Completions per day in period')}</p><svg role="img" aria-label={l('Evolução das conclusões diárias', 'Daily completions trend')} viewBox="0 0 300 125" className="w-full text-accent"><path d="M16 15V110H284" stroke="var(--border)" fill="none" /><polyline points={coordinates.join(' ')} stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinejoin="round" />{coordinates.map((point, i) => { const [cx, cy] = point.split(','); return <circle key={i} cx={cx} cy={cy} r="2.5" fill="currentColor"><title>{points[i].label} · {points[i].value}</title></circle> })}</svg><div className="flex justify-between text-[10px] text-muted-foreground"><span>{points[0]?.label}</span><span>{points.at(-1)?.label}</span></div></div>}
    <p className="text-xs text-muted-foreground">{m.completed_in_period} {l('concluídas no período', 'completed in the period')} · {ratio}% {l('de conclusão atual', 'current completion rate')}{m.unknown_completion_date > 0 && ` · ${m.unknown_completion_date} ${l('sem data de conclusão registada', 'without recorded completion date')}`}</p>
    <details><summary className="text-xs cursor-pointer text-accent">{l('Ver dados', 'View data')}</summary><div className="max-h-48 overflow-auto"><table className="w-full text-xs"><tbody>{points.map(p => <tr key={p.label} className="border-b border-border/30"><td className="py-1">{p.label}</td><td className="text-right">{p.value}</td></tr>)}</tbody></table></div></details>
  </Section>
}

export function NutritionSummary({ block }: VisualProps) {
  const l = useLabel()
  const calories = block.calories_consumed ?? 0
  const target = block.calories_target ?? 1
  const remaining = target - calories
  const macros = [
    { key: 'protein', label: l('Proteína', 'Protein'), value: block.protein_g ?? 0, goal: block.protein_target_g ?? 1, color: 'bg-blue-500' },
    { key: 'carbs', label: l('Hidratos', 'Carbohydrates'), value: block.carbs_g ?? 0, goal: block.carbs_target_g ?? 1, color: 'bg-amber-500' },
    { key: 'fat', label: l('Gordura', 'Fat'), value: block.fat_g ?? 0, goal: block.fat_target_g ?? 1, color: 'bg-rose-500' },
  ]
  const percent = Math.min(100, Math.round(calories / Math.max(1, target) * 100))
  return <Section title={block.title || l('Nutrição de hoje', 'Today’s nutrition')}>
    <div className="flex items-center gap-4">
      <div role="img" aria-label={`${calories} ${l('de', 'of')} ${target} kcal`} className="size-[5.25rem] shrink-0 rounded-full p-[5px]" style={{ background: `conic-gradient(var(--accent) ${percent}%, var(--border) ${percent}%)` }}>
        <div className="size-full rounded-full bg-card flex flex-col items-center justify-center"><strong className="tabular-nums text-lg leading-tight">{Math.round(calories)}</strong><span className="text-[10px] text-muted-foreground">kcal</span></div>
      </div>
      <div className="min-w-0"><p className="text-xs text-muted-foreground">{l('Consumidas', 'Consumed')}</p><p className="text-sm font-medium tabular-nums">{Math.round(calories)} / {Math.round(target)} kcal</p><p className="mt-1 text-xs text-muted-foreground tabular-nums">{remaining >= 0 ? `${Math.round(remaining)} ${l('restantes', 'remaining')}` : `${Math.round(Math.abs(remaining))} ${l('acima do objetivo', 'over target')}`}</p></div>
    </div>
    <div className="space-y-2.5">{macros.map(macro => <div key={macro.key}>
      <div className="flex justify-between gap-3 text-xs"><span className="text-muted-foreground">{macro.label}</span><span className="tabular-nums font-medium">{Math.round(macro.value)} / {Math.round(macro.goal)} g</span></div>
      <div role="progressbar" aria-label={macro.label} aria-valuemin={0} aria-valuemax={macro.goal} aria-valuenow={macro.value} className="h-1.5 mt-1 overflow-hidden rounded-full bg-secondary"><div className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${macro.color}`} style={{ width: `${Math.min(100, macro.value / Math.max(1, macro.goal) * 100)}%` }} /></div>
    </div>)}</div>
    <Link to="/fitness" className="inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-medium text-accent hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">{l('Abrir Nutrição', 'Open Nutrition')}</Link>
  </Section>
}

export function Information({ block }: VisualProps) {
  return <Section title={block.title}><p className="text-sm whitespace-pre-wrap break-words">{block.text}</p>{block.items.length > 0 && <ul className="list-disc pl-4 space-y-1 text-xs">{block.items.map((item, i) => <li key={i}>{item}</li>)}</ul>}</Section>
}

export function Planning({ block, onSend }: VisualProps) {
  const l = useLabel()
  const [checked, setChecked] = useState<number[]>([])
  return <Section title={block.title}>
    {block.text && <p className="text-xs text-muted-foreground">{block.text}</p>}
    <ol className="space-y-2">{block.items.map((item, i) => <li key={i} className="min-w-0">
      {block.type === 'diagram' && i > 0 && <ArrowDown className="size-4 mx-auto text-muted-foreground mb-2" />}
      <div className="flex items-start gap-2 rounded-lg bg-secondary/60 px-3 py-2 text-sm break-words">
        {block.type === 'checklist' ? <input type="checkbox" aria-label={item} checked={checked.includes(i)} onChange={() => setChecked(old => old.includes(i) ? old.filter(x => x !== i) : [...old, i])} className="size-4 mt-0.5 accent-accent" /> : block.type === 'timeline' ? <span className="rounded-full size-2 bg-accent shrink-0 mt-1.5" /> : null}<span>{item}</span>
      </div>
    </li>)}</ol>
    {block.items.length > 0 && <Button variant="outline" className="whitespace-normal h-auto min-h-9 text-xs" onClick={() => onSend(`${l('Prepara propostas de tarefas a partir deste plano', 'Prepare task proposals from this plan')}\n${block.items.filter((_, i) => !checked.length || checked.includes(i)).join('\n')}`)}>{l('Transformar em tarefas', 'Turn into tasks')}</Button>}
  </Section>
}

export function Table({ block }: VisualProps) {
  return <Section title={block.title}><div className="overflow-x-auto"><table className="w-full text-xs text-left"><thead><tr>{block.columns.map((col, i) => <th key={i} className="p-2 bg-secondary font-medium">{col}</th>)}</tr></thead><tbody>{block.rows.map((row, i) => <tr key={i} className="border-b border-border/40">{row.map((cell, j) => <td key={j} className="p-2 align-top break-words">{cell}</td>)}</tr>)}</tbody></table></div></Section>
}

export function Form({ block, onSend }: VisualProps) {
  const l = useLabel()
  const [values, setValues] = useState<string[]>([])
  return <Section title={block.title}><p className="text-xs text-muted-foreground">{block.text}</p><form className="space-y-2" onSubmit={e => { e.preventDefault(); onSend(block.items.map((item, i) => `${item}: ${values[i] ?? ''}`).join('\n')) }}>
    {block.items.map((item, i) => <label key={i} className="text-xs block">{item}<input required className="block w-full mt-1 bg-background border border-border rounded-lg px-2 py-2 text-sm" value={values[i] ?? ''} onChange={e => setValues(old => { const next = [...old]; next[i] = e.target.value; return next })} /></label>)}
    <Button className="bg-accent text-accent-foreground" type="submit">{l('Enviar respostas', 'Send answers')}</Button>
  </form></Section>
}
