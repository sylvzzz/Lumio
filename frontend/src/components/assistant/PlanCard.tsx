import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertCircle, CheckCircle2, Clock, Pencil, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { editableFields, type Action, type Draft, type Fields, type Plan } from '@/lib/assistant'
import { EntityPreview, FieldEditor } from './EntityFields'
import { CalendarPreview } from './CalendarPreview'
import { useAgentActions } from './use-agent-actions'
import { useLabel } from './labels'

function useActionLabels() {
  const l = useLabel()
  return {
    kind: { note: l('Nota', 'Note'), task: l('Tarefa', 'Task'), event: l('Evento', 'Event'), meal: l('Refeição', 'Meal'), meal_plan: l('Plano alimentar', 'Meal plan'), shopping_list: l('Lista de compras', 'Shopping list'), training_plan: l('Programa de treino', 'Training program'), nutrition_goals: l('Objetivos nutricionais', 'Nutrition targets'), fitness_profile: l('Perfil de fitness', 'Fitness profile'), workout_template: l('Modelo de treino', 'Workout template') },
    op: { create: l('Criar', 'Create'), update: l('Editar', 'Edit'), append: l('Acrescentar', 'Append'), delete: l('Eliminar', 'Delete'), undo: l('Desfazer', 'Undo') },
    status: { pending: l('A aguardar confirmação', 'Awaiting confirmation'), completed: l('Operação concluída', 'Operation completed'), partial: l('Operação parcialmente concluída', 'Partially completed'), failed: l('Operação falhou', 'Operation failed'), cancelled: l('Cancelada', 'Cancelled'), expired: l('Confirmação expirada', 'Confirmation expired') },
    errors: { entity_changed: l('A entidade foi alterada entretanto.', 'The entity has changed since the preview.'), calendar_changed: l('Os conflitos do calendário mudaram. Cria uma nova proposta.', 'Calendar conflicts changed. Prepare a new proposal.'), undo_unavailable: l('Já não é possível desfazer esta operação.', 'This operation can no longer be undone.'), not_approved: l('Não aprovada', 'Not approved'), dependency_failed: l('Dependência não concluída', 'Dependency not completed'), stale_proposal: l('A proposta mudou. Revê a versão atual.', 'The proposal changed. Review the current revision.') },
  }
}

function ActionTitle({ action }: { action: Action }) {
  const labels = useActionLabels()
  const value = action.after ?? action.before
  const title = value?.title ?? value?.content?.split('\n')[0] ?? (value?.food_name ? `${value.food_name} · ${value.quantity_g} g` : undefined)
  return <div className="min-w-0"><p className="text-[11px] text-muted-foreground">{labels.op[action.operation]} · {labels.kind[action.kind]}</p><p className="font-medium text-sm break-words">{title || labels.kind[action.kind]}</p></div>
}

function ActionDetails({ action }: { action: Action }) {
  const l = useLabel()
  const value = action.after ?? action.before
  return <div className="space-y-2">
    {value && <EntityPreview kind={action.kind} value={value} previous={action.after ? action.before : null} />}
    {action.kind === 'event' && action.after && <CalendarPreview date={action.after.start_time?.slice(0, 10)} proposed={action.after} />}
    {(action.conflicts.length > 0 || action.planned_conflicts.length > 0) && <div className="rounded-lg bg-destructive/8 p-2 text-xs space-y-1"><p className="flex items-center gap-1 font-medium text-destructive"><AlertCircle className="size-3.5" />{l('Possíveis conflitos', 'Possible conflicts')}</p>{action.conflicts.map(c => <p key={c.id}>{c.title} · {new Date(c.start_time).toLocaleString()} – {new Date(c.end_time).toLocaleString()}</p>)}{action.planned_conflicts.map((title, i) => <p key={i}>{title} ({l('ação proposta', 'proposed action')})</p>)}</div>}
  </div>
}

