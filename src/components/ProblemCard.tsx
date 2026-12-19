import { ArrowUp, MessageSquare, Paperclip } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatShortDate, type Problem } from '../types/problem';
import { StatusLabel, difficultyTextClass } from './ProblemMeta';

interface ProblemCardProps {
  problem: Problem;
  view?: 'grid' | 'list';
}

export function ProblemCard({ problem, view = 'grid' }: ProblemCardProps) {
  const snippet =
    problem.description.length > (view === 'list' ? 220 : 145)
      ? `${problem.description.slice(0, view === 'list' ? 220 : 145).trim()}...`
      : problem.description;

  return (
    <article
      className={`group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 transition-all duration-150 hover:border-blue-300 dark:hover:border-blue-700 hover:shadow-sm ${
        view === 'list' ? 'flex flex-col md:flex-row md:items-start justify-between gap-6' : 'flex flex-col h-full'
      }`}
    >
      <div className="min-w-0 flex-1">
        {/* Quiet unboxed metadata line */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mb-2.5">
          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
            {problem.id}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-medium text-slate-700 dark:text-slate-300">{problem.category}</span>
          <span aria-hidden="true">·</span>
          <span className={`font-medium ${difficultyTextClass(problem.difficulty)}`}>
            {problem.difficulty}
          </span>
          <span aria-hidden="true">·</span>
          <StatusLabel status={problem.status} />
        </div>

        <h3 className="text-lg font-semibold leading-snug text-slate-900 dark:text-white mb-2 group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
          <Link
            to={`/problems/${encodeURIComponent(problem.id)}`}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
          >
            {problem.title}
          </Link>
        </h3>

        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
          {snippet}
        </p>

        {problem.tags.length > 0 && (
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 truncate">
            {problem.tags.slice(0, 4).map((tag) => `#${tag}`).join('  ')}
          </p>
        )}
      </div>

      <div
        className={`pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400 ${
          view === 'list'
            ? 'md:pt-0 md:border-t-0 md:border-l md:pl-6 md:flex-col md:items-end md:justify-between md:min-w-[160px] shrink-0'
            : 'mt-auto'
        }`}
      >
        <div className="truncate">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            {problem.submitterName}
          </span>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span>{formatShortDate(problem.createdAt)}</span>
        </div>

        <div className="flex items-center gap-3.5 shrink-0 font-mono tabular-nums">
          <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200" title="Upvotes">
            <ArrowUp className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            {problem.upvoteCount}
          </span>
          <span className="inline-flex items-center gap-1" title="Comments">
            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
            {problem.commentCount}
          </span>
          {problem.hasAttachment && (
            <span className="inline-flex items-center gap-1" title="Attachment included">
              <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
