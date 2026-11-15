
import { Routes, Route } from 'react-router-dom'

import AppLayout from './components/layout/AppLayout'
import ProtectedRoute from './components/auth/ProtectedRoute'

import Login from './pages/auth/Login'
import Dashboard from './pages/Dashboard'
import LRManagement from './pages/LRManagement'
import RateMaster from './pages/RateMaster'
import InvoiceManagement from './pages/InvoiceManagement'
import Settings from './pages/Settings'
import NotFound from './pages/NotFound'
import Payments from './pages/Payments'
import Parties from './pages/Parties'

function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/lr-management" element={<LRManagement />} />
          <Route path="/rate-master" element={<RateMaster />} />
          <Route path="/invoices" element={<InvoiceManagement />} />
           <Route path="/payments" element={<Payments />} />
           <Route path="/settings" element={<Settings />} />
           <Route path="/parties" element={<Parties />} />
         
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}

export default App
