
import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import Header from './Header'

function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)

  function closeMobileMenu() {
    setMobileOpen(false)
  }

  return (
    <div className="min-h-screen bg-[#f5f7fb]">
      <Sidebar
        mobileOpen={mobileOpen}
        onClose={closeMobileMenu}
      />

      <div className="min-h-screen lg:pl-64">
        <Header onMenuClick={() => setMobileOpen(true)} />

        <main className="p-4 sm:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-[1600px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}

export default AppLayout
