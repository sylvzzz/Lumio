import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowDown, CalendarDays, CheckCircle2, Circle, Copy, ExternalLink, Mail, Paperclip, Pencil, StickyNote } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useNotes } from '@/hooks/use-notes'
import { useTasks } from '@/hooks/use-tasks'
import { useCalendarEvents } from '@/hooks/use-calendar'
import { api } from '@/lib/api'
import { editableFields, type EntityRef, type Fields, type VisualBlock } from '@/lib/assistant'
import { FieldEditor } from './EntityFields'
import { CalendarPreview } from './CalendarPreview'
import { useAgentActions } from './use-agent-actions'
import { useLabel } from './labels'

export interface VisualProps { block: VisualBlock; chat: string; onSend: (text: string) => void }

export function GmailResults({ block, onSend }: VisualProps) {
  const l = useLabel()
  if (block.type === 'connect_gmail') return <Section title={block.title || l('Ligar Gmail', 'Connect Gmail')}><p className="text-sm text-muted-foreground">{l('O Gmail não está ligado a esta conta.', 'Gmail is not connected to this account.')}</p><Link className="inline-flex min-h-10 items-center rounded-xl bg-accent px-4 text-sm font-medium text-accent-foreground" to="/settings#connected-apps">{l('Abrir Aplicações conectadas', 'Open Connected Apps')}</Link></Section>
  return <Section title={block.title || (block.type === 'gmail_thread' ? l('Conversa de email', 'Email thread') : l('Resultados do Gmail', 'Gmail results'))}>
    {!block.emails?.length ? <p className="text-sm text-muted-foreground">{l('Não foram encontrados emails.', 'No emails found.')}</p> : <div className="divide-y divide-border/50">{block.emails.map(email => {
      const date = Date.parse(email.date)
      const url = email.view_url || `https://mail.google.com/mail/u/0/#all/${encodeURIComponent(email.thread_id)}`
      return <article key={email.thread_id + email.id} className="min-w-0 py-3 first:pt-0 last:pb-0">
        <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-xs text-muted-foreground">{email.sender || l('Remetente desconhecido', 'Unknown sender')}</p><h4 className={`mt-0.5 break-words text-sm ${email.is_unread ? 'font-semibold' : 'font-medium'}`}>{email.subject || l('Sem assunto', 'No subject')}</h4></div><div className="flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">{email.has_attachments && <Paperclip className="size-3.5" aria-label={l('Tem anexos', 'Has attachments')} />}{Number.isFinite(date) ? new Date(date).toLocaleString() : ''}</div></div>
        {email.snippet && <p className="mt-1 line-clamp-2 break-words text-xs text-muted-foreground">{email.snippet}</p>}
        {!!email.attachments?.length && <p className="mt-1 break-words text-[11px] text-muted-foreground">{email.attachments.map(file => file.filename || file.mime_type).filter(Boolean).join(' · ')}</p>}
        <div className="mt-2 flex flex-wrap gap-1.5"><a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-accent hover:bg-accent/10"><ExternalLink className="size-3.5" />{l('Abrir no Gmail', 'Open in Gmail')}</a><button type="button" className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs hover:bg-muted" onClick={() => onSend(`${l('Resume a conversa Gmail', 'Summarize the Gmail thread')} ${email.thread_id}`)}><Mail className="size-3.5" />{l('Resumir', 'Summarize')}</button><button type="button" className="inline-flex min-h-8 items-center rounded-lg px-2 text-xs hover:bg-muted" onClick={() => onSend(`${l('Mostra a conversa Gmail', 'Show the Gmail thread')} ${email.thread_id}`)}>{l('Ver conversa', 'View thread')}</button></div>
      </article>
    })}</div>}
    {block.type === 'gmail_results' && block.next_page_token && <button type="button" className="min-h-9 rounded-lg px-2 text-xs font-medium text-accent hover:bg-accent/10" onClick={() => onSend(l('Mostra mais resultados desta pesquisa Gmail.', 'Show more results from this Gmail search.'))}>{l('Ver mais resultados', 'Load more')}</button>}
  </Section>
}

