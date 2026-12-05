import { NavLink } from 'react-router-dom'
import { MessageSquare, Megaphone, Settings, Contact } from 'lucide-react'
import { cn } from '../../utils/cn'

const ITEMS = [
  { label: 'Inbox', path: '/salesperson/conversations', icon: MessageSquare },
  { label: 'Billboard', path: '/salesperson/billboard', icon: Megaphone },
  { label: 'Settings', path: '/salesperson/settings', icon: Settings },
  { label: 'CSV Hub', path: '/salesperson/crm', icon: Contact },
]

export default function SalespersonBottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-default)] bg-[var(--bg-surface)] px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 md:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-4 gap-1">
        {ITEMS.map((item) => {
          const Icon = item.icon
          return (
            <li key={item.path}>
              <NavLink
                to={item.path}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-[var(--radius-md)] px-1 text-[11px] font-medium',
                    isActive
                      ? 'bg-[var(--brand-accent-soft)] text-[var(--brand-accent)]'
                      : 'text-[var(--text-secondary)]',
                  )
                }
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
