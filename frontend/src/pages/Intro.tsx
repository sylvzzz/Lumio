import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { useLang, useT } from '@/hooks/useUser'
import { faqItems } from '@/i18n'
import { Bot, FileText, StickyNote, Calendar, Mail, Brain, ArrowRight, Moon, Sun, Home, CheckSquare, Search, Send, User, Activity, Sparkles } from 'lucide-react'

interface IntroProps {
  onContinue: () => void
}

function ThemeToggle() {
  const t = useT()
  const [dark, setDark] = useState(() => {
    if (typeof document === 'undefined') return false
    const stored = localStorage.getItem('theme')
    if (stored) return stored === 'dark'
    return document.documentElement.classList.contains('dark')
  })

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  }, [dark])

  return (
    <button
      onClick={() => setDark(!dark)}
      className="absolute top-[max(1.5rem,env(safe-area-inset-top))] right-[max(1.5rem,env(safe-area-inset-right))] h-11 w-11 sm:h-10 sm:w-10 rounded-xl bg-card border border-border flex items-center justify-center hover:bg-accent/5 transition-colors z-10"
      aria-label={dark ? t.lightTheme : t.darkTheme}
    >
      {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  )
}

export function Intro({ onContinue }: IntroProps) {
  const t = useT()
  const lang = useLang()

  const features = [
    { icon: Brain, title: t.featureAI, description: t.featureAIDesc },
    { icon: FileText, title: t.featureDocs, description: t.featureDocsDesc },
    { icon: StickyNote, title: t.featureNotes, description: t.featureNotesDesc },
    { icon: Calendar, title: t.featureCalendar, description: t.featureCalendarDesc },
    { icon: Mail, title: t.featureEmails, description: t.featureEmailsDesc },
    { icon: Activity, title: t.featureFitness, description: t.featureFitnessDesc },
    { icon: Sparkles, title: t.featureAgentic, description: t.featureAgenticDesc },
    { icon: Bot, title: t.featureChat, description: t.featureChatDesc },
  ]

  const quickLinks = [
    { name: t.navNotes, icon: StickyNote, color: 'text-accent' },
    { name: t.navDocuments, icon: FileText, color: 'text-red-500' },
    { name: t.navCalendar, icon: Calendar, color: 'text-orange-500' },
    { name: t.navEmails, icon: Mail, color: 'text-red-500' },
    { name: t.navTasks, icon: CheckSquare, color: 'text-green-500' },
    { name: t.featureFitness, icon: Activity, color: 'text-accent' },
  ]

  const mockNotes = [
    { id: 1, content: t.introMockNote1 },
    { id: 2, content: t.introMockNote2 },
  ]

  const mockEvents = [
    { id: 1, title: t.introMockEvent1, time: '14:00' },
    { id: 2, title: t.introMockEvent2, time: '16:30' },
  ]

  const mockSidebar = [
    { icon: Home, label: t.navHome, active: true },
    { icon: Calendar, label: t.navCalendar },
    { icon: StickyNote, label: t.navNotes },
    { icon: FileText, label: t.navDocuments },
    { icon: Mail, label: t.navEmails },
    { icon: CheckSquare, label: t.navTasks },
    { icon: Activity, label: t.navFitness },
    { icon: Bot, label: t.navLumio },
  ]

  return (
    <div className="min-h-dvh bg-canvas relative overflow-hidden">
      <ThemeToggle />

      <div className="absolute inset-0 bg-gradient-to-br from-accent/5 via-transparent to-accent/5" />

      <div className="relative max-w-7xl mx-auto px-4 py-10 sm:px-6 sm:py-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="text-center mb-12"
        >
          <div className="flex items-center justify-center gap-3 mb-6">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-accent flex items-center justify-center">
              <Bot className="w-6 h-6 sm:w-7 sm:h-7 text-white" />
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight">Lumio</h1>
          </div>
          <p className="text-lg sm:text-xl text-muted-foreground max-w-2xl mx-auto mb-8 px-2">
            {t.introTagline}
          </p>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onContinue}
            className="inline-flex items-center gap-2 px-6 sm:px-8 py-3 min-h-11 bg-accent text-white rounded-xl text-base sm:text-lg font-medium hover:bg-accent/90 transition-colors shadow-lg shadow-accent/20"
          >
            {t.getStarted}
            <ArrowRight className="w-5 h-5" />
          </motion.button>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.3 }}
          className="hidden md:block mb-16"
        >
          <div className="relative mx-auto max-w-7xl">
            <div className="absolute -inset-4 bg-gradient-to-r from-accent/20 to-blue-500/20 rounded-3xl blur-2xl opacity-50" />
            <div className="relative bg-canvas rounded-2xl overflow-hidden shadow-2xl border border-border">
              <div className="flex h-[650px]">
                <div className="w-[260px] border-r border-border/50 bg-sidebar p-4">
                  <div className="flex items-center gap-2.5 mb-8 px-2">
                    <div className="w-8 h-8 rounded-xl bg-accent flex items-center justify-center">
                      <Bot className="w-4 h-4 text-white" />
                    </div>
                    <span className="font-semibold">Lumio</span>
                  </div>
                  <div className="space-y-1">
                    {mockSidebar.map((item) => (
                      <div
                        key={item.label}
                        className={`flex items-center gap-3 px-3 py-2 rounded-xl text-sm ${
                          item.active ? 'bg-accent/10 text-accent' : 'text-muted-foreground'
                        }`}
                      >
                        <item.icon className="w-4 h-4" strokeWidth={1.5} />
                        <span>{item.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex-1 p-10 overflow-hidden">
                  <div className="flex items-center justify-between mb-8">
                    <div>
                      <h1 className="text-3xl font-semibold tracking-tight">{t.introMorning}</h1>
                      <p className="text-sm text-muted-foreground mt-1">{t.introReady}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="relative w-56 h-9 bg-card rounded-xl border border-border/50 flex items-center px-3">
                        <Search className="w-4 h-4 text-muted-foreground mr-2" />
                        <span className="text-[13px] text-muted-foreground/50">{t.introSearch}</span>
                      </div>
                      <div className="w-9 h-9 rounded-xl bg-card border border-border/50 flex items-center justify-center">
                        <Moon className="w-4 h-4" />
                      </div>
                    </div>
                  </div>
                  <div className="mb-6">
                    <h2 className="text-lg font-medium mb-3">{t.quickAccess}</h2>
                    <div className="grid grid-cols-3 gap-2 xl:grid-cols-6">
                      {quickLinks.map((link) => (
                        <div
                          key={link.name}
                          className="flex items-center gap-3 p-3 bg-card rounded-2xl border border-border/50"
                        >
                          <div className={`w-8 h-8 rounded-xl bg-accent/10 flex items-center justify-center ${link.color}`}>
                            <link.icon className="w-4 h-4" strokeWidth={1.5} />
                          </div>
                          <span className="text-sm font-medium">{link.name}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div className="bg-card rounded-2xl border border-border/50 p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <StickyNote className="w-4 h-4 text-accent" />
                        <h3 className="font-medium text-sm">{t.introRecentNotes}</h3>
                      </div>
                      <div className="space-y-2">
                        {mockNotes.map((note) => (
                          <div key={note.id} className="text-xs text-muted-foreground p-2 bg-background rounded-lg">
                            {note.content}
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="bg-card rounded-2xl border border-border/50 p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <Calendar className="w-4 h-4 text-orange-500" />
                        <h3 className="font-medium text-sm">{t.introTodayAgenda}</h3>
                      </div>
                      <div className="space-y-2">
                        {mockEvents.map((event) => (
                          <div key={event.id} className="flex items-center justify-between text-xs p-2 bg-background rounded-lg">
                            <span className="text-muted-foreground">{event.title}</span>
                            <span className="text-accent">{event.time}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="w-[380px] border-l border-border/50 bg-background/90 flex flex-col">
                  <div className="p-4 border-b border-border/50">
                    <div className="flex items-center gap-2">
                      <Bot className="w-4 h-4 text-accent" />
                      <span className="font-medium text-sm">{t.askLumioPanel}</span>
                    </div>
                  </div>
                  <div className="flex-1 p-4 space-y-4 overflow-hidden">
                    <div className="flex gap-3">
                      <div className="w-7 h-7 rounded-lg bg-accent/10 flex items-center justify-center shrink-0">
                        <User className="w-3.5 h-3.5 text-accent" />
                      </div>
                      <div className="bg-card border border-border rounded-2xl rounded-tl-md px-3 py-2 max-w-[280px]">
                        <p className="text-xs">{t.introChatQuestion}</p>
                      </div>
                    </div>
                    <div className="flex gap-3">
                      <div className="w-7 h-7 rounded-lg bg-accent flex items-center justify-center shrink-0">
                        <Bot className="w-3.5 h-3.5 text-white" />
                      </div>
                      <div className="bg-accent/5 border border-accent/20 rounded-2xl rounded-tl-md px-3 py-2 max-w-[280px]">
                        <p className="text-xs">{t.introChatAnswer}</p>
                        <div aria-label={t.introGenUITitle} className="mt-3 overflow-hidden rounded-xl border border-border/70 bg-card text-left shadow-sm">
                          <div className="flex items-center gap-2 border-b border-border/50 px-3 py-2"><Calendar className="size-3.5 text-accent" /><span className="text-[11px] font-semibold">{t.introGenUITitle}</span></div>
                          <div className="px-3 py-2"><p className="text-xs font-medium">{t.introGenUIEvent}</p><p className="mt-1 text-[11px] text-muted-foreground">{t.introGenUITime}</p></div>
                          <div className="flex gap-2 border-t border-border/50 px-3 py-2"><span className="rounded-md bg-accent px-2 py-1 text-[10px] font-medium text-accent-foreground">{t.introGenUIConfirm}</span><span className="rounded-md border border-border px-2 py-1 text-[10px]">{t.introGenUICancel}</span></div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="p-3 border-t border-border/50">
                    <div className="flex items-center gap-2 bg-card border border-border rounded-xl px-3 py-2">
                      <input
                        type="text"
                        placeholder={t.askLumio}
                        className="flex-1 bg-transparent text-xs outline-none"
                        disabled
                      />
                      <Send className="w-3.5 h-3.5 text-muted-foreground" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.6 }}
          className="mb-12"
        >
          <h2 className="text-2xl font-semibold text-center mb-4">{t.whyTitle}</h2>
          <p className="text-center text-muted-foreground max-w-3xl mx-auto">
            {t.whyText}
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.8 }}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-12"
        >
          {features.map((feature, i) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.9 + i * 0.05 }}
              className="bg-card border border-border rounded-2xl p-6 hover:border-accent/50 transition-colors"
            >
              <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center mb-4">
                <feature.icon className="w-5 h-5 text-accent" />
              </div>
              <h3 className="font-semibold mb-2">{feature.title}</h3>
              <p className="text-sm text-muted-foreground">{feature.description}</p>
            </motion.div>
          ))}
        </motion.div>

        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.8 }} className="mx-auto mb-12 max-w-4xl overflow-hidden rounded-2xl border border-border/50 bg-card text-left">
          <div className="border-b border-border/50 p-4 sm:px-5"><h2 className="text-xl font-semibold">{t.faqQuestionsTitle}</h2><p className="mt-1 text-sm text-muted-foreground">{t.faqPageSubtitle}</p></div>
          <div className="divide-y divide-border/50">
            {faqItems[lang].map(faq => <details key={faq.q} className="group px-4 sm:px-5"><summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-3 text-sm font-medium marker:content-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"><span>{faq.q}</span><span aria-hidden="true" className="text-lg font-normal text-muted-foreground transition-transform group-open:rotate-45">+</span></summary><p className="pb-4 pr-8 text-sm leading-relaxed text-muted-foreground">{faq.a}</p></details>)}
          </div>
        </motion.section>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 1.2 }}
          className="text-center"
        >
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onContinue}
            className="inline-flex items-center gap-2 px-6 sm:px-8 py-3 min-h-11 bg-accent text-white rounded-xl text-base sm:text-lg font-medium hover:bg-accent/90 transition-colors shadow-lg shadow-accent/20"
          >
            {t.startNow}
            <ArrowRight className="w-5 h-5" />
          </motion.button>
          <p className="text-sm text-muted-foreground mt-4">
            {t.privacyNote}
          </p>
        </motion.div>
      </div>
    </div>
  )
}
