import type { ComponentType } from 'react'
import { Markdown } from '@/components/Markdown'
import { TypingDots } from '@/components/TypingDots'
import type { LocalMessage } from '@/hooks/use-chat-composer'
import { parseBlocks, type VisualType } from '@/lib/assistant'
import { PlanCard } from './PlanCard'
import { AvailableSlots, CalendarBlock, Chart, DataChart, EmailReply, GmailResults, EntityList, Form, Information, KPI, NutritionSummary, Planning, ResourcePreview, Table, type VisualProps } from './Visuals'
import { useLabel } from './labels'

const registry: Record<VisualType, ComponentType<VisualProps>> = {
  text: Information, info_card: Information, note_card: EntityList, task_card: EntityList,
  task_list: EntityList, checklist: props => props.block.refs.length ? <EntityList {...props} /> : <Planning {...props} />,
  event_card: EntityList, calendar_view: CalendarBlock, agenda_view: EntityList, available_slots: AvailableSlots,
  bar_chart: DataChart, line_chart: DataChart, area_chart: DataChart, pie_chart: DataChart, donut_chart: DataChart, progress: Chart,
  diagram: Planning, timeline: Planning, data_table: Table, comparison_table: Table, form: Form, nutrition_summary: NutritionSummary,
  workout_plan: ResourcePreview, meal_plan: ResourcePreview, shopping_list: ResourcePreview, kpi_card: KPI,
  note_preview: EntityList, document_preview: ResourcePreview, source_citation: ResourcePreview, quick_actions: Planning,
  gmail_results: GmailResults, gmail_thread: GmailResults, email_reply: EmailReply, connect_gmail: GmailResults,
}

export function GenerativeMessage({ message, onSend, reduceMotion }: { message: LocalMessage; onSend: (text: string) => void; reduceMotion: boolean }) {
  const l = useLabel()
  const blocks = parseBlocks(message.structured)
  return <div className="min-w-0 space-y-3">
    {message.streaming && message.status && <p role="status" className="text-xs text-muted-foreground">{message.status}</p>}
    {message.streaming && !message.content && !message.status ? <TypingDots reduceMotion={reduceMotion} /> : message.content && <Markdown streaming={!!message.streaming}>{message.content}</Markdown>}
    {blocks.map((block, i) => {
      if (!block) return <p key={i} className="text-xs text-muted-foreground">{l('Este componente não está disponível nesta versão.', 'This component is unavailable in this version.')}</p>
      if ('plan_id' in block) return <PlanCard key={i} planId={block.plan_id} result={block.type === 'action_result'} />
      const Renderer = registry[block.type]
      return <Renderer key={i} block={block} chat={message.session} onSend={onSend} />
    })}
  </div>
}