function PendingPlan({ plan }: { plan: Plan }) {
  const l = useLabel()
  const labels = useActionLabels()
  const dispatcher = useAgentActions()
  const [approved, setApproved] = useState(() => new Set(plan.actions.map(a => a.id)))
  const [editing, setEditing] = useState(false)
  const [values, setValues] = useState(() => plan.actions.map(a => a.after ?? {}))
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const lock = useRef(false)
  const undo = plan.actions.some(a => a.operation === 'undo')
  async function run(operation: () => Promise<Plan>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setStatus('')
    setError('')
    try { await operation() }
    catch (e) { setError(labels.errors[(e as Error).message as keyof typeof labels.errors] ?? l('Não foi possível concluir o pedido. Verifica os dados e tenta novamente.', 'Could not complete the request. Check the details and try again.')) }
    finally { lock.current = false; setBusy(false) }
  }
  function toggle(id: string) {
    setApproved(old => { const next = new Set(old); if (next.has(id)) next.delete(id); else next.add(id); return next })
  }
  function edit() { setValues(plan.actions.map(a => a.after ?? {})); setEditing(true) }
  function updateValue(index: number, fields: Fields) { setValues(old => old.map((v, i) => i === index ? fields : v)) }
  function save() {
    const drafts: Draft[] = plan.actions.map((action, i) => ({ kind: action.kind, operation: action.operation === 'append' ? 'update' : action.operation as Draft['operation'], entity_id: action.entity_id, fields: action.after ? editableFields(action.kind, values[i]) : {}, depends_on: action.depends_on.map(id => plan.actions.findIndex(a => a.id === id)) }))
    void run(() => dispatcher.revise(plan, drafts))
  }
  const missingDependency = plan.actions.some(a => approved.has(a.id) && a.depends_on.some(id => !approved.has(id)))
  return <section className="space-y-3 rounded-xl border border-border/60 p-3 bg-card text-left" aria-label={labels.status.pending}>
    <div className="flex items-center gap-2 text-sm font-semibold"><Clock className="size-4 text-accent" />{labels.status.pending}</div>
    <p className="text-xs text-muted-foreground">{l('Revê os dados e seleciona as ações a executar.', 'Review the details and select the actions to execute.')}</p>
    {plan.actions.map((action, i) => <div key={action.id} className="rounded-lg bg-secondary/40 p-2.5 space-y-2 min-w-0">
      <label className="flex items-start gap-2"><input type="checkbox" aria-label={l('Aprovar ação', 'Approve action') + ` ${i + 1}`} className="accent-accent size-4 mt-1 shrink-0" checked={approved.has(action.id)} disabled={editing || busy} onChange={() => toggle(action.id)} /><ActionTitle action={action} /></label>
      {action.depends_on.length > 0 && <p className="text-xs text-muted-foreground">{l('Depende de', 'Depends on')} {action.depends_on.map(id => plan.actions.findIndex(a => a.id === id) + 1).join(', ')}</p>}
      {editing && action.after ? <FieldEditor kind={action.kind} value={values[i]} onChange={v => updateValue(i, v)} /> : <details open={plan.actions.length <= 3}><summary className="cursor-pointer text-xs text-accent">{l('Ver alterações', 'View changes')}</summary><div className="mt-2"><ActionDetails action={action} /></div></details>}
    </div>)}
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    {missingDependency && <p role="status" className="text-xs text-destructive">{l('Seleciona também as dependências das ações aprovadas.', 'Select the dependencies of approved actions as well.')}</p>}
    <div className="flex flex-wrap gap-2">
      {editing ? <><Button disabled={busy} onClick={save} className="bg-accent text-accent-foreground min-h-9">{busy ? l('A guardar…', 'Saving…') : l('Rever nova proposta', 'Review updated proposal')}</Button><Button disabled={busy} variant="ghost" onClick={() => setEditing(false)}>{l('Descartar edição', 'Discard edits')}</Button></> : <>
        <Button className="bg-accent text-accent-foreground min-h-9" disabled={busy || !approved.size || missingDependency} onClick={() => void run(() => dispatcher.decide(plan, 'confirm', [...approved], setStatus))}>{busy ? l('A processar…', 'Processing…') : `${l('Confirmar', 'Confirm')} (${approved.size})`}</Button>
        {!undo && plan.actions.some(a => a.after) && <Button variant="outline" disabled={busy} onClick={edit}><Pencil className="size-3.5" />{l('Editar', 'Edit')}</Button>}
        <Button variant="ghost" disabled={busy} onClick={() => void run(() => dispatcher.decide(plan, 'cancel', []))}>{l('Cancelar', 'Cancel')}</Button>
      </>}
    </div>
    <p role="status" className="text-[11px] text-muted-foreground">{busy ? status || l('A processar o pedido no workspace…', 'Processing your request in the workspace…') : `${l('Válida até', 'Valid until')} ${new Date(plan.expires_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}</p>
  </section>
}

function ResultPlan({ plan, showResults }: { plan: Plan; showResults: boolean }) {
  const l = useLabel()
  const labels = useActionLabels()
  const dispatcher = useAgentActions()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')
  const ids = useRef<Record<string, string>>({})
  async function undo(action: Action) {
    if (busy) return
    setBusy(action.id); setError('')
    try {
      ids.current[action.id] ??= crypto.randomUUID()
      await dispatcher.undo(plan.id, action.id, ids.current[action.id])
    } catch (e) { setError(labels.errors[(e as Error).message as keyof typeof labels.errors] ?? l('Não foi possível preparar a reversão.', 'Could not prepare the reversal.')) }
    finally { setBusy(null) }
  }
  return <section className="rounded-xl border border-border/50 p-3 space-y-2 text-left">
    <p role="status" className="flex items-center gap-2 text-sm font-medium">{plan.status === 'completed' ? <CheckCircle2 className="size-4 text-accent" /> : <Clock className="size-4 text-muted-foreground" />}{labels.status[plan.status]}</p>
    {showResults && plan.results.map(action => <div key={action.id} className="border-t border-border/40 pt-2 space-y-1">
      <ActionTitle action={action} />
      <p className={action.status === 'failed' ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>{action.status === 'success' ? l('Concluída', 'Completed') : action.status === 'failed' ? l('Falhou', 'Failed') : l('Não executada', 'Skipped')}{action.error && ` · ${labels.errors[action.error as keyof typeof labels.errors] ?? l('Não foi possível executar.', 'Could not execute.')}`}</p>
      {action.status === 'success' && !action.undo_of && !action.undone_by && <Button variant="ghost" disabled={!!busy} onClick={() => void undo(action)}><Undo2 className="size-3.5" />{busy === action.id ? l('A preparar…', 'Preparing…') : l('Desfazer', 'Undo')}</Button>}
      {action.undone_by && <p className="text-xs text-muted-foreground">{l('Operação desfeita', 'Operation undone')}</p>}
    </div>)}
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
  </section>
}

export function PlanCard({ planId, result }: { planId: string; result: boolean }) {
  const l = useLabel()
  const query = useQuery({ queryKey: ['agent-plan', planId], queryFn: () => api.agent.plan(planId), refetchInterval: q => q.state.data?.status === 'pending' ? 10000 : false, retry: 1 })
  if (query.isPending) return <p role="status" className="text-xs text-muted-foreground">{l('A carregar proposta…', 'Loading proposal…')}</p>
  if (!query.data || query.isError) return <p role="alert" className="text-xs text-muted-foreground">{l('Proposta indisponível.', 'Proposal unavailable.')}</p>
  const plan = query.data
  return plan.status === 'pending' ? <PendingPlan key={`${plan.id}:${plan.revision}`} plan={plan} /> : <ResultPlan plan={plan} showResults={result} />
}
