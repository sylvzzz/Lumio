import { useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { Draft, Plan } from '@/lib/assistant'

export function useAgentActions() {
  const query = useQueryClient()
  async function refresh(plan?: Plan) {
    if (plan) query.setQueryData(['agent-plan', plan.id], plan)
    await Promise.all(['chat-sessions', 'notes', 'tasks', 'calendar-events', 'agent-plan', 'fitness', 'fitness-profile'].map(key => query.invalidateQueries({ queryKey: [key] })))
  }
  async function perform(operation: () => Promise<Plan>) {
    try {
      const plan = await operation()
      await refresh(plan)
      return plan
    } catch (error) {
      await refresh()
      throw error
    }
  }
  return {
    propose: (chat: string, request: string, draft: Draft) => perform(() => api.agent.propose(chat, request, draft)),
    revise: (plan: Plan, drafts: Draft[]) => perform(() => api.agent.revise(plan.id, plan.revision, drafts)),
    decide: (plan: Plan, decision: 'confirm' | 'cancel', approved: string[], onStatus?: (text: string) => void) => perform(() => api.agent.decide(plan.id, plan.revision, decision, approved, onStatus)),
    undo: (plan: string, action: string, request: string) => perform(() => api.agent.undo(plan, action, request)),
  }
}
