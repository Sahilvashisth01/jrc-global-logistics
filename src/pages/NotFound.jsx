
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'

function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center text-center">
      <h1 className="text-6xl font-bold text-[#102b50]">
        404
      </h1>

      <h2 className="mt-4 text-xl font-semibold text-slate-800">
        Page not found
      </h2>

      <p className="mt-2 text-sm text-slate-500">
        The page you are looking for does not exist.
      </p>

      <Link
        to="/"
        className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#102b50] px-5 py-3 text-sm font-medium text-white hover:bg-[#193d6b]"
      >
        <ArrowLeft size={17} />
        Back to Dashboard
      </Link>
    </div>
  )
}

export default NotFound
