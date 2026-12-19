import { CheckCircle2, Clock, ShieldCheck, XCircle } from 'lucide-react';
import type { ProblemDifficulty, ProblemStatus } from '../types/problem';

export function statusTextClass(status: ProblemStatus): string {
  switch (status) {
    case 'Approved':
      return 'text-blue-700 dark:text-blue-400';
    case 'Solved':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'Rejected':
      return 'text-rose-700 dark:text-rose-400';
    case 'Pending':
    default:
      return 'text-amber-700 dark:text-amber-400';
  }
}

export function StatusLabel({ status }: { status: ProblemStatus }) {
  const Icon =
    status === 'Solved'
      ? CheckCircle2
      : status === 'Approved'
        ? ShieldCheck
        : status === 'Rejected'
          ? XCircle
          : Clock;

  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap ${statusTextClass(status)}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function difficultyTextClass(difficulty: ProblemDifficulty): string {
  switch (difficulty) {
    case 'Easy':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'Hard':
      return 'text-rose-700 dark:text-rose-400';
    case 'Medium':
    default:
      return 'text-amber-700 dark:text-amber-400';
  }
}
