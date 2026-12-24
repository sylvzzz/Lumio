import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { useLabel } from './labels'

export function ContextIndicator({ session, messageCount }: { session: string | null; messageCount: number }) {
  const l = useLabel()
  const client = useQueryClient()
  const context = useQuery({ queryKey: ['chat-context', session, messageCount], queryFn: () => api.chat.context(session!), enabled: !!session })
  const summarize = useMutation({ mutationFn: () => api.chat.summarize(session!), retry: 1, onSuccess: () => client.invalidateQueries({ queryKey: ['chat-context', session] }) })
  if (!session) return null
  const limit = context.data?.context_limit ?? 8192
  const estimated = context.data?.estimated_tokens ?? 1
  const utilization = context.data?.utilization ?? 0
  const compacted = (context.data?.summary_through_index ?? -1) >= 0
  return <div className="px-4 pt-1.5 flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
    <div tabIndex={0} className="flex min-w-0 items-center gap-1.5 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" title={`${l('Estimativa do histórico da conversa', 'Estimated conversation history usage')}: ${estimated.toLocaleString()} / ${limit.toLocaleString()} tokens. ${l('É uma estimativa, não utilização reportada pelo fornecedor.', 'This is an estimate, not provider-reported usage.')}`}>
      <svg aria-hidden="true" viewBox="0 0 20 20" className="size-3.5 shrink-0 -rotate-90"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeOpacity=".18" strokeWidth="2.5"/><circle cx="10" cy="10" r="8" fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeDasharray={`${Math.max(0, Math.min(1, utilization)) * 50.27} 50.27`} strokeLinecap="round"/></svg>
      <span className="truncate">{context.isPending ? l('A estimar contexto', 'Estimating context') : `${Math.round(utilization * 100)}% ${l('contexto estimado', 'estimated context')}`}{compacted ? ` · ${l('histórico anterior resumido', 'older history summarized')}` : ''}</span>
    </div>
    <button type="button" disabled={summarize.isPending || messageCount < 2} onClick={() => summarize.mutate()} className="shrink-0 rounded px-2 py-1 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40" title={l('Resumir contexto; o histórico original é preservado', 'Summarize context; original messages remain')}>{summarize.isPending ? '…' : l('Resumir', 'Summarize')}</button>
    {summarize.isError && <span role="alert" className="text-[10px] text-destructive">{l('Não foi possível organizar a conversa.', 'Could not organize the conversation.')}</span>}
  </div>
}
