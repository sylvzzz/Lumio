import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export const AI_PANEL_MIN_WIDTH = 280
export const AI_PANEL_MAX_WIDTH = 560
export const AI_PANEL_DEFAULT_WIDTH = 380

interface AIPanelState {
  open: boolean
  menuOpen: boolean
  width: number
  prompt: string | null
  openPanel: () => void
  askLumio: (prompt: string) => void
  clearPrompt: () => void
  closePanel: () => void
  openMenu: () => void
  closeMenu: () => void
  setWidth: (width: number) => void
}

const isDesktopViewport = false // chat starts closed; it opens as an overlay

export const useAIPanelStore = create<AIPanelState>()(
  persist(
    (set) => ({
      open: isDesktopViewport,
      menuOpen: false,
      width: AI_PANEL_DEFAULT_WIDTH,
      prompt: null,
      openPanel: () => set({ open: true, menuOpen: false }),
      askLumio: prompt => set({ open: true, menuOpen: false, prompt }),
      clearPrompt: () => set({ prompt: null }),
      closePanel: () => set({ open: false }),
      openMenu: () => set({ open: false, menuOpen: true }),
      closeMenu: () => set({ menuOpen: false }),
      setWidth: (w) =>
        set({
          width: Math.min(AI_PANEL_MAX_WIDTH, Math.max(AI_PANEL_MIN_WIDTH, w)),
        }),
    }),
    {
      name: 'lumio-ai-panel',
      partialize: (s) => ({ width: s.width }),
    },
  ),
)
