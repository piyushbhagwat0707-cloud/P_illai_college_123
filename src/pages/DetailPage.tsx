import {
  AlertCircle,
  ArrowLeft,
  ArrowUp,
  Download,
  ExternalLink,
  FileText,
  LogIn,
  MessageSquare,
  Send,
  Trash2,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { StatusLabel, difficultyTextClass } from '../components/ProblemMeta';
import { RichTextRenderer } from '../components/RichTextRenderer';
import { useAuth } from '../context/AuthContext';
import {
  addProblemComment,
  checkUserUpvoted,
  deleteProblemComment,
  fetchComments,
  fetchProblemById,
  toggleProblemUpvote,
} from '../lib/problemsService';
import {
  formatFileSize,
  formatShortDate,
  isSafeHttpUrl,
  type Problem,
  type ProblemComment,
} from '../types/problem';

export function DetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, isFirebaseAdmin, signInWithGoogle } = useAuth();

  const [problem, setProblem] = useState<Problem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [upvoted, setUpvoted] = useState(false);
  const [togglingVote, setTogglingVote] = useState(false);

  const [comments, setComments] = useState<ProblemComment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentError, setCommentError] = useState<string | null>(null);
  const [postingComment, setPostingComment] = useState(false);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      setError('Invalid problem statement link.');
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    fetchProblemById(id)
      .then((item) => {
        if (!active) return;
        if (!item) {
          setProblem(null);
          setError('Problem statement not found or still awaiting approval.');
          return;
        }
        setProblem(item);
      })
      .catch(() => {
        if (!active) return;
        setError('You may not have permission to view this problem statement yet.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!problem) return;
    if (problem.status !== 'Approved' && problem.status !== 'Solved' && !isFirebaseAdmin) {
      setComments([]);
      return;
    }
    let active = true;
    setLoadingComments(true);
    fetchComments(problem.id)
      .then((list) => {
        if (active) setComments(list);
      })
      .catch(() => {
        if (active) setComments([]);
      })
      .finally(() => {
        if (active) setLoadingComments(false);
      });
    return () => {
      active = false;
    };
  }, [problem?.id, problem?.status, isFirebaseAdmin]);

  useEffect(() => {
    if (!problem || !user) {
      setUpvoted(false);
      return;
    }
    let active = true;
    checkUserUpvoted(problem.id, user.uid).then((has) => {
      if (active) setUpvoted(has);
    });
    return () => {
      active = false;
    };
  }, [problem?.id, user]);

  const isPublic = problem?.status === 'Approved' || problem?.status === 'Solved';

  async function handleUpvote() {
    if (!problem || !isPublic || togglingVote) return;

    let activeUser = user;
    if (!activeUser) {
      activeUser = await signInWithGoogle();
      if (!activeUser) return;
    }

    setTogglingVote(true);
    try {
      const nextCount = await toggleProblemUpvote(
        problem.id,
        activeUser.uid,
        problem.upvoteCount,
        upvoted
      );
      setUpvoted((prev) => !prev);
      setProblem((prev) => (prev ? { ...prev, upvoteCount: nextCount } : prev));
    } catch {
      setCommentError('Unable to update upvote right now. Please try again.');
    } finally {
      setTogglingVote(false);
    }
  }

  async function handlePostComment(e: FormEvent) {
    e.preventDefault();
    if (!problem || !isPublic) return;
    setCommentError(null);

    const trimmed = commentText.trim();
    if (trimmed.length < 2) {
      setCommentError('Please write at least 2 characters.');
      return;
    }
    if (trimmed.length > 2000) {
      setCommentError('Comments cannot exceed 2000 characters.');
      return;
    }

    let activeUser = user;
    if (!activeUser) {
      activeUser = await signInWithGoogle();
      if (!activeUser) return;
    }

    setPostingComment(true);
    try {
      const created = await addProblemComment(problem.id, problem.commentCount, activeUser, trimmed);
      setComments((prev) => [created, ...prev]);
      setProblem((prev) => (prev ? { ...prev, commentCount: prev.commentCount + 1 } : prev));
      setCommentText('');
    } catch {
      setCommentError('Unable to post comment right now. Please try again.');
    } finally {
      setPostingComment(false);
    }
  }

  async function handleDeleteComment(commentId: string) {
    if (!problem) return;
    try {
      await deleteProblemComment(problem.id, commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch {
      setCommentError('Unable to delete this comment.');
    }
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-6">
        <div className="h-6 w-32 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        <div className="h-40 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
      </div>
    );
  }

  if (error || !problem) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10">
          <AlertCircle className="h-10 w-10 text-amber-600 mx-auto mb-3" aria-hidden="true" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
            Problem Statement Unavailable
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
            {error || 'This problem statement could not be found.'}
          </p>
          <Link
            to="/browse"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Browse</span>
          </Link>
        </div>
      </div>
    );
  }

  const safeAttachmentUrl = isSafeHttpUrl(problem.attachmentUrl) ? problem.attachmentUrl : '';
  const isImageAttachment = problem.attachmentType.startsWith('image/');
  const isPdfAttachment = problem.attachmentType === 'application/pdf';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 animate-fade-up">
      <div className="mb-6">
        <Link
          to="/browse"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Browse</span>
        </Link>
      </div>

      {/* Main Problem Card */}
      <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mb-3">
              <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200">
                {problem.id}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-slate-700 dark:text-slate-300">{problem.category}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${difficultyTextClass(problem.difficulty)}`}>
                {problem.difficulty}
              </span>
              <span aria-hidden="true">·</span>
              <StatusLabel status={problem.status} />
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
              {problem.title}
            </h1>

            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-3">
              Submitted by <span className="font-medium text-slate-800 dark:text-slate-200">{problem.submitterName}</span>
              {problem.organization ? ` · ${problem.organization}` : ''}
              {' · '}
              {formatShortDate(problem.createdAt)}
            </p>
          </div>

          <button
            type="button"
            disabled={!isPublic || togglingVote}
            onClick={() => void handleUpvote()}
            title={isPublic ? 'Upvote this problem statement' : 'Upvoting unlocks after approval'}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-semibold font-mono tabular-nums transition-colors shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              upvoted
                ? 'bg-blue-700 dark:bg-blue-600 border-blue-700 dark:border-blue-600 text-white'
                : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-blue-500'
            }`}
          >
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
            <span>{problem.upvoteCount}</span>
            <span className="font-sans text-xs">{upvoted ? 'Upvoted' : 'Upvote'}</span>
          </button>
        </div>

        <hr className="border-slate-200 dark:border-slate-800" />

        {/* Problem Description */}
        <section>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
            Problem Description
          </h2>
          <RichTextRenderer content={problem.description} />
        </section>

        {/* Target Users & Expected Outcome */}
        {(problem.targetUsers || problem.expectedOutcome) && (
          <div className="grid sm:grid-cols-2 gap-6 pt-4 border-t border-slate-200 dark:border-slate-800">
            {problem.targetUsers && (
              <section>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">
                  Who is affected / Target users
                </h2>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {problem.targetUsers}
                </p>
              </section>
            )}
            {problem.expectedOutcome && (
              <section>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">
                  Expected outcome or impact
                </h2>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {problem.expectedOutcome}
                </p>
              </section>
            )}
          </div>
        )}

        {/* Tags */}
        {problem.tags.length > 0 && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">Tags</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {problem.tags.map((tag) => (
                <Link
                  key={tag}
                  to={`/browse?tag=${encodeURIComponent(tag)}`}
                  className="mr-3 hover:text-blue-700 dark:hover:text-blue-400 hover:underline"
                >
                  #{tag}
                </Link>
              ))}
            </p>
          </div>
        )}

        {/* Attachment Preview / Download */}
        {problem.hasAttachment && (
          <section className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Attached File
            </h2>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-3 min-w-0">
                <FileText className="h-5 w-5 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {problem.attachmentName || 'Supporting document'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {formatFileSize(problem.attachmentSize)}
                    {problem.attachmentType ? ` · ${problem.attachmentType}` : ''}
                  </p>
                </div>
              </div>

              {safeAttachmentUrl ? (
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={safeAttachmentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    Open
                  </a>
                  <a
                    href={safeAttachmentUrl}
                    download={problem.attachmentName || true}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white transition-colors"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download
                  </a>
                </div>
              ) : (
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  File metadata saved; enable Firebase Storage to serve downloads.
                </p>
              )}
            </div>

            {safeAttachmentUrl && isImageAttachment && (
              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
                <img
                  src={safeAttachmentUrl}
                  alt={problem.attachmentName || 'Attached reference image'}
                  referrerPolicy="no-referrer"
                  className="max-h-96 w-full object-contain mx-auto"
                />
              </div>
            )}

            {safeAttachmentUrl && isPdfAttachment && (
              <iframe
                src={safeAttachmentUrl}
                title={problem.attachmentName || 'PDF preview'}
                className="w-full h-96 rounded-xl border border-slate-200 dark:border-slate-800 bg-white"
              />
            )}
          </section>
        )}
      </article>

      {/* Comments Section */}
      <section className="mt-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
        <div className="flex items-center gap-2 mb-6">
          <MessageSquare className="h-5 w-5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Discussion
          </h2>
          <span className="text-sm font-mono tabular-nums text-slate-500 dark:text-slate-400">
            ({comments.length})
          </span>
        </div>

        {!isPublic ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Discussion opens once this problem statement is approved by the review committee.
          </p>
        ) : (
          <>
            <form onSubmit={(e) => void handlePostComment(e)} className="mb-8 space-y-3">
              <label htmlFor="comment-box" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {user ? 'Add a question, insight, or team interest note' : 'Sign in with Google to join the discussion'}
              </label>
              <textarea
                id="comment-box"
                rows={3}
                maxLength={2000}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Share clarifying questions, suggested datasets, or feedback..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {commentError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{commentError}</p>
              )}
              <div className="flex items-center justify-end">
                <button
                  type="submit"
                  disabled={postingComment}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {user ? (
                    <>
                      <Send className="h-4 w-4" aria-hidden="true" />
                      <span>{postingComment ? 'Posting...' : 'Post Comment'}</span>
                    </>
                  ) : (
                    <>
                      <LogIn className="h-4 w-4" aria-hidden="true" />
                      <span>Sign in &amp; Comment</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {loadingComments ? (
              <div className="space-y-3">
                <div className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
                <div className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
              </div>
            ) : comments.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-6">
                No comments yet. Start the discussion above.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {comments.map((comment) => {
                  const canDelete = isFirebaseAdmin || (user && user.uid === comment.authorUid);
                  return (
                    <div key={comment.id} className="py-4 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {comment.authorName}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{formatShortDate(comment.createdAt)}</span>
                        </p>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteComment(comment.id)}
                            aria-label="Delete comment"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                        {comment.body}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
