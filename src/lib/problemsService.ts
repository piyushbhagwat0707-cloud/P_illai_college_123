import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from './firebase';
import {
  ID_PATTERN,
  type Problem,
  type ProblemCategory,
  type ProblemComment,
  type ProblemContact,
  type ProblemDifficulty,
  type ProblemStatus,
} from '../types/problem';

function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Timestamp) return value.toDate();
  if (typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate();
  }
  return null;
}

function mapProblem(docId: string, data: DocumentData): Problem {
  return {
    id: typeof data.id === 'string' ? data.id : docId,
    title: String(data.title ?? ''),
    category: (data.category ?? 'Other') as ProblemCategory,
    description: String(data.description ?? ''),
    targetUsers: String(data.targetUsers ?? ''),
    expectedOutcome: String(data.expectedOutcome ?? ''),
    difficulty: (data.difficulty ?? 'Medium') as ProblemDifficulty,
    tags: Array.isArray(data.tags) ? data.tags.map(String).slice(0, 10) : [],
    status: (data.status ?? 'Pending') as ProblemStatus,
    submitterName: String(data.submitterName ?? ''),
    organization: String(data.organization ?? ''),
    authorUid: String(data.authorUid ?? ''),
    upvoteCount: typeof data.upvoteCount === 'number' ? data.upvoteCount : 0,
    commentCount: typeof data.commentCount === 'number' ? data.commentCount : 0,
    hasAttachment: Boolean(data.hasAttachment),
    attachmentName: String(data.attachmentName ?? ''),
    attachmentType: String(data.attachmentType ?? ''),
    attachmentSize: typeof data.attachmentSize === 'number' ? data.attachmentSize : 0,
    attachmentUrl: String(data.attachmentUrl ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export function generateProblemId(): string {
  const year = new Date().getFullYear();
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < bytes.length; i += 1) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `PHC-${year}-${suffix}`;
}

export async function fetchPublicProblems(): Promise<Problem[]> {
  const path = 'problems';
  try {
    const q = query(
      collection(db, path),
      where('status', 'in', ['Approved', 'Solved']),
      limit(150)
    );
    const snapshot = await getDocs(q);
    const items = snapshot.docs.map((snap) => mapProblem(snap.id, snap.data()));
    return items.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserProblems(uid: string): Promise<Problem[]> {
  const path = 'problems';
  try {
    const q = query(
      collection(db, path),
      where('authorUid', '==', uid),
      limit(50)
    );
    const snapshot = await getDocs(q);
    const items = snapshot.docs.map((snap) => mapProblem(snap.id, snap.data()));
    return items.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllProblemsAdmin(): Promise<Problem[]> {
  const path = 'problems';
  try {
    const q = query(collection(db, path), limit(250));
    const snapshot = await getDocs(q);
    const items = snapshot.docs.map((snap) => mapProblem(snap.id, snap.data()));
    return items.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchProblemById(problemId: string): Promise<Problem | null> {
  if (!ID_PATTERN.test(problemId)) return null;
  const path = `problems/${problemId}`;
  try {
    const snap = await getDoc(doc(db, 'problems', problemId));
    if (!snap.exists()) return null;
    return mapProblem(snap.id, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchProblemContact(problemId: string): Promise<ProblemContact | null> {
  if (!ID_PATTERN.test(problemId)) return null;
  const path = `problems/${problemId}/private/contact`;
  try {
    const snap = await getDoc(doc(db, 'problems', problemId, 'private', 'contact'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      email: String(data.email ?? ''),
      authorUid: String(data.authorUid ?? ''),
      wantsEmailConfirmation: Boolean(data.wantsEmailConfirmation),
      createdAt: toDate(data.createdAt),
    };
  } catch {
    return null;
  }
}

export async function uploadAttachmentFile(
  problemId: string,
  file: File
): Promise<{
  url: string;
  name: string;
  type: string;
  size: number;
  storageWarning?: string;
}> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._\-]/g, '_').slice(0, 120);
  const storagePath = `attachments/${problemId}/${Date.now()}_${safeName}`;
  try {
    const fileRef = ref(storage, storagePath);
    await uploadBytes(fileRef, file, {
      contentType: file.type || 'application/octet-stream',
    });
    const url = await getDownloadURL(fileRef);
    return {
      url,
      name: file.name.slice(0, 200),
      type: (file.type || 'application/octet-stream').slice(0, 120),
      size: file.size,
    };
  } catch (error) {
    console.warn('Firebase Storage upload skipped:', error);
    return {
      url: '',
      name: file.name.slice(0, 200),
      type: (file.type || 'application/octet-stream').slice(0, 120),
      size: file.size,
      storageWarning:
        'Your problem statement was saved, but file storage is not enabled in the Firebase console yet. Enable Firebase Storage and apply storage.rules to allow file downloads.',
    };
  }
}

export interface CreateProblemInput {
  id: string;
  title: string;
  category: ProblemCategory;
  description: string;
  targetUsers: string;
  expectedOutcome: string;
  difficulty: ProblemDifficulty;
  tags: string[];
  status?: ProblemStatus;
  submitterName: string;
  submitterEmail: string;
  organization: string;
  wantsEmailConfirmation: boolean;
  authorUid: string;
  attachment: {
    url: string;
    name: string;
    type: string;
    size: number;
  } | null;
}

export async function createProblemSubmission(input: CreateProblemInput): Promise<void> {
  const path = `problems/${input.id}`;
  try {
    const batch = writeBatch(db);
    const problemRef = doc(db, 'problems', input.id);
    const contactRef = doc(db, 'problems', input.id, 'private', 'contact');

    batch.set(problemRef, {
      id: input.id,
      title: input.title,
      category: input.category,
      description: input.description,
      targetUsers: input.targetUsers,
      expectedOutcome: input.expectedOutcome,
      difficulty: input.difficulty,
      tags: input.tags.slice(0, 10),
      status: input.status ?? 'Approved',
      submitterName: input.submitterName,
      organization: input.organization,
      authorUid: input.authorUid,
      upvoteCount: 0,
      commentCount: 0,
      hasAttachment: Boolean(input.attachment),
      attachmentName: input.attachment?.name ?? '',
      attachmentType: input.attachment?.type ?? '',
      attachmentSize: input.attachment?.size ?? 0,
      attachmentUrl: input.attachment?.url ?? '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (input.submitterEmail) {
      batch.set(contactRef, {
        email: input.submitterEmail,
        authorUid: input.authorUid,
        wantsEmailConfirmation: input.wantsEmailConfirmation,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function checkUserUpvoted(problemId: string, uid: string): Promise<boolean> {
  if (!ID_PATTERN.test(problemId) || !ID_PATTERN.test(uid)) return false;
  try {
    const snap = await getDoc(doc(db, 'problems', problemId, 'upvotes', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function toggleProblemUpvote(
  problemId: string,
  uid: string,
  currentCount: number,
  currentlyUpvoted: boolean
): Promise<number> {
  const path = `problems/${problemId}/upvotes/${uid}`;
  try {
    const batch = writeBatch(db);
    const problemRef = doc(db, 'problems', problemId);
    const upvoteRef = doc(db, 'problems', problemId, 'upvotes', uid);
    const nextCount = currentlyUpvoted ? Math.max(0, currentCount - 1) : currentCount + 1;

    if (currentlyUpvoted) {
      batch.delete(upvoteRef);
    } else {
      batch.set(upvoteRef, {
        userId: uid,
        createdAt: serverTimestamp(),
      });
    }

    batch.update(problemRef, {
      upvoteCount: nextCount,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return nextCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchComments(problemId: string): Promise<ProblemComment[]> {
  if (!ID_PATTERN.test(problemId)) return [];
  const path = `problems/${problemId}/comments`;
  try {
    const q = query(
      collection(db, 'problems', problemId, 'comments'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((snap) => {
      const data = snap.data();
      return {
        id: String(data.id ?? snap.id),
        authorUid: String(data.authorUid ?? ''),
        authorName: String(data.authorName ?? 'Participant'),
        body: String(data.body ?? ''),
        createdAt: toDate(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addProblemComment(
  problemId: string,
  currentCommentCount: number,
  user: User,
  body: string
): Promise<ProblemComment> {
  const commentId = `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `problems/${problemId}/comments/${commentId}`;
  const authorName = (user.displayName || user.email?.split('@')[0] || 'Participant').slice(0, 100);
  const trimmedBody = body.trim().slice(0, 2000);

  try {
    const batch = writeBatch(db);
    const commentRef = doc(db, 'problems', problemId, 'comments', commentId);
    const problemRef = doc(db, 'problems', problemId);

    batch.set(commentRef, {
      id: commentId,
      authorUid: user.uid,
      authorName,
      body: trimmedBody,
      createdAt: serverTimestamp(),
    });

    batch.update(problemRef, {
      commentCount: currentCommentCount + 1,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      id: commentId,
      authorUid: user.uid,
      authorName,
      body: trimmedBody,
      createdAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteProblemComment(problemId: string, commentId: string): Promise<void> {
  const path = `problems/${problemId}/comments/${commentId}`;
  try {
    await deleteDoc(doc(db, 'problems', problemId, 'comments', commentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface AdminProblemUpdate {
  title?: string;
  category?: ProblemCategory;
  description?: string;
  targetUsers?: string;
  expectedOutcome?: string;
  difficulty?: ProblemDifficulty;
  tags?: string[];
  status?: ProblemStatus;
  organization?: string;
}

export async function updateProblemAdmin(
  problemId: string,
  updates: AdminProblemUpdate
): Promise<void> {
  const path = `problems/${problemId}`;
  try {
    await updateDoc(doc(db, 'problems', problemId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProblemAdmin(problemId: string): Promise<void> {
  const path = `problems/${problemId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'problems', problemId, 'private', 'contact'));
    batch.delete(doc(db, 'problems', problemId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function csvCell(value: unknown): string {
  const str = String(value ?? '');
  // Guard against spreadsheet formula injection
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function exportProblemsToCsv(
  problems: Problem[],
  contacts: Record<string, ProblemContact | null>
): void {
  const headers = [
    'ID',
    'Title',
    'Category',
    'Difficulty',
    'Status',
    'Description',
    'Target Users',
    'Expected Outcome',
    'Tags',
    'Submitter Name',
    'Submitter Email',
    'Organization',
    'Upvotes',
    'Comments',
    'Attachment Name',
    'Attachment URL',
    'Created At',
  ];

  const rows = problems.map((p) => [
    p.id,
    p.title,
    p.category,
    p.difficulty,
    p.status,
    p.description,
    p.targetUsers,
    p.expectedOutcome,
    p.tags.join('; '),
    p.submitterName,
    contacts[p.id]?.email ?? '',
    p.organization,
    p.upvoteCount,
    p.commentCount,
    p.attachmentName,
    p.attachmentUrl,
    p.createdAt ? p.createdAt.toISOString() : '',
  ]);

  const csvContent = [
    headers.map(csvCell).join(','),
    ...rows.map((row) => row.map(csvCell).join(',')),
  ].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `phcasc-hackocolypse-problems-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
