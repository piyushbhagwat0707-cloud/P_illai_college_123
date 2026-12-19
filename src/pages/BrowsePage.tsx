import { ChevronLeft, ChevronRight, LayoutGrid, List, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ProblemCard } from '../components/ProblemCard';
import { fetchPublicProblems } from '../lib/problemsService';
import { CATEGORIES, DIFFICULTIES, type Problem } from '../types/problem';

const PAGE_SIZE = 9;

export function BrowsePage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [problems, setProblems] = useState<Problem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [queryText, setQueryText] = useState(searchParams.get('q') ?? '');
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('category') ?? 'All');
  const [selectedDifficulty, setSelectedDifficulty] = useState(searchParams.get('difficulty') ?? 'All');
  const [selectedTag, setSelectedTag] = useState(searchParams.get('tag') ?? 'All');
  const [sortBy, setSortBy] = useState<'newest' | 'upvoted'>(
    searchParams.get('sort') === 'upvoted' ? 'upvoted' : 'newest'
  );
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    fetchPublicProblems()
      .then((items) => {
        if (!active) return;
        setProblems(items);
        setError(null);
      })
      .catch(() => {
        if (!active) return;
        setError('Unable to load problem statements. Please try refreshing the page.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Sync URL params when filters change
  useEffect(() => {
    const next = new URLSearchParams();
    if (queryText.trim()) next.set('q', queryText.trim());
    if (selectedCategory !== 'All') next.set('category', selectedCategory);
    if (selectedDifficulty !== 'All') next.set('difficulty', selectedDifficulty);
    if (selectedTag !== 'All') next.set('tag', selectedTag);
    if (sortBy === 'upvoted') next.set('sort', 'upvoted');
    setSearchParams(next, { replace: true });
    setPage(1);
  }, [queryText, selectedCategory, selectedDifficulty, selectedTag, sortBy, setSearchParams]);

  const availableTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const p of problems) {
      for (const t of p.tags) tagSet.add(t);
    }
    return Array.from(tagSet).sort((a, b) => a.localeCompare(b));
  }, [problems]);

  const filtered = useMemo(() => {
    const needle = queryText.trim().toLowerCase();
    const list = problems.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (selectedDifficulty !== 'All' && p.difficulty !== selectedDifficulty) return false;
      if (selectedTag !== 'All' && !p.tags.some((t) => t.toLowerCase() === selectedTag.toLowerCase())) {
        return false;
      }
      if (needle) {
        const hay = `${p.id} ${p.title} ${p.description} ${p.organization} ${p.tags.join(' ')}`.toLowerCase();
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
  }, [problems, queryText, selectedCategory, selectedDifficulty, selectedTag, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pagedItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const hasFilters =
    Boolean(queryText.trim()) ||
    selectedCategory !== 'All' ||
    selectedDifficulty !== 'All' ||
    selectedTag !== 'All';

  function clearFilters() {
    setQueryText('');
    setSelectedCategory('All');
    setSelectedDifficulty('All');
    setSelectedTag('All');
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">
            Browse Problem Statements
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Search approved and solved challenges, filter by domain or difficulty, and upvote your favorites.
          </p>
        </div>
        <p className="text-sm font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {loading ? 'Loading...' : `${filtered.length} ${filtered.length === 1 ? 'result' : 'results'}`}
        </p>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 mb-8 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-5">
            <Search
              className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search by title, ID, keyword, or tag..."
              aria-label="Search problem statements"
              className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="md:col-span-2 px-3 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="All">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by difficulty"
            value={selectedDifficulty}
            onChange={(e) => setSelectedDifficulty(e.target.value)}
            className="md:col-span-2 px-3 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="All">All Difficulties</option>
            {DIFFICULTIES.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by tag"
            value={selectedTag}
            onChange={(e) => setSelectedTag(e.target.value)}
            className="md:col-span-3 px-3 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="All">All Tags</option>
            {availableTags.map((tag) => (
              <option key={tag} value={tag}>
                #{tag}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800" role="group" aria-label="Sort order">
              <button
                type="button"
                onClick={() => setSortBy('newest')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  sortBy === 'newest'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Newest
              </button>
              <button
                type="button"
                onClick={() => setSortBy('upvoted')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  sortBy === 'upvoted'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Most Upvoted
              </button>
            </div>

            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Reset filters
              </button>
            )}
          </div>

          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800" role="group" aria-label="Layout view">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-2xl p-6 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {loading && !error && (
        <div className={viewMode === 'grid' ? 'grid md:grid-cols-2 lg:grid-cols-3 gap-6' : 'space-y-4'}>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className={`${viewMode === 'grid' ? 'h-56' : 'h-32'} rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse`}
            />
          ))}
        </div>
      )}

      {!loading && !error && filtered.length === 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-2">
            {hasFilters ? 'No matching problem statements' : 'No published problem statements yet'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto mb-6">
            {hasFilters
              ? 'Try widening your search terms or clearing the active filters.'
              : 'Submit a challenge to get the portal started. Once approved, it appears here.'}
          </p>
          {hasFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="px-5 py-2.5 text-sm font-semibold rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Clear Filters
            </button>
          ) : (
            <Link
              to="/form"
              className="inline-flex items-center px-5 py-2.5 text-sm font-semibold rounded-xl bg-blue-700 hover:bg-blue-800 text-white transition-colors"
            >
              Open Google Form
            </Link>
          )}
        </div>
      )}

      {!loading && !error && pagedItems.length > 0 && (
        <>
          <div className={viewMode === 'grid' ? 'grid md:grid-cols-2 lg:grid-cols-3 gap-6' : 'space-y-4'}>
            {pagedItems.map((problem) => (
              <ProblemCard key={problem.id} problem={problem} view={viewMode} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="mt-10 flex items-center justify-center gap-2">
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Previous
              </button>
              <span className="px-3 text-sm font-mono tabular-nums text-slate-600 dark:text-slate-400">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page === totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
