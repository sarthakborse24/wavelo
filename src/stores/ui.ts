import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
interface UiState {
  theme: 'dark' | 'light'
  setTheme: (v: 'dark' | 'light') => void
  panel: 'queue' | 'now' | null
  setPanel: (value: UiState['panel']) => void
  fullscreen: boolean
  openPlayer: (open: boolean) => void
  shortcuts: boolean
  showShortcuts: (open: boolean) => void
  toast: string
  notify: (message: string) => void
  modal: 'create' | 'save' | null
  showModal: (value: UiState['modal']) => void
  quality: 'standard' | 'high'
  crossfade: number
  setAudio: (quality: UiState['quality'], fade: number) => void
}
let toastTimeout: ReturnType<typeof setTimeout>
export const useUi = create<UiState>()(
  persist(
    (set) => ({
      theme: 'dark',
      setTheme: (theme) => set({ theme }),
      panel: null,
      setPanel: (panel) => set({ panel }),
      fullscreen: false,
      openPlayer: (fullscreen) => set({ fullscreen }),
      shortcuts: false,
      showShortcuts: (shortcuts) => set({ shortcuts }),
      toast: '',
      notify: (toast) => {
        clearTimeout(toastTimeout)
        set({ toast })
        toastTimeout = setTimeout(() => set({ toast: '' }), 3500)
      },
      modal: null,
      showModal: (modal) => set({ modal }),
      quality: 'standard',
      crossfade: 0,
      setAudio: (quality, crossfade) => set({ quality, crossfade }),
    }),
    {
      name: 'wavelo-ui',
      storage: createJSONStorage(() => window.localStorage),
      partialize: ({ theme, quality, crossfade }) => ({ theme, quality, crossfade }),
    },
  ),
)
