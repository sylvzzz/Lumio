import { useState, useCallback, useEffect } from 'react'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { useSearchParams } from 'react-router-dom'
import { StickyNote, Plus, Pin } from 'lucide-react'
import { useNotes } from '@/hooks/use-notes'
import { NoteDialog } from '@/components/NoteDialog'
import type { Note } from '@/lib/api'
import { useT, useLang } from '@/hooks/useUser'
import { localeOf } from '@/i18n'

export function Notes() {
  const shouldReduceMotion = useReducedMotion()
  const t = useT()
  const locale = localeOf(useLang())
  const { data: notes, isLoading } = useNotes()
  const [selectedNote, setSelectedNote] = useState<Note | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [params, setParams] = useSearchParams()
  const target = params.get('entity')
  useEffect(() => {
    const note = notes?.find(n => n.id === target)
    if (note) { setSelectedNote(note); setCreating(false); setDialogOpen(true) }
  }, [target, notes])

  const openNote = useCallback((note: Note) => {
    setSelectedNote(note)
    setCreating(false)
    setDialogOpen(true)
  }, [])

  const createNote = useCallback(() => {
    setSelectedNote(null)
    setCreating(true)
    setDialogOpen(true)
  }, [])

  useEffect(() => {
    if (params.get('action') !== 'create') return
    createNote()
    setParams({}, { replace: true })
  }, [params, createNote, setParams])

  const closeDialog = useCallback(() => {
    setDialogOpen(false)
    setSelectedNote(null)
    setCreating(false)
    if (target) setParams({}, { replace: true })
  }, [target, setParams])

  return (
    <div className="max-w-4xl mx-auto animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">{t.notesTitle}</h1>
          <p className="text-muted-foreground text-sm mt-1">{t.notesSubtitle}</p>
        </div>
        <motion.button
          onClick={createNote}
          className="flex items-center gap-1.5 px-4 py-2 min-h-11 sm:min-h-0 rounded-xl bg-accent text-white text-[13px] font-medium hover:bg-accent/90 transition-colors shrink-0"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.97 }}
        >
          <Plus className="w-4 h-4" strokeWidth={1.5} />
          {t.newNote}
        </motion.button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-card/50 rounded-2xl border border-border/20 p-5 animate-pulse">
              <div className="h-4 w-40 rounded bg-muted-foreground/20" />
              <div className="mt-2 h-3 w-full rounded bg-muted-foreground/10" />
            </div>
          ))}
        </div>
      ) : notes?.length === 0 ? (
        <motion.div
          className="bg-card rounded-2xl border border-border/50 shadow-sm p-8 sm:p-12 flex flex-col items-center justify-center gap-4"
          initial={shouldReduceMotion ? {} : { opacity: 0, y: 12 }}
          animate={shouldReduceMotion ? {} : { opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 200, damping: 20 }}
        >
          <StickyNote className="w-10 h-10 text-muted-foreground/40" strokeWidth={1} />
          <div className="text-center">
            <p className="text-sm font-medium text-foreground">{t.noNotesYet}</p>
            <p className="text-[13px] text-muted-foreground mt-1">{t.createFirstNote}</p>
          </div>
          <motion.button
            onClick={createNote}
            className="flex items-center gap-1.5 px-4 py-2 min-h-11 rounded-xl bg-accent text-white text-[13px] font-medium"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            {t.createNote}
          </motion.button>
        </motion.div>
      ) : (
        <motion.div
          className="space-y-3"
          initial="hidden"
          animate="show"
          variants={{
            hidden: {},
            show: { transition: { staggerChildren: 0.05 } },
          }}
        >
          <AnimatePresence mode="popLayout">
            {[...(notes ?? [])].sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned)).map((note) => {
              const [title, ...rest] = note.content.split('\n')
              const preview = rest.join(' ').slice(0, 100) || '...'
              return (
                <motion.div
                  key={note.id}
                  layout
                  className="bg-card rounded-2xl border border-border/30 shadow-sm p-4 sm:p-5 hover:shadow-md transition-shadow cursor-pointer"
                  variants={{
                    hidden: { opacity: 0, y: 8 },
                    show: { opacity: 1, y: 0, transition: { type: 'spring' as const, stiffness: 200, damping: 20 } },
                  }}
                  exit={shouldReduceMotion ? {} : { opacity: 0, scale: 0.95, transition: { duration: 0.15 } }}
                  whileHover={shouldReduceMotion ? {} : { y: -1 }}
                  whileTap={shouldReduceMotion ? {} : { scale: 0.98 }}
                  onClick={() => openNote(note)}
                >
                  <p className="text-[13px] font-medium text-foreground flex items-center gap-2">{note.is_pinned && <Pin className="size-3.5 text-accent shrink-0" />}{title}</p>
                  {preview !== '...' && (
                    <p className="text-[12px] text-muted-foreground mt-1 line-clamp-2">{preview}</p>
                  )}
                  <p className="text-[11px] text-muted-foreground mt-3">
                    {new Date(note.updated_at).toLocaleDateString(locale, {
                      month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
                    })}
                  </p>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </motion.div>
      )}

      <NoteDialog
        note={creating ? null : selectedNote}
        open={dialogOpen}
        onClose={closeDialog}
      />
    </div>
  )
}
