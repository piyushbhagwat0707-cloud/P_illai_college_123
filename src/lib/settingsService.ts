import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface PortalSettings {
  googleFormUrl: string;
  googleFormTitle: string;
  googleFormDescription: string;
}

export const DEFAULT_PORTAL_SETTINGS: PortalSettings = {
  googleFormUrl: '',
  googleFormTitle: 'Hackocolypse Registration & Submission Form',
  googleFormDescription:
    'Fill out the official Google Form below to register your team or share your submission details.',
};

const GOOGLE_FORM_URL_PATTERN = /^https:\/\/(docs\.google\.com\/forms\/|forms\.gle\/).+/;

export function isValidGoogleFormUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > 1000) return false;
  return GOOGLE_FORM_URL_PATTERN.test(trimmed);
}

/**
 * Converts a standard Google Form viewform URL to an embeddable iframe URL.
 * Returns null for shortened forms.gle links (which can't be reliably embedded in iframes).
 */
export function toEmbeddableGoogleFormUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (!trimmed.startsWith('https://docs.google.com/forms/')) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.pathname.endsWith('/formResponse')) {
      parsed.pathname = parsed.pathname.replace(/\/formResponse$/, '/viewform');
    }
    parsed.searchParams.set('embedded', 'true');
    return parsed.toString();
  } catch {
    return null;
  }
}

export async function fetchPortalSettings(): Promise<PortalSettings> {
  const path = 'settings/portal';
  try {
    const snap = await getDoc(doc(db, 'settings', 'portal'));
    if (!snap.exists()) return DEFAULT_PORTAL_SETTINGS;
    const data = snap.data();
    return {
      googleFormUrl: typeof data.googleFormUrl === 'string' ? data.googleFormUrl : '',
      googleFormTitle:
        typeof data.googleFormTitle === 'string' && data.googleFormTitle.trim()
          ? data.googleFormTitle
          : DEFAULT_PORTAL_SETTINGS.googleFormTitle,
      googleFormDescription:
        typeof data.googleFormDescription === 'string'
          ? data.googleFormDescription
          : DEFAULT_PORTAL_SETTINGS.googleFormDescription,
    };
  } catch {
    return DEFAULT_PORTAL_SETTINGS;
  }
}

export async function savePortalSettings(settings: PortalSettings): Promise<void> {
  const path = 'settings/portal';
  const cleanedUrl = settings.googleFormUrl.trim();
  if (!isValidGoogleFormUrl(cleanedUrl)) {
    throw new Error('Please enter a valid Google Form URL starting with https://docs.google.com/forms/ or https://forms.gle/.');
  }
  try {
    await setDoc(doc(db, 'settings', 'portal'), {
      googleFormUrl: cleanedUrl,
      googleFormTitle: settings.googleFormTitle.trim().slice(0, 120),
      googleFormDescription: settings.googleFormDescription.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
