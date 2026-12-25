import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, ArrowUpRight, Inbox as InboxIcon, LoaderCircle, Mail, Paperclip, Search, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api, type GmailEmail } from '@/lib/api'
import { useAIPanelStore } from '@/store/ai-panel'
import { useLang } from '@/hooks/useUser'
import { localeOf } from '@/i18n'

type SearchResult = Awaited<ReturnType<typeof api.gmail.search>>
type Mailbox = 'inbox' | 'unread' | 'all'

const queryFor = (mailbox: Mailbox, search: string) => {
  const base = mailbox === 'unread' ? 'in:inbox is:unread' : mailbox === 'all' ? 'in:anywhere -in:trash -in:spam' : 'in:inbox'
  return search.trim() ? `${base} ${search.trim()}` : base
}

const askPrompt = (email: GmailEmail, lang: 'pt' | 'en') => lang === 'pt'
  ? `Ajuda-me com este email do Gmail: "${email.subject}" de ${email.sender}${email.date ? `, recebido em ${email.date}` : ''}. Resume-o e diz-me o que devo saber.`
  : `Help me with this Gmail email: "${email.subject}" from ${email.sender}${email.date ? `, received ${email.date}` : ''}. Summarize it and tell me what I should know.`

function displayDate(value: string, locale: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })
}

