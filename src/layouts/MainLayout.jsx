import { useEffect, useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import Sidebar from '../components/layout/Sidebar'
import TopHeader from '../components/layout/TopHeader'
import SalespersonBottomNav from '../components/layout/SalespersonBottomNav'
import Button from '../components/common/Button'
import { SIDEBAR_COLLAPSED_KEY } from '../routes/navigation'
import { useAuth } from '../hooks/useAuth'
import { ROLES } from '../data/roles'

function readCollapsedPreference() {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true'
  } catch {
    return false
  }
}

export default function MainLayout() {
  const { user, isRooftopView, exitRooftopView } = useAuth()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(readCollapsedPreference)
  const isSalesperson = user?.role === ROLES.SALESPERSON

  const leaveRooftop = () => {
    const result = exitRooftopView()
    navigate(result?.redirectTo || '/super-admin/billing', { replace: true })
  }

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(collapsed))
    } catch {
      // Ignore storage failures in private mode
    }
  }, [collapsed])

  useEffect(() => {
    if (sidebarOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [sidebarOpen])

  useEffect(() => {
    const onResize = () => {
      if (window.matchMedia('(min-width: 1024px)').matches) {
        setSidebarOpen(false)
      }
    }
    onResize()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  return (
    <div className="flex min-h-svh w-full overflow-x-hidden bg-[var(--bg-app)]">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((value) => !value)}
      />

      {/* Desktop spacer so fixed sidebar does not cover content */}
      <div
        aria-hidden
        className={`hidden shrink-0 lg:block ${
          collapsed
            ? 'w-[var(--sidebar-collapsed-width)]'
            : 'w-[var(--sidebar-width)]'
        }`}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeader onMenuClick={() => setSidebarOpen(true)} />
        {isRooftopView ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-orange-300 bg-orange-50 px-4 py-2.5 sm:px-6 lg:px-8">
            <p className="text-sm font-medium text-orange-900">
              Viewing rooftop: {user?.dealership || 'Dealership'} (Super Admin)
            </p>
            <Button size="sm" variant="secondary" onClick={leaveRooftop}>
              Exit rooftop
            </Button>
          </div>
        ) : null}
        <main
          className={`flex-1 overflow-x-hidden px-4 py-5 sm:px-6 sm:py-6 lg:px-8 ${
            isSalesperson ? 'pb-24 md:pb-6' : ''
          }`}
        >
          <Outlet />
        </main>
        {isSalesperson ? <SalespersonBottomNav /> : null}
      </div>
    </div>
  )
}
