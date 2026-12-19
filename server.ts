import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Ephemeral in-memory HMAC signing secret when none is supplied via env
const TOKEN_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

// First-run claimed admin password hash (used ONLY when process.env.ADMIN_PASSCODE is unset)
let claimedPasswordHash: string | null = null;
let claimedPasswordSalt: string | null = null;

function hashPassword(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString('hex');
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function createAdminToken(): string {
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', exp: Date.now() + TOKEN_TTL_MS }),
    'utf8'
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${signature}`;
}

function verifyAdminToken(token: string | undefined): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(payload)
    .digest('base64url');
  if (!safeEqual(signature, expectedSig)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === 'admin' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function requireAdminToken(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
  if (!verifyAdminToken(token)) {
    res.status(401).json({ error: 'Unauthorized admin session.' });
    return;
  }
  next();
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Lightweight per-IP rate limiter for email confirmation & admin login
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= maxRequests) return false;
  bucket.count += 1;
  return true;
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Check whether admin passcode is configured via env or claimed on first run
  app.get('/api/admin/status', (_req, res) => {
    const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    res.json({
      envConfigured,
      claimed: claimedPasswordHash !== null,
      emailConfigured: Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM),
    });
  });

  // One-time atomic first-run admin password setup (disabled whenever ADMIN_PASSCODE is set)
  app.post('/api/admin/setup', (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      res.status(409).json({ error: 'Admin passcode is already managed by server environment.' });
      return;
    }
    if (claimedPasswordHash !== null) {
      res.status(409).json({ error: 'Admin password has already been claimed. Please sign in.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Choose a password between 8 and 128 characters.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    claimedPasswordSalt = salt;
    claimedPasswordHash = hashPassword(password, salt);
    const token = createAdminToken();
    res.status(201).json({ token });
  });

  // Admin password verification
  app.post('/api/admin/login', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`admin:${ip}`, 15, 60_000)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a minute.' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      res.status(400).json({ error: 'Password is required.' });
      return;
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      if (!safeEqual(password, envPasscode)) {
        res.status(401).json({ error: 'Invalid admin password.' });
        return;
      }
      res.json({ token: createAdminToken() });
      return;
    }

    if (!claimedPasswordHash || !claimedPasswordSalt) {
      res.status(403).json({ error: 'Admin password is not configured yet. Complete initial setup first.' });
      return;
    }

    const candidateHash = hashPassword(password, claimedPasswordSalt);
    if (!safeEqual(candidateHash, claimedPasswordHash)) {
      res.status(401).json({ error: 'Invalid admin password.' });
      return;
    }
    res.json({ token: createAdminToken() });
  });

  app.get('/api/admin/verify', requireAdminToken, (_req, res) => {
    res.json({ valid: true });
  });

  app.post('/api/admin/logout', (_req, res) => {
    res.json({ ok: true });
  });

  // Optional submission confirmation email via Resend REST API
  app.post('/api/send-confirmation', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`email:${ip}`, 10, 60_000)) {
      res.status(429).json({ delivered: false, reason: 'Rate limit exceeded. Try again shortly.' });
      return;
    }

    const resendApiKey = process.env.RESEND_API_KEY?.trim();
    const emailFrom = process.env.EMAIL_FROM?.trim();

    if (!resendApiKey || !emailFrom) {
      res.json({
        delivered: false,
        reason: 'Email delivery is not configured yet (set RESEND_API_KEY and EMAIL_FROM on the server).',
      });
      return;
    }

    const to = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const problemId = typeof req.body?.problemId === 'string' ? req.body.problemId.trim() : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const submitterName = typeof req.body?.submitterName === 'string' ? req.body.submitterName.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';

    if (
      !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to) ||
      !/^[a-zA-Z0-9_\-]{4,64}$/.test(problemId) ||
      title.length < 5 ||
      title.length > 120
    ) {
      res.status(400).json({ delivered: false, reason: 'Invalid submission receipt details.' });
      return;
    }

    try {
      const html = `
        <div style="font-family: Arial, sans-serif; color: #0f172a; line-height: 1.6; max-width: 560px; margin: 0 auto;">
          <h2 style="color: #0b4da2; margin-bottom: 8px;">Problem Statement Received</h2>
          <p>Hello ${escapeHtml(submitterName || 'Participant')},</p>
          <p>Thank you for submitting a problem statement to the <strong>PHCASC Hackocolypse Portal</strong>.</p>
          <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background: #f8fafc; border: 1px solid #e2e8f0;">
            <tr><td style="padding: 8px 12px; font-weight: 600;">Submission ID</td><td style="padding: 8px 12px; font-family: monospace;">${escapeHtml(problemId)}</td></tr>
            <tr><td style="padding: 8px 12px; font-weight: 600;">Title</td><td style="padding: 8px 12px;">${escapeHtml(title)}</td></tr>
            <tr><td style="padding: 8px 12px; font-weight: 600;">Category</td><td style="padding: 8px 12px;">${escapeHtml(category)}</td></tr>
            <tr><td style="padding: 8px 12px; font-weight: 600;">Status</td><td style="padding: 8px 12px;">Pending Review</td></tr>
          </table>
          <p style="font-size: 13px; color: #475569;">Our review team will evaluate your submission shortly. Save your Submission ID for reference.</p>
        </div>
      `;

      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [to],
          subject: `Submission Confirmed: ${problemId} — ${title}`,
          html,
        }),
      });

      if (!response.ok) {
        console.error('Resend API error status:', response.status);
        res.json({ delivered: false, reason: 'Confirmation email could not be delivered at this time.' });
        return;
      }
      res.json({ delivered: true });
    } catch (error) {
      console.error('Failed to send confirmation email:', error);
      res.json({ delivered: false, reason: 'Confirmation email service was unreachable.' });
    }
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PHCASC Hackocolypse Portal running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
