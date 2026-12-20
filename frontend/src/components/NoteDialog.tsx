import { useState, useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Trash2, Save } from 'lucide-react'
import { toast } from 'sonner'
import { api, type Note } from '@/lib/api'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useT, useLang } from '@/hooks/useUser'

interface NoteDialogProps {
  note: Note | null
  open: boolean
  onClose: () => void
}

export function NoteDialog({ note, open, onClose }: NoteDialogProps) {
  const t = useT()
  const lang = useLang()
  const [content, setContent] = useState('')
  const [pinned, setPinned] = useState(false)
  const [saving, setSaving] = useState(false)
  const queryClient = useQueryClient()

  useEffect(() => {
    if (note) setContent(note.content)
    else setContent('')
    setPinned(note?.is_pinned ?? false)
  }, [note])

  const isNew = !note
  const titleOf = (value: string) => value.split('\n')[0].trim() || t.untitled

  const handleSave = async () => {
    setSaving(true)
    try {
      if (isNew) {
        await api.notes.create({ content, is_pinned: pinned })
      } else {
        await api.notes.update(note.id, { content, is_pinned: pinned })
      }
      queryClient.invalidateQueries({ queryKey: ['notes'] })
      toast.success(t.notifyNoteSaved.replace('{title}', () => titleOf(content)))
      onClose()
    } catch (e) {
      console.error(e)
      toast.error(t.actionFailed, { description: t.tryAgain })
    }
    setSaving(false)
  }

  const handleDelete = async () => {
    if (!note) return
    setSaving(true)
    try {
      await api.notes.delete(note.id)
      queryClient.invalidateQueries({ queryKey: ['notes'] })
      toast.success(t.notifyNoteDeleted.replace('{title}', () => titleOf(note.content)))
      onClose()
    } catch (e) {
      console.error(e)
      toast.error(t.actionFailed, { description: t.tryAgain })
    }
    setSaving(false)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg rounded-2xl p-4 sm:p-6 gap-0">
        <DialogHeader className="p-0 mb-4">
          <DialogTitle className="text-[15px] font-semibold text-left">
            {isNew ? t.createNote : t.editNote}
          </DialogTitle>
        </DialogHeader>

        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={t.notePlaceholder}
          className="w-full h-48 bg-secondary/50 rounded-xl border border-border/50 p-4 text-[13px] text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent/30 resize-none transition-shadow"
          autoFocus
        />

        <label className="flex items-center gap-2 text-xs mt-3"><input type="checkbox" className="accent-accent size-4" checked={pinned} onChange={e => setPinned(e.target.checked)} />{lang === 'pt' ? 'Fixar nota' : 'Pin note'}</label>
        <div className="flex items-center justify-between mt-4">
          {!isNew && (
            <button
              onClick={handleDelete}
              className="flex items-center gap-1.5 px-3 py-1.5 min-h-11 sm:min-h-0 rounded-lg text-[12px] font-medium text-destructive hover:bg-destructive/5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
              {t.delete}
            </button>
          )}
          <div className="flex items-center gap-2 ml-auto">
            <button
              onClick={onClose}
              className="px-4 py-1.5 min-h-11 sm:min-h-0 rounded-lg text-[12px] font-medium text-muted-foreground hover:bg-secondary transition-colors"
            >
              {t.cancel}
            </button>
            <button
              onClick={handleSave}
              disabled={saving || !content.trim()}
              className="flex items-center gap-1.5 px-4 py-1.5 min-h-11 sm:min-h-0 rounded-lg text-[12px] font-medium bg-accent text-white hover:bg-accent/90 disabled:opacity-50 transition-colors"
            >
              <Save className="w-3.5 h-3.5" strokeWidth={1.5} />
              {saving ? t.saving : t.save}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