export function EmailReply({ block }: VisualProps) {
  const l = useLabel()
  const copy = async () => { try { await navigator.clipboard.writeText(block.text); } catch { /* clipboard may be unavailable in the current browser context */ } }
  return <Section title={block.title || l('Sugestão de resposta', 'Suggested reply')}><p className="whitespace-pre-wrap break-words text-sm">{block.text}</p><button type="button" onClick={() => void copy()} className="inline-flex min-h-9 items-center gap-2 rounded-lg px-2 text-xs font-medium text-accent hover:bg-accent/10"><Copy className="size-3.5" />{l('Copiar texto', 'Copy text')}</button><p className="text-[11px] text-muted-foreground">{l('Esta resposta não foi enviada nem guardada como rascunho.', 'This reply was not sent or saved as a draft.')}</p></Section>
}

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
  const target = block.calories_target
  const remaining = target == null ? null : target - calories
  const macros = [
    { key: 'protein', label: l('Proteína', 'Protein'), value: block.protein_g ?? 0, goal: block.protein_target_g, color: 'bg-blue-500' },
    { key: 'carbs', label: l('Hidratos', 'Carbohydrates'), value: block.carbs_g ?? 0, goal: block.carbs_target_g, color: 'bg-amber-500' },
    { key: 'fat', label: l('Gordura', 'Fat'), value: block.fat_g ?? 0, goal: block.fat_target_g, color: 'bg-rose-500' },
  ]
  const percent = target ? Math.min(100, Math.round(calories / target * 100)) : 0
  return <Section title={block.title || l('Nutrição de hoje', 'Today’s nutrition')}>
    <div className="flex items-center gap-4">
      <div role="img" aria-label={`${calories} ${l('de', 'of')} ${target} kcal`} className="size-[5.25rem] shrink-0 rounded-full p-[5px]" style={{ background: `conic-gradient(var(--accent) ${percent}%, var(--border) ${percent}%)` }}>
        <div className="size-full rounded-full bg-card flex flex-col items-center justify-center"><strong className="tabular-nums text-lg leading-tight">{Math.round(calories)}</strong><span className="text-[10px] text-muted-foreground">kcal</span></div>
      </div>
        <div className="min-w-0"><p className="text-xs text-muted-foreground">{l('Consumidas', 'Consumed')}</p><p className="text-sm font-medium tabular-nums">{Math.round(calories)}{target == null ? ' kcal' : ` / ${Math.round(target)} kcal`}</p><p className="mt-1 text-xs text-muted-foreground tabular-nums">{remaining == null ? l('Objetivo não definido', 'Target not set') : remaining >= 0 ? `${Math.round(remaining)} ${l('restantes', 'remaining')}` : `${Math.round(Math.abs(remaining))} ${l('acima do objetivo', 'over target')}`}</p></div>
    </div>
    <div className="space-y-2.5">{macros.map(macro => <div key={macro.key}>
      <div className="flex justify-between gap-3 text-xs"><span className="text-muted-foreground">{macro.label}</span><span className="tabular-nums font-medium">{Math.round(macro.value)}{macro.goal == null ? ` g · ${l('objetivo não definido', 'target not set')}` : ` / ${Math.round(macro.goal)} g`}</span></div>
      {macro.goal != null && <div role="progressbar" aria-label={macro.label} aria-valuemin={0} aria-valuemax={macro.goal} aria-valuenow={macro.value} className="h-1.5 mt-1 overflow-hidden rounded-full bg-secondary"><div className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${macro.color}`} style={{ width: `${Math.min(100, macro.value / Math.max(1, macro.goal) * 100)}%` }} /></div>}
    </div>)}</div>
    <Link to="/fitness" className="inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-medium text-accent hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">{l('Abrir Nutrição', 'Open Nutrition')}</Link>
  </Section>
}

const chartColors = ['var(--accent)', 'var(--chart-2, #5b9b84)', 'var(--chart-3, #c48749)', 'var(--chart-4, #a375b5)']
export function DataChart({ block }: VisualProps) {
  const l = useLabel()
  const data = block.chart_series ?? (block.metrics ? [{ name: l('Concluídas', 'Completed'), points: block.metrics.daily }] : [])
  const all = data.flatMap(series => series.points)
  const max = Math.max(1, ...all.map(point => point.value))
  const pointsFor = (points: typeof data[number]['points']) => points.map((point, index) => ({
    ...point,
    x: points.length <= 1 ? 150 : 16 + index * 268 / (points.length - 1),
    y: 108 - point.value / max * 90,
  }))
  if (!all.length) return null
  if (block.type === 'pie_chart' || block.type === 'donut_chart') {
    const values = data.map(series => series.points.at(-1)?.value ?? 0)
    const sum = values.reduce((total, value) => total + value, 0) || 1
    let start = 0
    const stops = values.map((value, index) => {
      const end = start + value / sum * 100
      const stop = `${chartColors[index % chartColors.length]} ${start}% ${end}%`
      start = end
      return stop
    }).join(', ')
    return <Section title={block.title}><div className="flex flex-wrap items-center justify-center gap-5"><div role="img" aria-label={data.map((series, index) => `${series.name} ${values[index]}`).join(', ')} className={`size-32 rounded-full ${block.type === 'donut_chart' ? 'p-5' : ''}`} style={{ background: `conic-gradient(${stops})` }}>{block.type === 'donut_chart' && <div className="size-full rounded-full bg-card" />}</div><ul className="space-y-2 text-xs">{data.map((series, index) => <li key={series.name} className="flex items-center gap-2"><i className="size-2 rounded-full" style={{ background: chartColors[index % chartColors.length] }} />{series.name}: <strong className="tabular-nums">{values[index]}</strong></li>)}</ul></div></Section>
  }
  return <Section title={block.title}><div className="overflow-x-auto"><svg role="img" aria-label={`${block.title || l('Evolução de dados', 'Data trend')}: ${data.map(series => series.name).join(', ')}`} viewBox="0 0 300 130" className="w-full min-w-[250px] text-accent"><path d="M16 12V110H284" stroke="var(--border)" fill="none" />{data.map((series, seriesIndex) => {
    const pts = pointsFor(series.points)
    const coordinates = pts.map(point => `${point.x},${point.y}`).join(' ')
    const area = `${pts[0].x},110 ${coordinates} ${pts.at(-1)?.x},110`
    return <g key={series.name} style={{ color: chartColors[seriesIndex % chartColors.length] }}>
      {block.type === 'bar_chart' ? pts.map(point => <g key={point.label}><rect x={point.x - Math.min(10, 110 / Math.max(1, pts.length))} y={point.y} width={Math.min(20, 220 / Math.max(1, pts.length))} height={110 - point.y} fill="currentColor" rx="2"><title>{series.name} · {point.label}: {point.value}</title></rect></g>) : <>{block.type === 'area_chart' && <polygon points={area} fill="currentColor" opacity=".12" />}<polyline points={coordinates} stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinejoin="round" />{pts.map(point => <circle key={point.label} cx={point.x} cy={point.y} r="3" fill="currentColor" tabIndex={0}><title>{series.name} · {point.label}: {point.value}</title></circle>)}</>}
    </g>
  })}</svg></div><div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">{data.map((series, index) => <span key={series.name} className="inline-flex items-center gap-1.5"><i className="size-2 rounded-full" style={{ background: chartColors[index % chartColors.length] }} />{series.name}</span>)}</div><div className="flex justify-between gap-2 text-[10px] text-muted-foreground"><span>{all[0]?.label}</span><span>{all.at(-1)?.label}</span></div></Section>
}

export function ResourcePreview({ block, onSend }: VisualProps) {
  const l = useLabel()
  const client = useQueryClient()
  const mealRef = block.refs.find(ref => ref.kind === 'meal_plan')
  const trainingRef = block.refs.find(ref => ref.kind === 'training_plan')
  const shoppingRef = block.refs.find(ref => ref.kind === 'shopping_list')
  const mealPlan = useQuery({ queryKey: ['fitness', 'meal-plan', mealRef?.id], queryFn: () => api.fitness.mealPlan(mealRef!.id), enabled: !!mealRef })
  const trainingPlan = useQuery({ queryKey: ['fitness', 'training-plan', trainingRef?.id], queryFn: () => api.fitness.trainingPlan(trainingRef!.id), enabled: !!trainingRef })
  const shoppingList = useQuery({ queryKey: ['fitness', 'shopping-list-detail', shoppingRef?.id], queryFn: () => api.fitness.shoppingListDetail(shoppingRef!.id), enabled: !!shoppingRef })
  const toggleItem = useMutation({ mutationFn: ({ id, purchased }: { id: string; purchased: boolean }) => api.fitness.updateShoppingItem(id, { purchased }), onSuccess: () => { client.invalidateQueries({ queryKey: ['fitness', 'shopping-list-detail', shoppingRef?.id] }); client.invalidateQueries({ queryKey: ['fitness', 'shopping-list'] }) } })
  const path = block.type === 'meal_plan' || block.type === 'shopping_list' ? '/fitness?section=nutrition' : block.type === 'workout_plan' ? '/fitness?section=workouts' : block.type === 'document_preview' ? '/documents' : block.type === 'source_citation' ? '/documents' : '/fitness'
  return <Section title={block.title}><p className="text-sm whitespace-pre-wrap break-words">{block.text}</p>
    {block.type === 'meal_plan' && mealPlan.data && <div className="space-y-2">{mealPlan.data.meals.slice(0, 14).map(meal => <details key={meal.id} className="rounded-lg bg-secondary/50 px-3 py-2"><summary className="cursor-pointer text-sm font-medium">{meal.planned_date} · {meal.title || meal.meal_type}</summary><ul className="mt-2 space-y-1 text-xs">{meal.items.map(item => <li key={item.id}>{item.food_name} · {item.quantity_g} g · {Math.round(item.calories)} kcal</li>)}</ul></details>)}</div>}
    {block.type === 'workout_plan' && trainingPlan.data && <div className="space-y-2">{trainingPlan.data.sessions.slice(0, 20).map(session => <details key={session.id} className="rounded-lg bg-secondary/50 px-3 py-2"><summary className="cursor-pointer text-sm font-medium">{l('Semana', 'Week')} {session.week_number} · {session.title} · {session.estimated_minutes} min</summary><ol className="mt-2 space-y-1 text-xs">{session.exercises.map(exercise => <li key={exercise.id}>{exercise.name} · {exercise.target_sets} × {exercise.rep_min}–{exercise.rep_max}</li>)}</ol>{session.scheduled_start_time && <p className="mt-2 text-xs text-muted-foreground">{new Date(session.scheduled_start_time).toLocaleString()}</p>}</details>)}</div>}
    {block.type === 'shopping_list' && shoppingList.data && <ul className="space-y-1">{shoppingList.data.items.slice(0, 30).map(item => <li key={item.id} className="flex min-h-10 items-center gap-2 rounded-lg bg-secondary/50 px-3 py-1.5"><input type="checkbox" aria-label={`${l('Comprado', 'Purchased')}: ${item.food_name}`} checked={item.purchased} disabled={toggleItem.isPending} onChange={event => toggleItem.mutate({ id: item.id, purchased: event.target.checked })} className="size-4 accent-accent" /><span className={`min-w-0 flex-1 text-sm ${item.purchased ? 'text-muted-foreground line-through' : ''}`}>{item.food_name}</span>{item.quantity_g != null && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{item.quantity_g} g</span>}</li>)}</ul>}
    {block.type === 'shopping_list' && toggleItem.isError && <p role="alert" className="text-xs text-destructive">{l('Não foi possível atualizar o item.', 'Could not update item.')}</p>}
    {block.items.length > 0 && <ul className="space-y-1.5 text-sm">{block.items.map((item, index) => <li key={`${index}-${item}`} className="rounded-lg bg-secondary/60 px-3 py-2">{item}</li>)}</ul>}{block.refs.length > 0 && !mealRef && !trainingRef && !shoppingRef && <EntityList block={{ ...block, type: 'task_list' }} chat="" onSend={onSend} />}{block.type === 'quick_actions' && block.items.map(item => <Button key={item} variant="outline" size="sm" className="mr-2 mb-1" onClick={() => onSend(item)}>{item}</Button>)}<Link to={path} className="inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-medium text-accent hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">{l('Abrir no Lumio', 'Open in Lumio')}</Link></Section>
}

export function KPI({ block }: VisualProps) {
  const l = useLabel()
  return <Section title={block.title || l('Resumo', 'Summary')}><p className="text-xs text-muted-foreground">{block.text}</p><div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{(block.kpis ?? []).map(item => <div key={item.label} className="min-w-0 rounded-lg bg-secondary/60 p-2"><p className="text-[10px] text-muted-foreground">{item.label}</p><strong className="text-lg tabular-nums">{Number(item.value.toFixed(1))}</strong><span className="ml-1 text-[10px] text-muted-foreground">{item.unit}</span></div>)}</div></Section>
}

export function AvailableSlots({ block, onSend }: VisualProps) {
  const l = useLabel()
  return <Section title={block.title || l('Horários disponíveis', 'Available times')}><p className="text-xs text-muted-foreground">{block.text}</p><div className="space-y-1.5">{(block.slot_options ?? []).map(slot => {
    const start = new Date(slot.start_time)
    const end = new Date(slot.end_time)
    const formatter = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: slot.timezone })
    return <Button key={slot.start_time} type="button" variant="outline" className="h-auto min-h-11 w-full justify-between gap-3 whitespace-normal py-2 text-left" onClick={() => onSend(`${l('Agenda um treino para', 'Schedule a workout for')} ${slot.start_time} ${l('na zona horária', 'in timezone')} ${slot.timezone}`)}><span>{formatter.format(start)} – {new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', timeZone: slot.timezone }).format(end)}</span><span className="shrink-0 text-xs text-accent">{l('Escolher', 'Choose')}</span></Button>
  })}</div></Section>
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
