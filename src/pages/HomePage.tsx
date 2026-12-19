import { ArrowDown, ExternalLink, FileSpreadsheet, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ProblemCard } from '../components/ProblemCard';
import { fetchPublicProblems } from '../lib/problemsService';
import {
  DEFAULT_PORTAL_SETTINGS,
  fetchPortalSettings,
  toEmbeddableGoogleFormUrl,
  type PortalSettings,
} from '../lib/settingsService';
import { CATEGORIES, DIFFICULTIES, type Problem } from '../types/problem';

export function HomePage() {
  const [problems, setProblems] = useState<Problem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<PortalSettings>(DEFAULT_PORTAL_SETTINGS);

  const [queryText, setQueryText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedDifficulty, setSelectedDifficulty] = useState('All');
  const [sortBy, setSortBy] = useState<'newest' | 'upvoted'>('newest');

  useEffect(() => {
    let active = true;
    Promise.all([fetchPublicProblems(), fetchPortalSettings()])
      .then(([items, portalSettings]) => {
        if (!active) return;
        setProblems(items);
        setSettings(portalSettings);
        setError(null);
      })
      .catch(() => {
        if (!active) return;
        setError('Unable to load problem statements right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const needle = queryText.trim().toLowerCase();
    const list = problems.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (selectedDifficulty !== 'All' && p.difficulty !== selectedDifficulty) return false;
      if (needle) {
        const hay = `${p.id} ${p.title} ${p.description} ${p.category} ${p.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
    if (sortBy === 'upvoted') {
      return [...list].sort(
        (a, b) => b.upvoteCount - a.upvoteCount || (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)
      );
    }
    return [...list].sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  }, [problems, queryText, selectedCategory, selectedDifficulty, sortBy]);

  const hasFilters = Boolean(queryText.trim()) || selectedCategory !== 'All' || selectedDifficulty !== 'All';
  const embedUrl = toEmbeddableGoogleFormUrl(settings.googleFormUrl);

  return (
    <div className="animate-fade-up">
      {/* Clean Hero for Participants */}
      <section className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-8">
            <div className="max-w-2xl">
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white mb-3 [text-wrap:balance]">
                Problem Statements
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
                Explore the official Hackocolypse problem statements published by the organizing committee, then fill out the Google Form to register or submit your response.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="#problems-list"
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors"
                >
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  <span>View Problems</span>
                </a>
                <Link
                  to="/form"
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                  <span>Fill Google Form</span>
                </Link>
              </div>
            </div>

            <div className="flex items-center gap-6 shrink-0">
              <div className="text-center">
                <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-blue-700 dark:text-blue-400">
                  {loading ? '—' : problems.length}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Problems</p>
              </div>
              <div className="h-10 w-px bg-slate-200 dark:bg-slate-800" aria-hidden="true" />
              <div className="text-center">
                <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {CATEGORIES.length}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Categories</p>
              </div>
              <img
                src="/assets/aistudio/WhatsApp_Image_2026-12-19_at_11.21.25_0ff0f3c0.jpeg"
                alt="Hackocolypse emblem"
                referrerPolicy="no-referrer"
                className="hidden sm:block h-20 w-20 rounded-2xl object-cover bg-slate-950 border border-slate-200 dark:border-slate-800"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Problem Statements View */}
      <section id="problems-list" className="max-w-7xl mx-auto px-4 sm:px-6 py-10 scroll-mt-20">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 mb-6 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="relative md:col-span-5">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search problem statements..."
              aria-label="Search problem statements"
              className="w-full pl-10 pr-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="md:col-span-3 px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="All">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            aria-label="Filter by difficulty"
            value={selectedDifficulty}
            onChange={(e) => setSelectedDifficulty(e.target.value)}
            className="md:col-span-2 px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="All">All Levels</option>
            {DIFFICULTIES.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>

          <select
            aria-label="Sort order"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'upvoted')}
            className="md:col-span-2 px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="newest">Newest First</option>
            <option value="upvoted">Most Upvoted</option>
          </select>
        </div>

        {hasFilters && (
          <div className="mb-4 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span className="font-mono tabular-nums">Showing {filtered.length} matching problems</span>
            <button
              type="button"
              onClick={() => {
                setQueryText('');
                setSelectedCategory('All');
                setSelectedDifficulty('All');
              }}
              className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Clear filters
            </button>
          </div>
        )}

        {error && (
          <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-2xl p-6 text-sm text-rose-800 dark:text-rose-200">
            {error}
          </div>
        )}

        {loading && !error && (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="h-48 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
            ))}
          </div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-2">
              {hasFilters ? 'No matching problem statements' : 'No problem statements published yet'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              {hasFilters
                ? 'Try clearing your search or choosing a different category.'
                : 'Problem statements published by the organizers will appear here.'}
            </p>
          </div>
        )}

        {!loading && !error && filtered.length > 0 && (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((problem) => (
              <ProblemCard key={problem.id} problem={problem} />
            ))}
          </div>
        )}
      </section>

      {/* Google Form Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-16">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {settings.googleFormTitle}
              </h2>
              {settings.googleFormDescription && (
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  {settings.googleFormDescription}
                </p>
              )}
            </div>

            {settings.googleFormUrl && (
              <a
                href={settings.googleFormUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>Open in New Tab</span>
              </a>
            )}
          </div>

          {embedUrl ? (
            <div className="bg-slate-50 dark:bg-slate-950 p-2 sm:p-4">
              <iframe
                src={embedUrl}
                title={settings.googleFormTitle}
                loading="lazy"
                className="w-full h-[680px] rounded-xl bg-white border border-slate-200 dark:border-slate-800"
              />
            </div>
          ) : settings.googleFormUrl ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
                Click below to open the official Google Form in a new tab.
              </p>
              <a
                href={settings.googleFormUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>Fill Google Form</span>
              </a>
            </div>
          ) : (
            <div className="p-8 sm:p-10 text-center">
              <FileSpreadsheet className="h-10 w-10 text-blue-700 dark:text-blue-400 mx-auto mb-3" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-900 dark:text-white mb-1">
                Google Form will be available here soon
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Check back shortly once the organizing committee publishes the registration form link.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