export function Inbox() {
  const lang = useLang()
  const locale = localeOf(lang)
  const reduceMotion = useReducedMotion()
  const askLumio = useAIPanelStore(state => state.askLumio)
  const [mailbox, setMailbox] = useState<Mailbox>('inbox')
  const [searchText, setSearchText] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [moreThreads, setMoreThreads] = useState<SearchResult['threads']>([])
  const [nextPageToken, setNextPageToken] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadMoreFailed, setLoadMoreFailed] = useState(false)
  const labels = lang === 'pt'
    ? { title: 'Emails', subtitle: 'A tua caixa de entrada, ligada ao Gmail.', inbox: 'Caixa de entrada', unread: 'Não lidos', all: 'Todos', search: 'Pesquisar emails', ask: 'Perguntar ao Lumio', loading: 'A carregar emails…', empty: 'Não encontrámos emails nesta vista.', connect: 'Ligar Gmail', connectText: 'Liga o Gmail em Aplicações conectadas para consultar a tua caixa de entrada.', error: 'Não foi possível carregar os emails.', retry: 'Tentar novamente', loadMore: 'Carregar mais', back: 'Voltar à caixa de entrada', noSubject: '(sem assunto)', noBody: 'Este email não tem texto disponível.', attachments: 'Anexos', openGmail: 'Abrir no Gmail', messages: 'mensagens', settings: 'Abrir Aplicações conectadas', to: 'Para', cc: 'Cc' }
    : { title: 'Emails', subtitle: 'Your inbox, connected to Gmail.', inbox: 'Inbox', unread: 'Unread', all: 'All mail', search: 'Search emails', ask: 'Ask Lumio', loading: 'Loading emails…', empty: 'No emails found in this view.', connect: 'Connect Gmail', connectText: 'Connect Gmail in Connected Apps to view your inbox.', error: 'Could not load emails.', retry: 'Try again', loadMore: 'Load more', back: 'Back to inbox', noSubject: '(no subject)', noBody: 'This email has no text available.', attachments: 'Attachments', openGmail: 'Open in Gmail', messages: 'messages', settings: 'Open Connected Apps', to: 'To', cc: 'Cc' }

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchText), 250)
    return () => window.clearTimeout(timer)
  }, [searchText])

  const query = useMemo(() => queryFor(mailbox, debouncedSearch), [mailbox, debouncedSearch])
  const status = useQuery({ queryKey: ['gmail', 'status'], queryFn: api.gmail.status, staleTime: 300_000 })
  const results = useQuery({ queryKey: ['gmail', 'inbox', mailbox, debouncedSearch], queryFn: () => api.gmail.search(query, 10), enabled: !!status.data?.connected, staleTime: 60_000, refetchOnWindowFocus: false })
  const threads = results.data?.threads ?? []
  const visibleThreads = [...threads, ...moreThreads]
  const selectedSummary = visibleThreads.find(thread => thread.thread_id === selectedId)?.email
  const detail = useQuery({ queryKey: ['gmail', 'thread', selectedId], queryFn: () => api.gmail.thread(selectedId!, true), enabled: !!selectedId, staleTime: 60_000, refetchOnWindowFocus: false })

  useEffect(() => {
    setMoreThreads([])
    setNextPageToken(null)
    setSelectedId(null)
  }, [mailbox, debouncedSearch])

  useEffect(() => {
    setMoreThreads([])
    setNextPageToken(results.data?.next_page_token ?? null)
  }, [results.data])

  const loadMore = async () => {
    if (!nextPageToken || loadingMore) return
    setLoadingMore(true)
    setLoadMoreFailed(false)
    try {
      const page = await api.gmail.search(query, 10, nextPageToken)
      setMoreThreads(old => [...old, ...page.threads.filter(item => !threads.some(first => first.thread_id === item.thread_id) && !old.some(existing => existing.thread_id === item.thread_id))])
      setNextPageToken(page.next_page_token)
    } catch { setLoadMoreFailed(true) } finally { setLoadingMore(false) }
  }

  const ask = (email: GmailEmail) => askLumio(askPrompt(email, lang))
  const selectedThread = detail.data

  return (
    <div className="mx-auto flex h-full min-h-0 max-w-7xl flex-col">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-semibold tracking-tight">{labels.title}</h1><p className="mt-1 text-sm text-muted-foreground">{labels.subtitle}</p></div>
        <Link to="/settings#connected-apps" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border px-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"><Mail className="size-4 text-red-500" />{labels.settings}</Link>
      </header>

      {status.isError ? <section className="grid min-h-72 place-content-center rounded-2xl border border-border/50 bg-card px-5 text-center"><p role="alert" className="text-sm text-destructive">{labels.error}</p><button type="button" className="mx-auto mt-3 min-h-9 rounded-lg px-3 text-sm text-accent hover:bg-accent/5" onClick={() => void status.refetch()}>{labels.retry}</button></section> : !status.isLoading && !status.data?.connected ? (
        <section className="grid min-h-72 place-content-center rounded-2xl border border-border/50 bg-card px-5 text-center">
          <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-red-500/10 text-red-600"><Mail className="size-6" /></div>
          <h2 className="mt-4 text-lg font-semibold">{labels.connect}</h2><p className="mt-2 max-w-md text-sm text-muted-foreground">{labels.connectText}</p>
          <Link to="/settings#connected-apps" className="mx-auto mt-4 inline-flex min-h-10 items-center rounded-xl bg-accent px-4 text-sm font-medium text-accent-foreground">{labels.settings}</Link>
        </section>
      ) : status.isLoading ? <div role="status" className="grid min-h-72 place-items-center rounded-2xl border border-border/50 bg-card text-sm text-muted-foreground"><LoaderCircle className="mr-2 inline size-4 animate-spin" />{labels.loading}</div> : (
        <div className="flex min-h-0 flex-1 overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm">
          <section aria-label={labels.inbox} className={`${selectedId ? 'hidden md:flex' : 'flex'} min-h-0 w-full flex-col md:w-[42%] md:border-r md:border-border/60`}>
            <div className="border-b border-border/50 p-3 sm:p-4">
              <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><input aria-label={labels.search} value={searchText} onChange={event => setSearchText(event.target.value)} placeholder={labels.search} className="h-10 w-full rounded-xl border border-input bg-background pl-9 pr-3 text-sm outline-none transition-shadow focus:ring-2 focus:ring-ring/40" /></div>
              <div className="mt-3 flex gap-1" role="tablist" aria-label={lang === 'pt' ? 'Pastas de email' : 'Email folders'}>
                {(['inbox', 'unread', 'all'] as const).map(item => <button key={item} role="tab" aria-selected={mailbox === item} onClick={() => setMailbox(item)} className={`min-h-9 rounded-lg px-3 text-xs font-medium transition-colors ${mailbox === item ? 'bg-accent/10 text-accent' : 'text-muted-foreground hover:bg-muted'}`}>{labels[item]}</button>)}
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {results.isLoading ? <div role="status" className="p-5 text-sm text-muted-foreground"><LoaderCircle className="mr-2 inline size-4 animate-spin" />{labels.loading}</div>
                : results.isError ? <div className="p-5 text-sm"><p role="alert" className="text-destructive">{labels.error}</p><button type="button" className="mt-2 text-accent" onClick={() => void results.refetch()}>{labels.retry}</button></div>
                  : visibleThreads.length === 0 ? <div className="grid min-h-52 place-items-center px-5 text-center"><div><InboxIcon className="mx-auto size-8 text-muted-foreground/50" /><p className="mt-3 text-sm text-muted-foreground">{labels.empty}</p></div></div>
                    : <div className="divide-y divide-border/50">{visibleThreads.map(thread => {
                      const email = thread.email
                      const active = selectedId === thread.thread_id
                      return <article key={thread.thread_id} onClick={() => setSelectedId(thread.thread_id)} className={`group relative cursor-pointer px-3 py-3 transition-colors hover:bg-muted/50 focus-within:bg-muted/50 sm:px-4 ${active ? 'bg-accent/5' : ''}`}>
                        <div className="flex min-w-0 items-start gap-2.5"><span className={`mt-1.5 size-2 shrink-0 rounded-full ${email.is_unread ? 'bg-accent' : 'bg-transparent'}`} /><div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><p className={`truncate text-sm ${email.is_unread ? 'font-semibold' : 'font-medium'}`}>{email.sender || labels.noSubject}</p><time className="shrink-0 text-[11px] text-muted-foreground">{displayDate(email.date, locale)}</time></div><p className={`mt-1 truncate text-sm ${email.is_unread ? 'font-semibold' : ''}`}>{email.subject || labels.noSubject}</p><p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{email.snippet}</p><div className="mt-2 flex items-center justify-between gap-2"><span className="flex min-w-0 items-center gap-2 text-[11px] text-muted-foreground">{thread.message_count > 1 && <span>{thread.message_count} {labels.messages}</span>}{email.has_attachments && <Paperclip aria-label={labels.attachments} className="size-3.5" />}</span><button type="button" onClick={event => { event.stopPropagation(); ask(email) }} className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-accent opacity-100 transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"><Sparkles className="size-3.5" />{labels.ask}</button></div></div></div>
                      </article>
                    })}</div>}
              {nextPageToken && <div className="border-t border-border/50 p-3">{loadMoreFailed && <p role="alert" className="mb-1 text-center text-xs text-destructive">{labels.error}</p>}<button type="button" disabled={loadingMore} onClick={() => void loadMore()} className="flex min-h-9 w-full items-center justify-center rounded-lg text-sm font-medium text-accent transition-colors hover:bg-accent/5 disabled:opacity-50">{loadingMore && <LoaderCircle className="mr-2 size-4 animate-spin" />}{labels.loadMore}</button></div>}
            </div>
          </section>

          <AnimatePresence mode="wait">
            {selectedId && <motion.section key={selectedId} initial={reduceMotion ? false : { opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={reduceMotion ? {} : { opacity: 0, x: 8 }} transition={{ duration: 0.18 }} aria-label={lang === 'pt' ? 'Email aberto' : 'Opened email'} className="flex min-h-0 w-full flex-col md:flex-1">
              <div className="flex min-h-14 items-center justify-between gap-2 border-b border-border/50 px-3 sm:px-5"><button type="button" onClick={() => setSelectedId(null)} className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:hidden"><ArrowLeft className="size-4" />{labels.back}</button><div className="hidden min-w-0 flex-1 md:block"><p className="truncate text-xs text-muted-foreground">{selectedSummary?.sender}</p></div><div className="flex items-center gap-1"><button type="button" onClick={() => selectedSummary && ask(selectedSummary)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-medium text-accent-foreground transition-transform hover:opacity-90 active:scale-[0.98]"><Sparkles className="size-3.5" />{labels.ask}</button>{selectedThread?.view_url && <a href={selectedThread.view_url} target="_blank" rel="noreferrer" className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted" aria-label={labels.openGmail}><ArrowUpRight className="size-4" /></a>}</div></div>
              <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
                {detail.isLoading ? <p role="status" className="text-sm text-muted-foreground"><LoaderCircle className="mr-2 inline size-4 animate-spin" />{labels.loading}</p> : detail.isError ? <div><p role="alert" className="text-sm text-destructive">{labels.error}</p><button type="button" className="mt-2 text-sm text-accent" onClick={() => void detail.refetch()}>{labels.retry}</button></div> : selectedThread?.messages.map((message, index) => <article key={message.id} className={`${index > 0 ? 'mt-5 border-t border-border/50 pt-5' : ''}`}><h2 className="text-xl font-semibold tracking-tight">{message.subject || labels.noSubject}</h2><div className="mt-4 flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="text-sm font-medium">{message.sender}</p><p className="mt-1 text-xs text-muted-foreground">{displayDate(message.date, locale)}</p>{message.to_recipients?.length ? <p className="mt-1 text-xs text-muted-foreground">{labels.to}: {message.to_recipients.join(', ')}</p> : null}{message.cc_recipients?.length ? <p className="mt-1 text-xs text-muted-foreground">{labels.cc}: {message.cc_recipients.join(', ')}</p> : null}</div>{message.has_attachments && <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Paperclip className="size-3.5" />{labels.attachments}</span>}</div><div className="mt-6 whitespace-pre-wrap break-words text-sm leading-7 text-foreground">{message.body?.trim() || message.snippet || labels.noBody}</div>{message.attachments && message.attachments.length > 0 && <div className="mt-6"><p className="mb-2 text-xs font-medium text-muted-foreground">{labels.attachments}</p><div className="flex flex-wrap gap-2">{message.attachments.map((file, i) => <span key={`${file.filename}-${i}`} className="inline-flex max-w-full items-center gap-2 rounded-xl border border-border/60 bg-muted/40 px-3 py-2 text-xs"><Paperclip className="size-3.5 shrink-0 text-muted-foreground" /><span className="truncate">{file.filename || file.mime_type}</span></span>)}</div></div>}</article>)}
              </div>
            </motion.section>}
          </AnimatePresence>
          {!selectedId && <div className="hidden flex-1 flex-col items-center justify-center text-center text-muted-foreground md:flex"><Mail className="size-10 opacity-30" /><p className="mt-3 text-sm">{lang === 'pt' ? 'Seleciona um email para o abrir.' : 'Select an email to open it.'}</p></div>}
        </div>
      )}
    </div>
  )
}
