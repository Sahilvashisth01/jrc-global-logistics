
import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  ReceiptText,
  Calculator,
  FileText,
  Settings,
  Truck,
  X,
  Wallet,
  Users,

} from 'lucide-react'

const navigation = [
  { name: 'Dashboard', path: '/', icon: LayoutDashboard },
  { name: 'LR Management', path: '/lr-management', icon: ReceiptText },
  { name: 'Rate Master', path: '/rate-master', icon: Calculator },
  { name: 'GST Invoices', path: '/invoices', icon: FileText },
  { name: 'Settings', path: '/settings', icon: Settings },
  { name: 'Payments', path: '/payments', icon: Wallet },
  { name: 'Party Management', path: '/parties', icon: Users },
]

function Sidebar({ mobileOpen, onClose }) {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-20 items-center justify-between border-b border-slate-100 px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#102b50] text-white">
              <Truck size={22} />
            </div>

            <div>
              <h2 className="text-base font-bold text-[#102b50]">
                JRC Global
              </h2>
              <p className="text-xs text-slate-500">
                Logistics Management
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>

        <div className="px-4 pt-7">
          <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Main Menu
          </p>

          <nav className="space-y-1">
            {navigation.map((item) => {
              const Icon = item.icon

              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === '/'}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition ${
                      isActive
  ? 'bg-blue-50 text-[#102b50] font-semibold border-l-4 border-[#102b50]'
  : 'text-slate-600 hover:bg-slate-100 hover:text-[#102b50]'
                    }`
                  }
                >
                  <Icon size={19} />
                  {item.name}
                </NavLink>
              )
            })}
          </nav>
        </div>

        <div className="mt-auto border-t border-slate-100 p-4">
          <div className="flex items-center gap-3 rounded-lg bg-slate-50 p-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#102b50] text-sm font-bold text-white">
              J
            </div>

            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-800">
                JRC Admin
              </p>
              <p className="text-xs text-slate-500">
                Administrator
              </p>
            </div>
          </div>
        </div>
      </aside>
    </>
  )
}

export default Sidebar
