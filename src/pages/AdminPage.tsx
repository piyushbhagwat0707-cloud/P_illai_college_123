import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Pencil,
  Plus,
  Search,
  Sun,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { StatusLabel, difficultyTextClass } from '../components/ProblemMeta';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  createProblemSubmission,
  deleteProblemAdmin,
  exportProblemsToCsv,
  fetchAllProblemsAdmin,
  fetchProblemContact,
  generateProblemId,
  updateProblemAdmin,
  uploadAttachmentFile,
} from '../lib/problemsService';
import {
  DEFAULT_PORTAL_SETTINGS,
  fetchPortalSettings,
  isValidGoogleFormUrl,
  savePortalSettings,
  toEmbeddableGoogleFormUrl,
} from '../lib/settingsService';
import {
  CATEGORIES,
  DIFFICULTIES,
  EMAIL_PATTERN,
  MAX_DESCRIPTION_LENGTH,
  MAX_OUTCOME_LENGTH,
  MAX_TARGET_USERS_LENGTH,
  MAX_TITLE_LENGTH,
  STATUSES,
  formatFileSize,
  formatShortDate,
  parseTags,
  validateAttachmentFile,
  type Problem,
  type ProblemCategory,
  type ProblemContact,
  type ProblemDifficulty,
  type ProblemStatus,
} from '../types/problem';

interface AdminServerStatus {
  envConfigured: boolean;
  claimed: boolean;
  emailConfigured: boolean;
}

type AdminTab = 'manage' | 'upload' | 'form';

