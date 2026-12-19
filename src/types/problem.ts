import { z } from 'zod';

export const CATEGORIES = [
  'Healthcare',
  'Education',
  'Agriculture',
  'Fintech',
  'Environment',
  'Smart Cities',
  'Other',
] as const;

export const DIFFICULTIES = ['Easy', 'Medium', 'Hard'] as const;

export const STATUSES = ['Pending', 'Approved', 'Rejected', 'Solved'] as const;

export type ProblemCategory = (typeof CATEGORIES)[number];
export type ProblemDifficulty = (typeof DIFFICULTIES)[number];
export type ProblemStatus = (typeof STATUSES)[number];

export const MAX_TITLE_LENGTH = 120;
export const MAX_DESCRIPTION_LENGTH = 10000;
export const MAX_TARGET_USERS_LENGTH = 1000;
export const MAX_OUTCOME_LENGTH = 2000;
export const MAX_SUBMITTER_NAME_LENGTH = 100;
export const MAX_ORG_LENGTH = 150;
export const MAX_TAGS = 10;
export const MAX_TAG_LENGTH = 40;
export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_FILE_EXTENSIONS = ['.pdf', '.docx', '.png', '.jpg', '.jpeg', '.webp', '.gif'];
export const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
];

export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const ADMIN_EMAIL = 'piyushbhagwat0707@gmail.com';

export interface Problem {
  id: string;
  title: string;
  category: ProblemCategory;
  description: string;
  targetUsers: string;
  expectedOutcome: string;
  difficulty: ProblemDifficulty;
  tags: string[];
  status: ProblemStatus;
  submitterName: string;
  organization: string;
  authorUid: string;
  upvoteCount: number;
  commentCount: number;
  hasAttachment: boolean;
  attachmentName: string;
  attachmentType: string;
  attachmentSize: number;
  attachmentUrl: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface ProblemContact {
  email: string;
  authorUid: string;
  wantsEmailConfirmation: boolean;
  createdAt: Date | null;
}

export interface ProblemComment {
  id: string;
  authorUid: string;
  authorName: string;
  body: string;
  createdAt: Date | null;
}

export const problemFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, 'Title must be at least 5 characters.')
    .max(MAX_TITLE_LENGTH, `Title cannot exceed ${MAX_TITLE_LENGTH} characters.`),
  category: z.enum(CATEGORIES, { message: 'Please select a valid category.' }),
  description: z
    .string()
    .trim()
    .min(20, 'Please provide at least 20 characters describing the problem.')
    .max(MAX_DESCRIPTION_LENGTH, `Description cannot exceed ${MAX_DESCRIPTION_LENGTH} characters.`),
  targetUsers: z
    .string()
    .trim()
    .max(MAX_TARGET_USERS_LENGTH, `Target users cannot exceed ${MAX_TARGET_USERS_LENGTH} characters.`),
  expectedOutcome: z
    .string()
    .trim()
    .max(MAX_OUTCOME_LENGTH, `Expected outcome cannot exceed ${MAX_OUTCOME_LENGTH} characters.`),
  difficulty: z.enum(DIFFICULTIES, { message: 'Please choose a difficulty level.' }),
  tagsInput: z.string().max(450, 'Tags input is too long.'),
  submitterName: z
    .string()
    .trim()
    .min(2, 'Please enter your full name.')
    .max(MAX_SUBMITTER_NAME_LENGTH, `Name cannot exceed ${MAX_SUBMITTER_NAME_LENGTH} characters.`),
  submitterEmail: z
    .string()
    .trim()
    .regex(EMAIL_PATTERN, 'Please enter a valid email address.')
    .max(200, 'Email address is too long.'),
  organization: z
    .string()
    .trim()
    .max(MAX_ORG_LENGTH, `Organization cannot exceed ${MAX_ORG_LENGTH} characters.`),
  wantsEmailConfirmation: z.boolean(),
});

export type ProblemFormValues = z.infer<typeof problemFormSchema>;

export function parseTags(raw: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const part of raw.split(',')) {
    const cleaned = part.trim().slice(0, MAX_TAG_LENGTH);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(cleaned);
    if (tags.length >= MAX_TAGS) break;
  }
  return tags;
}

export function validateAttachmentFile(file: File): string | null {
  if (file.size > MAX_FILE_BYTES) {
    return 'File is larger than 10 MB. Please choose a smaller file.';
  }
  const lowerName = file.name.toLowerCase();
  const hasAllowedExt = ALLOWED_FILE_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const hasAllowedMime = !file.type || ALLOWED_MIME_TYPES.includes(file.type.toLowerCase());
  if (!hasAllowedExt || !hasAllowedMime) {
    return 'Only PDF, DOCX, PNG, JPG, WEBP, or GIF files are accepted.';
  }
  return null;
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatShortDate(date: Date | null): string {
  if (!date) return 'Just now';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function isSafeHttpUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
