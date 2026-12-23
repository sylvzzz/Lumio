import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import { AppLayout } from '@/components/layout/AppLayout'
import { Dashboard, Inbox, Notes, Documents, Calendar, Tasks, Fitness, Lumio, FAQ, Settings, NotFound } from '@/routes'
import { useUser } from '@/hooks/useUser'
import { UserOnboarding } from '@/components/UserOnboarding'
import { Toaster } from '@/components/ui/sonner'
import AuthGate from './pages/AuthGate'
import { AuthError } from '@/pages/AuthError'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => !(error instanceof Error && error.message.includes('API error: 401')) && failureCount < 1,
    },
  },
})

const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'lumio', element: <Lumio /> },
      { path: 'inbox', element: <Inbox /> },
      { path: 'notes', element: <Notes /> },
      { path: 'documents', element: <Documents /> },
      { path: 'calendar', element: <Calendar /> },
      { path: 'tasks', element: <Tasks /> },
      { path: 'fitness', element: <Fitness /> },
      { path: 'faq', element: <FAQ /> },
      { path: 'settings', element: <Settings /> },
    ],
  },
  {
    path: '*',
    element: <NotFound />,
  },
])

function Root() {
  const { loading, needsOnboarding, updateUser } = useUser()

  if (loading) return null

  if (needsOnboarding) {
    return <UserOnboarding onComplete={(u) => updateUser(u)} />
  }

  return (
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={<div className="mx-auto w-full max-w-5xl px-6 pt-8" aria-label="Loading page"><div className="h-9 w-40 animate-pulse rounded-lg bg-muted" /><div className="mt-5 h-32 animate-pulse rounded-2xl bg-muted/60" /></div>}>
        <RouterProvider router={router} />
      </Suspense>
      <Toaster />
    </QueryClientProvider>
  )
}

// Restore the persisted appearance before React paints any route. Direct links
// to Fitness, Chat, or other pages must not depend on first visiting Dashboard.
const storedTheme = localStorage.getItem('theme')
const systemPrefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
document.documentElement.classList.toggle(
  'dark',
  storedTheme === 'dark' || ((storedTheme === null || storedTheme === 'system') && systemPrefersDark),
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {window.location.pathname === '/auth-error' ? (
      <AuthError />
    ) : (
      <AuthGate>
        <Root />
      </AuthGate>
    )}
  </StrictMode>,
)