export function AdminPage() {
  const { user, isFirebaseAdmin, adminToken, adminEmail, setAdminToken, signInWithGoogle, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [serverStatus, setServerStatus] = useState<AdminServerStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [emailInput, setEmailInput] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);
  const [gateSubmitting, setGateSubmitting] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('manage');
  const [problems, setProblems] = useState<Problem[]>([]);
  const [contacts, setContacts] = useState<Record<string, ProblemContact | null>>({});
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [filterStatus, setFilterStatus] = useState<'All' | ProblemStatus>('All');
  const [searchText, setSearchText] = useState('');

  // Upload Problem Statement form state (Admin only)
  const [upTitle, setUpTitle] = useState('');
  const [upCategory, setUpCategory] = useState<ProblemCategory>('Healthcare');
  const [upDifficulty, setUpDifficulty] = useState<ProblemDifficulty>('Medium');
  const [upStatus, setUpStatus] = useState<ProblemStatus>('Approved');
  const [upDescription, setUpDescription] = useState('');
  const [upTargetUsers, setUpTargetUsers] = useState('');
  const [upOutcome, setUpOutcome] = useState('');
  const [upOrg, setUpOrg] = useState('PHCASC Organizing Committee');
  const [upTags, setUpTags] = useState('');
  const [upFile, setUpFile] = useState<File | null>(null);
  const [upFileError, setUpFileError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // Edit modal state
  const [editing, setEditing] = useState<Problem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<ProblemCategory>('Healthcare');
  const [editDifficulty, setEditDifficulty] = useState<ProblemDifficulty>('Medium');
  const [editStatus, setEditStatus] = useState<ProblemStatus>('Approved');
  const [editDescription, setEditDescription] = useState('');
  const [editTargetUsers, setEditTargetUsers] = useState('');
  const [editOutcome, setEditOutcome] = useState('');
  const [editOrg, setEditOrg] = useState('');
  const [editTags, setEditTags] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation modal state
  const [deletingTarget, setDeletingTarget] = useState<Problem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Google Form settings state
  const [formUrl, setFormUrl] = useState('');
  const [formTitle, setFormTitle] = useState(DEFAULT_PORTAL_SETTINGS.googleFormTitle);
  const [formDescription, setFormDescription] = useState(DEFAULT_PORTAL_SETTINGS.googleFormDescription);
  const [savingForm, setSavingForm] = useState(false);

  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/admin/status')
      .then((res) => res.json() as Promise<AdminServerStatus>)
      .then(setServerStatus)
      .catch(() => setServerStatus({ envConfigured: false, claimed: false, emailConfigured: false }))
      .finally(() => setStatusLoading(false));
  }, []);

  const loadData = useCallback(async () => {
    if (!adminToken || !isFirebaseAdmin) return;
    setLoadingData(true);
    setDataError(null);
    try {
      const [list, settings] = await Promise.all([fetchAllProblemsAdmin(), fetchPortalSettings()]);
      setProblems(list);
      setFormUrl(settings.googleFormUrl);
      setFormTitle(settings.googleFormTitle);
      setFormDescription(settings.googleFormDescription);
    } catch {
      setDataError('Unable to load admin data. Ensure you are signed in with an authorized admin account.');
    } finally {
      setLoadingData(false);
    }
  }, [adminToken, isFirebaseAdmin]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function showNotice(msg: string) {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 3500);
  }

  function handleSignOutAdmin() {
    setAdminToken(null);
    void fetch('/api/admin/logout', { method: 'POST' });
  }

  async function handleGateSubmit(e: FormEvent) {
    e.preventDefault();
    setGateError(null);

    const trimmedEmail = emailInput.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setGateError('Please enter a valid admin email address.');
      return;
    }

    const needsSetup = serverStatus && !serverStatus.envConfigured && !serverStatus.claimed;
    if (needsSetup) {
      if (password.length < 8) {
        setGateError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setGateError('Passwords do not match.');
        return;
      }
    } else if (!password) {
      setGateError('Please enter your password.');
      return;
    }

    setGateSubmitting(true);
    try {
      const endpoint = needsSetup ? '/api/admin/setup' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, password }),
      });
      const data = (await res.json()) as { token?: string; email?: string; error?: string };
      if (!res.ok || !data.token) {
        setGateError(data.error || 'Invalid admin email or password.');
        return;
      }
      setAdminToken(data.token, data.email ?? trimmedEmail);
      setPassword('');
      setConfirmPassword('');
      if (needsSetup) {
        setServerStatus((prev) => (prev ? { ...prev, claimed: true } : prev));
      }
    } catch {
      setGateError('Unable to reach the admin authentication service.');
    } finally {
      setGateSubmitting(false);
    }
  }

  function onUploadFileChange(e: ChangeEvent<HTMLInputElement>) {
    setUpFileError(null);
    const chosen = e.target.files?.[0] ?? null;
    if (!chosen) {
      setUpFile(null);
      return;
    }
    const err = validateAttachmentFile(chosen);
    if (err) {
      setUpFileError(err);
      setUpFile(null);
      return;
    }
    setUpFile(chosen);
  }

  async function handleUploadProblem(e: FormEvent) {
    e.preventDefault();
    setDataError(null);
    if (!user) return;

    const trimmedTitle = upTitle.trim();
    const trimmedDesc = upDescription.trim();
    if (trimmedTitle.length < 5 || trimmedTitle.length > MAX_TITLE_LENGTH) {
      setDataError(`Title must be between 5 and ${MAX_TITLE_LENGTH} characters.`);
      return;
    }
    if (trimmedDesc.length < 20 || trimmedDesc.length > MAX_DESCRIPTION_LENGTH) {
      setDataError('Description must be at least 20 characters.');
      return;
    }
    if (upFileError) {
      setDataError(upFileError);
      return;
    }

    setUploading(true);
    try {
      const problemId = generateProblemId();
      let attachmentMeta: { url: string; name: string; type: string; size: number } | null = null;
      let storageWarning: string | undefined;

      if (upFile) {
        const uploaded = await uploadAttachmentFile(problemId, upFile);
        attachmentMeta = {
          url: uploaded.url,
          name: uploaded.name,
          type: uploaded.type,
          size: uploaded.size,
        };
        storageWarning = uploaded.storageWarning;
      }

      const tags = parseTags(upTags);
      await createProblemSubmission({
        id: problemId,
        title: trimmedTitle,
        category: upCategory,
        description: trimmedDesc,
        targetUsers: upTargetUsers.trim(),
        expectedOutcome: upOutcome.trim(),
        difficulty: upDifficulty,
        tags,
        status: upStatus,
        submitterName: (user.displayName || 'Admin').slice(0, 100),
        submitterEmail: user.email || '',
        organization: upOrg.trim(),
        wantsEmailConfirmation: false,
        authorUid: user.uid,
        attachment: attachmentMeta,
      });

      setUpTitle('');
      setUpDescription('');
      setUpTargetUsers('');
      setUpOutcome('');
      setUpTags('');
      setUpFile(null);
      setUpStatus('Approved');
      if (fileInputRef.current) fileInputRef.current.value = '';

      await loadData();
      setActiveTab('manage');
      showNotice(
        storageWarning
          ? `Uploaded ${problemId} (${upStatus}). Note: enable Firebase Storage for file downloads.`
          : `Uploaded ${problemId} and set status to ${upStatus}.`
      );
    } catch {
      setDataError('Failed to upload problem statement. Please try again.');
    } finally {
      setUploading(false);
    }
  }

  async function handleSaveGoogleForm(e: FormEvent) {
    e.preventDefault();
    setDataError(null);
    if (!isValidGoogleFormUrl(formUrl)) {
      setDataError('Please enter a valid Google Form URL starting with https://docs.google.com/forms/ or https://forms.gle/.');
      return;
    }
    setSavingForm(true);
    try {
      await savePortalSettings({
        googleFormUrl: formUrl.trim(),
        googleFormTitle: formTitle.trim() || DEFAULT_PORTAL_SETTINGS.googleFormTitle,
        googleFormDescription: formDescription.trim(),
      });
      showNotice('Google Form saved and updated for all participants.');
    } catch {
      setDataError('Failed to save Google Form settings.');
    } finally {
      setSavingForm(false);
    }
  }

  async function handleQuickStatus(problem: Problem, nextStatus: ProblemStatus) {
    try {
      await updateProblemAdmin(problem.id, { status: nextStatus });
      setProblems((prev) =>
        prev.map((p) => (p.id === problem.id ? { ...p, status: nextStatus } : p))
      );
      showNotice(`${problem.id} marked as ${nextStatus}.`);
    } catch {
      setDataError(`Failed to update ${problem.id}.`);
    }
  }

  function openEditModal(problem: Problem) {
    setEditing(problem);
    setEditTitle(problem.title);
    setEditCategory(problem.category);
    setEditDifficulty(problem.difficulty);
    setEditStatus(problem.status);
    setEditDescription(problem.description);
    setEditTargetUsers(problem.targetUsers);
    setEditOutcome(problem.expectedOutcome);
    setEditOrg(problem.organization);
    setEditTags(problem.tags.join(', '));
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    try {
      const tags = parseTags(editTags);
      await updateProblemAdmin(editing.id, {
        title: editTitle.trim(),
        category: editCategory,
        difficulty: editDifficulty,
        status: editStatus,
        description: editDescription.trim(),
        targetUsers: editTargetUsers.trim(),
        expectedOutcome: editOutcome.trim(),
        organization: editOrg.trim(),
        tags,
      });
      setProblems((prev) =>
        prev.map((p) =>
          p.id === editing.id
            ? {
                ...p,
                title: editTitle.trim(),
                category: editCategory,
                difficulty: editDifficulty,
                status: editStatus,
                description: editDescription.trim(),
                targetUsers: editTargetUsers.trim(),
                expectedOutcome: editOutcome.trim(),
                organization: editOrg.trim(),
                tags,
              }
            : p
        )
      );
      showNotice(`Saved changes to ${editing.id}.`);
      setEditing(null);
    } catch {
      setDataError(`Failed to save changes for ${editing.id}.`);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingTarget) return;
    setDeleting(true);
    try {
      await deleteProblemAdmin(deletingTarget.id);
      setProblems((prev) => prev.filter((p) => p.id !== deletingTarget.id));
      showNotice(`Deleted ${deletingTarget.id}.`);
      setDeletingTarget(null);
    } catch {
      setDataError(`Failed to delete ${deletingTarget.id}.`);
    } finally {
      setDeleting(false);
    }
  }

  async function handleExportCsv() {
    setExporting(true);
    try {
      const contactEntries = await Promise.all(
        problems.map(async (p) => {
          if (p.id in contacts) return [p.id, contacts[p.id]] as const;
          const contact = await fetchProblemContact(p.id);
          return [p.id, contact] as const;
        })
      );
      const nextContacts: Record<string, ProblemContact | null> = { ...contacts };
      for (const [id, c] of contactEntries) nextContacts[id] = c;
      setContacts(nextContacts);
      exportProblemsToCsv(problems, nextContacts);
      showNotice(`Exported ${problems.length} problems to CSV.`);
    } catch {
      setDataError('Failed to export CSV data.');
    } finally {
      setExporting(false);
    }
  }

  const counts = useMemo(() => {
    const map = { total: problems.length, Approved: 0, Pending: 0, Solved: 0, Rejected: 0 };
    for (const p of problems) map[p.status] += 1;
    return map;
  }, [problems]);

  const filtered = useMemo(() => {
    const needle = searchText.trim().toLowerCase();
    return problems.filter((p) => {
      if (filterStatus !== 'All' && p.status !== filterStatus) return false;
      if (needle) {
        const hay = `${p.id} ${p.title} ${p.category} ${p.submitterName} ${p.organization}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [problems, filterStatus, searchText]);

  const embedPreviewUrl = toEmbeddableGoogleFormUrl(formUrl);

  // Loading state (standalone dark/light canvas)
  if (statusLoading) {
    return (
      <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md h-80 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
      </div>
    );
  }

  // Standalone Login / First-Run Setup Page (email + password)
  if (!adminToken) {
    const needsSetup = serverStatus && !serverStatus.envConfigured && !serverStatus.claimed;
    return (
      <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
        {/* Minimal standalone top bar */}
        <div className="px-4 sm:px-6 h-16 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Public Site</span>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        <div className="flex-1 flex items-center justify-center px-4 py-12 animate-fade-up">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 shadow-sm">
            <div className="flex items-center gap-3 mb-6">
              <img
                src="/assets/aistudio/WhatsApp_Image_2026-12-19_at_11.21.25_0ff0f3c0.jpeg"
                alt="Hackocolypse logo"
                referrerPolicy="no-referrer"
                className="h-11 w-11 rounded-full object-cover bg-slate-950 shrink-0"
              />
              <div>
                <p className="text-lg font-bold text-slate-900 dark:text-white leading-tight">
                  Admin Panel
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  PHCASC Hackocolypse Console
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white mb-1">
              <Lock className="h-4 w-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />
              <h1>{needsSetup ? 'Create Admin Login' : 'Sign In'}</h1>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mb-6 leading-relaxed">
              {needsSetup
                ? 'First-run setup: choose your admin email and password (8+ characters). Override anytime via ADMIN_EMAIL and ADMIN_PASSCODE in server secrets.'
                : 'Enter your admin email and password to manage problem statements and the Google Form.'}
            </p>

            {gateError && (
              <div
                role="alert"
                className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200"
              >
                {gateError}
              </div>
            )}

            <form onSubmit={(e) => void handleGateSubmit(e)} className="space-y-4">
              <div>
                <label htmlFor="admin-email" className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
                  Admin Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="admin@phcasc.edu"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label htmlFor="admin-pw" className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
                  {needsSetup ? 'New Password' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    id="admin-pw"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={needsSetup ? 'new-password' : 'current-password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={needsSetup ? 'Minimum 8 characters' : 'Enter your password'}
                    className="w-full pl-3.5 pr-11 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {needsSetup && (
                <div>
                  <label htmlFor="admin-pw-confirm" className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    id="admin-pw-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={gateSubmitting}
                className="w-full py-2.5 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {gateSubmitting ? 'Signing in...' : needsSetup ? 'Create Admin Account & Enter' : 'Sign In to Admin Panel'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // Gate 2: Require verified Google admin account for Firestore write permissions
  if (!user || !isFirebaseAdmin) {
    return (
      <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
            Verify Database Admin Access
          </h1>
          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mb-3">
            Signed into panel as {adminEmail || 'admin'}
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
            {user
              ? `Your Google account (${user.email}) is not authorized to modify database records yet. Sign in with the authorized admin Google account to unlock uploads and editing.`
              : 'Sign in once with your authorized admin Google account so the database allows you to upload problems and update the Google Form link.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Sign in with Google</span>
            </button>
            <button
              type="button"
              onClick={() => {
                handleSignOutAdmin();
                if (user) void logout();
              }}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard; count?: number }[] = [
    { id: 'manage', label: 'Manage Problems', icon: LayoutDashboard, count: counts.total },
    { id: 'upload', label: 'Upload Problem', icon: Plus },
    { id: 'form', label: 'Google Form', icon: FileSpreadsheet },
  ];

  const pageTitle =
    activeTab === 'upload'
      ? 'Upload Problem Statement'
      : activeTab === 'form'
        ? 'Google Form Settings'
        : 'Manage Problems';

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800">
          <img
            src="/assets/aistudio/WhatsApp_Image_2026-12-19_at_11.21.25_0ff0f3c0.jpeg"
            alt="Hackocolypse logo"
            referrerPolicy="no-referrer"
            className="h-8 w-8 rounded-full object-cover bg-slate-950 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">Hackocolypse</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Admin Console</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Admin navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </span>
                {typeof item.count === 'number' && (
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 space-y-1">
            <button
              type="button"
              disabled={exporting || problems.length === 0}
              onClick={() => void handleExportCsv()}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{exporting ? 'Exporting...' : 'Export CSV'}</span>
            </button>

            <Link
              to="/"
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>View Public Site</span>
            </Link>
          </div>
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="text-xs">
            <p className="text-slate-500 dark:text-slate-400">Signed in as</p>
            <p className="font-medium text-slate-900 dark:text-white truncate">
              {adminEmail || user.email}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={handleSignOutAdmin}
              className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full flex flex-col border-r border-slate-200 dark:border-slate-800">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="text-sm font-bold text-slate-900 dark:text-white">Admin Console</span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close menu"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setSidebarOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium cursor-pointer ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <Link
                to="/"
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>View Public Site</span>
              </Link>
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <p className="text-xs text-slate-500 truncate">{adminEmail || user.email}</p>
              <button
                type="button"
                onClick={handleSignOutAdmin}
                className="w-full py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 sm:px-8 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer shrink-0"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white truncate">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('upload')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Upload Problem
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto">
          {feedback && (
            <div role="status" className="mb-5 px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-800 dark:text-emerald-200">
              {feedback}
            </div>
          )}

          {dataError && (
            <div role="alert" className="mb-5 px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{dataError}</span>
            </div>
          )}

          {/* TAB: UPLOAD PROBLEM STATEMENT */}
          {activeTab === 'upload' && (
            <form
              onSubmit={(e) => void handleUploadProblem(e)}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 max-w-4xl space-y-5"
            >
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Items published with status <strong>Approved</strong> appear immediately on the public site.
              </p>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="up-title" className="text-sm font-semibold text-slate-900 dark:text-white">
                    Title <span className="text-rose-600">*</span>
                  </label>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {upTitle.length}/{MAX_TITLE_LENGTH}
                  </span>
                </div>
                <input
                  id="up-title"
                  type="text"
                  required
                  maxLength={MAX_TITLE_LENGTH}
                  value={upTitle}
                  onChange={(e) => setUpTitle(e.target.value)}
                  placeholder="e.g., Smart attendance tracking with privacy-first verification"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="up-cat" className="block text-sm font-semibold text-slate-900 dark:text-white mb-1.5">
                    Category
                  </label>
                  <select
                    id="up-cat"
                    value={upCategory}
                    onChange={(e) => setUpCategory(e.target.value as ProblemCategory)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="up-diff" className="block text-sm font-semibold text-slate-900 dark:text-white mb-1.5">
                    Difficulty
                  </label>
                  <select
                    id="up-diff"
                    value={upDifficulty}
                    onChange={(e) => setUpDifficulty(e.target.value as ProblemDifficulty)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {DIFFICULTIES.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="up-status" className="block text-sm font-semibold text-slate-900 dark:text-white mb-1.5">
                    Status
                  </label>
                  <select
                    id="up-status"
                    value={upStatus}
                    onChange={(e) => setUpStatus(e.target.value as ProblemStatus)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="up-desc" className="block text-sm font-semibold text-slate-900 dark:text-white mb-1.5">
                  Problem Description <span className="text-rose-600">*</span>
                </label>
                <textarea
                  id="up-desc"
                  rows={6}
                  required
                  maxLength={MAX_DESCRIPTION_LENGTH}
                  value={upDescription}
                  onChange={(e) => setUpDescription(e.target.value)}
                  placeholder="Write the full problem statement clearly for participants..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="up-users" className="block text-sm font-semibold text-slate-900 dark:text-white mb-1.5">
                    Target Users (optional)
                  </label>
                  <textarea
                    id="up-users"
                    rows={2}
                    maxLength={MAX_TARGET_USERS_LENGTH}
                    value={upTargetUsers}
                    onChange={(e) => setUpTargetUsers(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="up-outcome" className="block text-sm font-semibold text-slate-900 dark:text-white mb-1.5">
                    Expected Outcome (optional)
                  </label>
                  <textarea
                    id="up-outcome"
                    rows={2}
                    maxLength={MAX_OUTCOME_LENGTH}
                    value={upOutcome}
                    onChange={(e) => setUpOutcome(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="up-org" className="block text-sm font-semibold text-slate-900 dark:text-white mb-1.5">
                    Organization / Track Lead
                  </label>
                  <input
                    id="up-org"
                    type="text"
                    value={upOrg}
                    onChange={(e) => setUpOrg(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="up-tags" className="block text-sm font-semibold text-slate-900 dark:text-white mb-1.5">
                    Tags (comma-separated)
                  </label>
                  <input
                    id="up-tags"
                    type="text"
                    value={upTags}
                    onChange={(e) => setUpTags(e.target.value)}
                    placeholder="ai, mobile, web"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div>
                <span className="block text-sm font-semibold text-slate-900 dark:text-white mb-1.5">
                  Optional File Attachment (PDF, DOCX, or image, max 10 MB)
                </span>
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/60">
                  {upFile ? (
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="h-5 w-5 text-blue-700 dark:text-blue-400 shrink-0" />
                      <span className="text-sm font-medium text-slate-900 dark:text-white truncate">{upFile.name}</span>
                      <span className="text-xs font-mono text-slate-500">{formatFileSize(upFile.size)}</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                      <Upload className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                      <span>Attach a PDF brief, image, or DOCX file (optional).</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 shrink-0">
                    {upFile && (
                      <button
                        type="button"
                        onClick={() => {
                          setUpFile(null);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Choose File
                    </button>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,.gif"
                    onChange={onUploadFileChange}
                    className="hidden"
                  />
                </div>
                {upFileError && <p className="mt-1.5 text-xs text-rose-600">{upFileError}</p>}
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('manage')}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>{uploading ? 'Publishing...' : 'Publish Problem Statement'}</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB: GOOGLE FORM SETTINGS */}
          {activeTab === 'form' && (
            <div className="space-y-6">
              <form
                onSubmit={(e) => void handleSaveGoogleForm(e)}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 max-w-4xl space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Paste your Google Form URL to embed it on the public Problems page and Google Form tab.
                  </p>
                  {formUrl && isValidGoogleFormUrl(formUrl) && (
                    <a
                      href={formUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      Test link
                    </a>
                  )}
                </div>

                <div>
                  <label htmlFor="admin-gf-url" className="block text-sm font-semibold text-slate-900 dark:text-white mb-1.5">
                    Google Form URL
                  </label>
                  <input
                    id="admin-gf-url"
                    type="url"
                    value={formUrl}
                    onChange={(e) => setFormUrl(e.target.value)}
                    placeholder="https://docs.google.com/forms/d/e/.../viewform"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="admin-gf-title" className="block text-sm font-semibold text-slate-900 dark:text-white mb-1.5">
                      Heading
                    </label>
                    <input
                      id="admin-gf-title"
                      type="text"
                      maxLength={120}
                      value={formTitle}
                      onChange={(e) => setFormTitle(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-gf-desc" className="block text-sm font-semibold text-slate-900 dark:text-white mb-1.5">
                      Short Description
                    </label>
                    <input
                      id="admin-gf-desc"
                      type="text"
                      maxLength={500}
                      value={formDescription}
                      onChange={(e) => setFormDescription(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={savingForm}
                    className="px-6 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                  >
                    {savingForm ? 'Saving...' : 'Save Google Form'}
                  </button>
                </div>
              </form>

              {embedPreviewUrl && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 max-w-4xl">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
                    Live Embed Preview
                  </p>
                  <iframe
                    src={embedPreviewUrl}
                    title="Google Form Preview"
                    className="w-full h-[540px] rounded-xl bg-white border border-slate-200 dark:border-slate-800"
                  />
                </div>
              )}
            </div>
          )}

          {/* TAB: MANAGE PROBLEMS */}
          {activeTab === 'manage' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 mb-6">
                {([
                  ['Total', counts.total],
                  ['Approved', counts.Approved],
                  ['Pending', counts.Pending],
                  ['Solved', counts.Solved],
                  ['Rejected', counts.Rejected],
                ] as const).map(([label, val]) => (
                  <div
                    key={label}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4"
                  >
                    <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
                    <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                      {val}
                    </p>
                  </div>
                ))}
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  {(['All', ...STATUSES] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setFilterStatus(status)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        filterStatus === status
                          ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>

                <div className="relative md:w-72">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" aria-hidden="true" />
                  <input
                    type="search"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Search problems..."
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                {loadingData ? (
                  <div className="p-8 space-y-3">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
                    ))}
                  </div>
                ) : filtered.length === 0 ? (
                  <div className="p-12 text-center">
                    <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
                      No problem statements found.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('upload')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Upload First Problem
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="py-3 px-4">ID &amp; Title</th>
                          <th className="py-3 px-4">Track</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Votes</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filtered.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                            <td className="py-3.5 px-4 max-w-md">
                              <Link
                                to={`/problems/${encodeURIComponent(p.id)}`}
                                className="font-semibold text-slate-900 dark:text-white hover:text-blue-700 dark:hover:text-blue-400 line-clamp-1"
                              >
                                {p.title}
                              </Link>
                              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                {p.id} · {formatShortDate(p.createdAt)}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                              <span className="text-slate-800 dark:text-slate-200 font-medium">{p.category}</span>
                              <span className="mx-1 text-slate-400">·</span>
                              <span className={difficultyTextClass(p.difficulty)}>{p.difficulty}</span>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <StatusLabel status={p.status} />
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {p.upvoteCount}
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="flex items-center justify-end gap-1">
                                {p.status !== 'Approved' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleQuickStatus(p, 'Approved')}
                                    title="Approve"
                                    aria-label={`Approve ${p.id}`}
                                    className="p-2 rounded-lg text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-4 w-4" />
                                  </button>
                                )}
                                {p.status !== 'Rejected' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleQuickStatus(p, 'Rejected')}
                                    title="Hide / Reject"
                                    aria-label={`Reject ${p.id}`}
                                    className="p-2 rounded-lg text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/60 cursor-pointer"
                                  >
                                    <XCircle className="h-4 w-4" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openEditModal(p)}
                                  title="Edit"
                                  aria-label={`Edit ${p.id}`}
                                  className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingTarget(p)}
                                  title="Delete"
                                  aria-label={`Delete ${p.id}`}
                                  className="p-2 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 cursor-pointer"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </main>
      </div>

      {/* Edit Modal */}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 sm:p-8">
            <div className="flex items-center justify-between gap-4 mb-6">
              <h2 id="edit-modal-title" className="text-xl font-bold text-slate-900 dark:text-white">
                Edit {editing.id}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close modal"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Title</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Category</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as ProblemCategory)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Difficulty</label>
                  <select
                    value={editDifficulty}
                    onChange={(e) => setEditDifficulty(e.target.value as ProblemDifficulty)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    {DIFFICULTIES.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as ProblemStatus)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Description</label>
                <textarea
                  rows={5}
                  required
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Target Users</label>
                  <textarea
                    rows={2}
                    value={editTargetUsers}
                    onChange={(e) => setEditTargetUsers(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Expected Outcome</label>
                  <textarea
                    rows={2}
                    value={editOutcome}
                    onChange={(e) => setEditOutcome(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Organization</label>
                  <input
                    type="text"
                    value={editOrg}
                    onChange={(e) => setEditOrg(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Tags (comma-separated)</label>
                  <input
                    type="text"
                    value={editTags}
                    onChange={(e) => setEditTags(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2 text-sm font-semibold rounded-xl bg-blue-700 hover:bg-blue-800 text-white cursor-pointer disabled:opacity-60"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
              Delete {deletingTarget.id}?
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
              This permanently removes <strong>{deletingTarget.title}</strong>. This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeletingTarget(null)}
                className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 text-sm font-semibold rounded-xl bg-rose-600 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
