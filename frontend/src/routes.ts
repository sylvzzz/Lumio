import { lazy } from 'react'

export const Dashboard = lazy(() => import('@/pages/Dashboard').then(m => ({ default: m.Dashboard })))
export const Inbox = lazy(() => import('@/pages/Inbox').then(m => ({ default: m.Inbox })))
export const Notes = lazy(() => import('@/pages/Notes').then(m => ({ default: m.Notes })))
export const Documents = lazy(() => import('@/pages/Documents').then(m => ({ default: m.Documents })))
export const Calendar = lazy(() => import('@/pages/Calendar').then(m => ({ default: m.Calendar })))
export const Tasks = lazy(() => import('@/pages/Tasks').then(m => ({ default: m.Tasks })))
export const Fitness = lazy(() => import('@/pages/Fitness').then(m => ({ default: m.Fitness })))
export const Lumio = lazy(() => import('@/pages/Lumio').then(m => ({ default: m.Lumio })))
export const FAQ = lazy(() => import('@/pages/FAQ').then(m => ({ default: m.FAQ })))
export const Settings = lazy(() => import('@/pages/Settings').then(m => ({ default: m.Settings })))
export const NotFound = lazy(() => import('@/pages/NotFound').then(m => ({ default: m.NotFound })))
