import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="mt-auto border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center gap-3">
          <img
            src="/assets/aistudio/WhatsApp_Image_2026-12-19_at_11.21.25_0ff0f3c0.jpeg"
            alt="Hackocolypse emblem"
            referrerPolicy="no-referrer"
            className="h-10 w-10 rounded-full object-cover shrink-0 bg-slate-950"
          />
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Hackocolypse — PHCASC Innovation Portal
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pillai HOC College of Arts, Science &amp; Commerce (Autonomous), Rasayani
            </p>
          </div>
        </div>

        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-6 text-sm text-slate-600 dark:text-slate-400">
          <Link to="/" className="hover:text-blue-700 dark:hover:text-blue-400 transition-colors whitespace-nowrap">
            Problems
          </Link>
          <Link to="/form" className="hover:text-blue-700 dark:hover:text-blue-400 transition-colors whitespace-nowrap">
            Google Form
          </Link>
          <Link to="/admin" className="hover:text-blue-700 dark:hover:text-blue-400 transition-colors whitespace-nowrap">
            Admin
          </Link>
        </nav>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          © {new Date().getFullYear()} Mahatma Education Society&apos;s PHCASC
        </p>
      </div>
    </footer>
  );
}
