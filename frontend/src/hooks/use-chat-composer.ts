import { useState, useCallback, useMemo, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { create } from 'zustand'
import { api, type ChatMessage, type ChatSession, type SourceFile } from '@/lib/api'
import { useChatSessions } from '@/hooks/use-chat'
import { currentLang } from '@/hooks/useUser'
import { texts } from '@/i18n'

export interface LocalMessage extends ChatMessage {
  optimistic?: boolean
  files?: SourceFile[]
  streaming?: boolean
  status?: string
}

const useChatSelection = create<{ id: string | null; select: (id: string) => void }>(set => ({
  id: localStorage.getItem('lumio-chat-session'),
  select: id => { localStorage.setItem('lumio-chat-session', id); set({ id }) },
}))

export function useChatComposer() {
  const { data: sessions, isLoading, isError } = useChatSessions()
  const queryClient = useQueryClient()
  const selected = useChatSelection(s => s.id)
  const select = useChatSelection(s => s.select)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [pending, setPending] = useState<LocalMessage[]>([])
  const busy = useRef(false)
  const currentSession = sessions?.find(s => s.id === selected) ?? sessions?.[0]

  const messages = useMemo<LocalMessage[]>(() => [
    ...(currentSession?.messages ?? []),
    ...pending.filter(m => !m.session || m.session === currentSession?.id),
  ], [currentSession, pending])

  const ensureSession = useCallback(async () => {
    if (currentSession) { select(currentSession.id); return currentSession }
    const session = await api.chat.createSession(texts[currentLang()].newChat)
    queryClient.setQueryData<ChatSession[]>(['chat-sessions'], old => [session, ...(old ?? [])])
    select(session.id)
    return session
  }, [currentSession, queryClient, select])

  const handleSend = useCallback(async (override?: string) => {
    const content = (override ?? input).trim()
    if (!content || busy.current) return
    busy.current = true
    setSending(true)
    setInput('')
    const id = crypto.randomUUID()
    const created_at = new Date().toISOString()
    setPending([{ id, session: currentSession?.id ?? '', role: 'user', content, sources: [], created_at, optimistic: true }])
    try {
      const session = await ensureSession()
      const assistantId = crypto.randomUUID()
      const update = (patch: Partial<LocalMessage>) => setPending(old => old.map(m => m.id === assistantId ? { ...m, ...patch } : m))
      setPending(old => [...old.map(m => ({ ...m, session: session.id })), { id: assistantId, session: session.id, role: 'assistant', content: '', sources: [], created_at, streaming: true }])
      let complete = false
      let answer = ''
      let error = ''
      await api.chat.streamMessage(session.id, content, Intl.DateTimeFormat().resolvedOptions().timeZone, {
        onStatus: status => update({ status }),
        onSources: files => update({ files }),
        onDelta: delta => { answer += delta; update({ content: answer, status: undefined }) },
        onDone: response => {
          complete = true
          queryClient.setQueryData<ChatSession[]>(['chat-sessions'], old => old?.map(s => s.id === session.id ? { ...s, messages: [...s.messages, response.user, response.ai_response] } : s))
          setPending([])
        },
        onError: err => { error = err.message },
      })
      if (!complete) update({ streaming: false, status: undefined, content: error || texts[currentLang()].streamError })
    } catch {
      setPending(old => [...old.filter(m => m.role === 'user'), { id: crypto.randomUUID(), session: currentSession?.id ?? '', role: 'assistant', content: texts[currentLang()].sendError, sources: [], created_at }])
    } finally {
      busy.current = false
      setSending(false)
      await queryClient.invalidateQueries({ queryKey: ['chat-sessions'] })
    }
  }, [input, currentSession, ensureSession, queryClient])

  const handleNewChat = useCallback(async () => {
    if (busy.current) return
    const session = await api.chat.createSession(texts[currentLang()].newChat)
    queryClient.setQueryData<ChatSession[]>(['chat-sessions'], old => [session, ...(old ?? [])])
    setPending([])
    select(session.id)
    await queryClient.invalidateQueries({ queryKey: ['chat-sessions'] })
  }, [queryClient, select])

  return { input, setInput, sending, messages, isLoading, sessionsError: isError, currentSession, sessions, selectSession: select, handleSend, handleNewChat }
}
