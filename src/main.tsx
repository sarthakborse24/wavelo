import React from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router-dom'
import App from '@/app/App'
import { AuthProvider } from '@/services/supabase/auth'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/plus-jakarta-sans/wght.css'
import '@/styles/app.css'
import '@/styles/catalog.css'
import '@/styles/player.css'
import '@/styles/account.css'

const client = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 300000, retry: 1, refetchOnWindowFocus: false, retryDelay: 700 },
    mutations: { retry: false },
  },
})

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const register = () => {
    window.setTimeout(() => void navigator.serviceWorker.register('/sw.js').catch(() => {}), 1600)
  }
  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register, { once: true })
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <QueryClientProvider client={client}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </QueryClientProvider>
    </BrowserRouter>
  </React.StrictMode>,
)
