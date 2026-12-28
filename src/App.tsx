import { createHashRouter, Navigate, Outlet } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { MonthScreen } from './features/calendar/MonthScreen'
import { YearScreen } from './features/calendar/YearScreen'
import { CinemaScreen } from './features/cinema/CinemaScreen'
import { DayScreen } from './features/day/DayScreen'
import { LibraryScreen } from './features/library/LibraryScreen'
import { MoodScreen } from './features/selfcare/MoodScreen'
import { MoneyScreen } from './features/money/MoneyScreen'
import { SelfCareScreen } from './features/selfcare/SelfCareScreen'
import { SettingsScreen } from './features/settings/SettingsScreen'
import { StudyScreen } from './features/study/StudyScreen'
import { WeekScreen } from './features/week/WeekScreen'
import { WishesScreen } from './features/wishes/WishesScreen'
import { Button } from './ui/Button'
import { BottomBar, MoreScreen } from './ui/BottomBar'
import { Sidebar } from './ui/Sidebar'
import { Toaster } from './ui/toast'
import { UpdatePrompt } from './ui/UpdatePrompt'
import { useKeyboard } from './ui/useKeyboard'
import { useLook } from './ui/useLook'
import { usePhone } from './ui/usePhone'

function Layout() {
  useLook()
  const phone = usePhone()
  useKeyboard(phone)
  return (
    <div className="app-layout grid min-h-dvh grid-cols-[92px_minmax(0,1fr)] gap-3.5 pt-[var(--inset-top)] pr-[var(--inset-right)] pb-[var(--inset-bottom)] pl-[var(--inset-left)] landscape:grid-cols-[152px_minmax(0,1fr)] landscape:min-[1300px]:grid-cols-[176px_minmax(0,1fr)] landscape:min-[1300px]:gap-[18px]">
      {phone ? <BottomBar /> : <Sidebar />}
      <main className="flex min-w-0 flex-col gap-3.5">
        <Outlet />
      </main>
      <div className="toast-area pointer-events-none fixed bottom-[calc(var(--inset-bottom)+12px)] left-1/2 z-10 grid -translate-x-1/2 justify-items-center gap-2 *:pointer-events-auto">
        <Toaster />
        <UpdatePrompt />
      </div>
    </div>
  )
}

function ErrorScreen() {
  return (
    <main className="grid min-h-dvh content-center justify-items-center gap-3 p-6 text-center">
      <h1 className="text-[23px]">Nešto je pošlo po zlu</h1>
      <p className="text-muted">Spremljeni podaci nisu izbrisani. Pokušaj ponovno učitati aplikaciju.</p>
      <Button variant="primary" className="px-5" onClick={() => location.reload()}>Učitaj ponovno</Button>
    </main>
  )
}

const router = createHashRouter([
  {
    element: <Layout />,
    errorElement: <ErrorScreen />,
    children: [
      // Ekran bez ispravnog parametra sam preusmjerava na današnje razdoblje.
      { path: '/dan/:date?', element: <DayScreen /> },
      { path: '/tjedan/:monday?', element: <WeekScreen /> },
      { path: '/mjesec/:month?', element: <MonthScreen /> },
      { path: '/godina/:year?', element: <YearScreen /> },
      { path: '/faks', element: <StudyScreen /> },
      { path: '/self-care/:date?', element: <SelfCareScreen /> },
      { path: '/raspolozenje/:month?', element: <MoodScreen /> },
      { path: '/knjiznica/:id?', element: <LibraryScreen /> },
      { path: '/kino/:id?', element: <CinemaScreen /> },
      { path: '/zelje/:id?', element: <WishesScreen /> },
      { path: '/novac/:month?', element: <MoneyScreen /> },
      { path: '/vise', element: <MoreScreen /> },
      { path: '/postavke', element: <SettingsScreen /> },
      { path: '*', element: <Navigate to="/dan" replace /> },
    ],
  },
])

export const App = () => <RouterProvider router={router} />
