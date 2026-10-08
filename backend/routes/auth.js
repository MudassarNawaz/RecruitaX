import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import pool from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { isValidEmailFormat, validateEmail } from '../utils/emailValidator.js';
import { sendMail } from '../utils/mailer.js';
import { verifyGoogleCredential } from '../utils/googleIdentity.js';
import { createRateLimit } from '../middleware/rateLimit.js';

const router = Router();
router.use(createRateLimit());
const PASSWORD_MIN_LENGTH = 8;
const OTP_EXPIRY_MINUTES = 15;
const RESET_TOKEN_EXPIRY_MINUTES = 15;
const OTP_RESEND_SECONDS = 60;
const MAX_OTP_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_FAILURES = 10;
const PUBLIC_RESET_MESSAGE = 'If an account exists for this email, a reset code has been sent.';
// A single startup-time hash keeps unknown-email and known-email login checks
// comparable without doing a costly new hash for every invalid request.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('RecruitaX-login-timing-placeholder', 12);
const loginFailures = new Map();

const normaliseEmail = (value) => String(value ?? '').trim().toLowerCase();
const normalisePhone = (value) => String(value ?? '').trim().replace(/[\s()-]/g, '');
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

const loginKey = (req, email) => `${req.ip || 'unknown'}:${email}`;
const loginRetryAfter = (key) => {
  const attempt = loginFailures.get(key);
  if (!attempt) return 0;
  const elapsed = Date.now() - attempt.startedAt;
  if (elapsed >= LOGIN_WINDOW_MS) {
    loginFailures.delete(key);
    return 0;
  }
  if (attempt.count < MAX_LOGIN_FAILURES) return 0;
  return Math.ceil((LOGIN_WINDOW_MS - elapsed) / 1000);
};
const recordLoginFailure = (key) => {
  const now = Date.now();
  const attempt = loginFailures.get(key);
  if (!attempt || now - attempt.startedAt >= LOGIN_WINDOW_MS) {
    for (const [entry, value] of loginFailures) if (now - value.startedAt >= LOGIN_WINDOW_MS) loginFailures.delete(entry);
    if (loginFailures.size >= 20000) loginFailures.delete(loginFailures.keys().next().value);
    loginFailures.set(key, { count: 1, startedAt: now });
  } else {
    attempt.count += 1;
  }
};

const passwordError = (password) => {
  if (typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  }
  // bcrypt ignores bytes after 72, which could make two visibly different
  // passwords equivalent. Reject them rather than silently truncating.
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return 'Password must be at most 72 bytes.';
  }
  if (!/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include at least one uppercase letter and one number.';
  }
  return null;
};

const jwtSecret = () => {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters.');
  }
  return process.env.JWT_SECRET;
};

const signToken = (user) => jwt.sign(
  {
    userId: user.user_id,
    email: user.email,
    role: user.role,
    authVersion: user.auth_version,
  },
  jwtSecret(),
  { expiresIn: process.env.JWT_EXPIRES_IN || '24h' },
);

const publicUser = (user) => ({
  user_id: user.user_id,
  name: user.name,
  email: user.email,
  role: user.role,
  is_active: user.is_active,
  created_at: user.created_at,
  phone: user.phone,
});

const authResponse = (user) => ({
  access_token: signToken(user),
  token_type: 'bearer',
  user: publicUser(user),
});

const sendResetEmail = async (email, otp) => {
  const delivery = await sendMail({
    to: email,
    subject: 'Your RecruitaX password reset code',
    html: `<div style="font-family:sans-serif;max-width:480px;margin:auto;padding:32px">
      <h2>RecruitaX password reset</h2>
      <p>Use this one-time code to reset your password:</p>
      <p style="font-size:32px;font-weight:700;letter-spacing:8px">${otp}</p>
      <p>This code expires in ${OTP_EXPIRY_MINUTES} minutes. If you did not request it, you can safely ignore this email.</p>
    </div>`,
  });

  return delivery;
};

const sendRegistrationEmail = (email, otp) => sendMail({
  to: email,
  subject: 'Verify your RecruitaX account',
  html: `<div style="font-family:sans-serif;max-width:480px;margin:auto;padding:32px">
    <h2>Verify your RecruitaX account</h2>
    <p>Use this one-time code to finish creating your account:</p>
    <p style="font-size:32px;font-weight:700;letter-spacing:8px">${otp}</p>
    <p>This code expires in ${OTP_EXPIRY_MINUTES} minutes. If you did not start this registration, you can ignore this email.</p>
  </div>`,
});

// POST /api/auth/register
router.post('/register', async (req, res) => {
  const { name, password, role } = req.body;
  const email = normaliseEmail(req.body.email);
  const phone = normalisePhone(req.body.phone);

  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) {
    return res.status(400).json({ detail: 'Name must be between 2 and 100 characters.' });
  }
  if (!isValidEmailFormat(email)) {
    return res.status(400).json({ detail: 'Enter a valid email address.' });
  }
  if (phone && !/^\+?[0-9]{10,15}$/.test(phone)) {
    return res.status(400).json({ detail: 'Enter a valid phone number.' });
  }
  if (!['candidate', 'hr_manager'].includes(role)) {
    return res.status(403).json({ detail: 'Only candidate and HR manager accounts can be self-registered.' });
  }
  const invalidPassword = passwordError(password);
  if (invalidPassword) return res.status(400).json({ detail: invalidPassword });

  const domain = await validateEmail(email);
  if (!domain.valid) return res.status(400).json({ detail: domain.error || 'Use an email address that can receive mail.' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT user_id FROM users WHERE LOWER(email) = $1', [email]);
    if (existing.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ detail: 'An account with this email already exists. Sign in instead.' });
    }
    const { rows: pendingRows } = await client.query(
      'SELECT last_sent_at FROM registration_verifications WHERE email=$1 FOR UPDATE',
      [email],
    );
    const lastSentAt = pendingRows[0]?.last_sent_at;
    if (lastSentAt && Date.now() - new Date(lastSentAt).getTime() < OTP_RESEND_SECONDS * 1000) {
      await client.query('ROLLBACK');
      return res.status(429).json({ detail: `Please wait ${OTP_RESEND_SECONDS} seconds before requesting another verification code.` });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = await bcrypt.hash(otp, 12);
    await client.query(
      `INSERT INTO registration_verifications
        (email,name,phone,password_hash,role,otp_hash,otp_expires_at,attempts,last_sent_at)
       VALUES ($1,$2,$3,$4,$5,$6,NOW() + INTERVAL '${OTP_EXPIRY_MINUTES} minutes',0,NOW())
       ON CONFLICT (email) DO UPDATE SET name=EXCLUDED.name, phone=EXCLUDED.phone,
         password_hash=EXCLUDED.password_hash, role=EXCLUDED.role, otp_hash=EXCLUDED.otp_hash,
         otp_expires_at=EXCLUDED.otp_expires_at, attempts=0, last_sent_at=NOW()`,
      [email, name.trim().replace(/\s+/g, ' '), phone || null, passwordHash, role, otpHash],
    );
    await client.query('COMMIT');
    try {
      await sendRegistrationEmail(email, otp);
      return res.status(202).json({ verification_required: true, email, message: 'Verification code sent. Check your inbox.' });
    } catch (mailError) {
      // Do not leave an apparently recent code behind when delivery failed; the
      // next registration attempt can safely issue a new code straight away.
      await pool.query('DELETE FROM registration_verifications WHERE email=$1 AND otp_hash=$2', [email, otpHash]).catch(() => {});
      console.error('[auth/register] verification email failed:', mailError.message);
      return res.status(503).json({ detail: 'We could not send a verification email. Please try again shortly.' });
    }
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') {
      return res.status(409).json({ detail: 'An account with this email already exists. Sign in instead.' });
    }
    console.error('[auth/register]', error.message);
    return res.status(500).json({ detail: 'Registration failed. Please try again.' });
  } finally {
    client.release();
  }
});

// POST /api/auth/verify-registration — a user row is created only after the
// submitted OTP proves control of the inbox used during registration.
router.post('/verify-registration', async (req, res) => {
  const email = normaliseEmail(req.body.email);
  const otp = String(req.body.otp ?? '').trim();
  if (!isValidEmailFormat(email) || !/^\d{6}$/.test(otp)) {
    return res.status(400).json({ detail: 'Enter the email and six-digit verification code.' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM registration_verifications WHERE email=$1 FOR UPDATE', [email]);
    const pending = rows[0];
    if (!pending || new Date(pending.otp_expires_at).getTime() < Date.now()) {
      await client.query('ROLLBACK');
      return res.status(400).json({ detail: 'This verification code has expired. Register again to receive a new code.' });
    }
    if (pending.attempts >= MAX_OTP_ATTEMPTS) {
      await client.query('ROLLBACK');
      return res.status(429).json({ detail: 'Too many incorrect codes. Register again to receive a new code.' });
    }
    if (!(await bcrypt.compare(otp, pending.otp_hash))) {
      await client.query('UPDATE registration_verifications SET attempts=attempts+1 WHERE email=$1', [email]);
      await client.query('COMMIT');
      return res.status(400).json({ detail: 'Incorrect verification code.' });
    }
    const existing = await client.query('SELECT user_id FROM users WHERE LOWER(email)=$1', [email]);
    if (existing.rows.length) {
      await client.query('DELETE FROM registration_verifications WHERE email=$1', [email]);
      await client.query('COMMIT');
      return res.status(409).json({ detail: 'An account with this email already exists. Sign in instead.' });
    }
    const { rows: created } = await client.query(
      `INSERT INTO users (name,email,phone,password_hash,role)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [pending.name, pending.email, pending.phone, pending.password_hash, pending.role],
    );
    const user = created[0];
    if (user.role === 'candidate') await client.query('INSERT INTO candidate_profiles (user_id) VALUES ($1)', [user.user_id]);
    await client.query('DELETE FROM registration_verifications WHERE email=$1', [email]);
    await client.query('COMMIT');
    return res.status(201).json(authResponse(user));
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[auth/verify-registration]', error.message);
    return res.status(500).json({ detail: 'Account verification failed. Please try again.' });
  } finally {
    client.release();
  }
});

// Google proves identity; RecruitaX remains the authority for role and access.
router.post('/google', async (req, res) => {
  const { credential, role, intent, accept_terms } = req.body || {};
  if (!process.env.GOOGLE_CLIENT_ID) return res.status(503).json({ detail: 'Google sign-in is not configured yet. Please use email sign-in.' });
  if (typeof credential !== 'string' || credential.length > 12000
      || !['candidate', 'hr_manager'].includes(role) || !['login', 'register'].includes(intent)) {
    return res.status(400).json({ detail: 'Choose Candidate or HR Manager and try Google sign-in again.' });
  }
  let identity;
  try { identity = await verifyGoogleCredential(credential); }
  catch {
    return res.status(401).json({ detail: 'Google sign-in could not be verified. Try a Gmail/Google Workspace account, or use email sign-in.' });
  }
  const email = normaliseEmail(identity.email);
  if (!isValidEmailFormat(email)) return res.status(400).json({ detail: 'Google did not provide a valid email.' });
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`google:${email}`]);
    const { rows } = await client.query('SELECT * FROM users WHERE google_sub=$1 OR LOWER(email)=$2 FOR UPDATE', [identity.sub, email]);
    let user = rows.find(item => item.google_sub === identity.sub) || rows[0];
    if (rows.length > 1 || (user?.google_sub && user.google_sub !== identity.sub)) {
      await client.query('ROLLBACK');
      return res.status(409).json({ detail: 'This email is linked to another identity. Please use email sign-in.' });
    }
    if (user) {
      if (!user.is_active || user.role !== role || user.role === 'admin') {
        await client.query('ROLLBACK');
        return res.status(403).json({ detail: !user.is_active ? 'This account has been deactivated. Contact support.' : 'This account does not have the selected role. Administrators must use email sign-in.' });
      }
      await client.query('UPDATE users SET google_sub=$1 WHERE user_id=$2', [identity.sub, user.user_id]);
    } else {
      if (intent !== 'register' || accept_terms !== true) {
        await client.query('ROLLBACK');
        return res.status(400).json({ detail: 'Create an account first: choose your role and accept the terms on the registration page.' });
      }
      // An unguessable password keeps the existing password schema compatible.
      // Users can establish their own password through the verified reset flow.
      const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
      const created = await client.query(
        'INSERT INTO users (name,email,password_hash,role,google_sub) VALUES ($1,$2,$3,$4,$5) RETURNING *',
        [String(identity.name || email.split('@')[0]).slice(0, 100), email, passwordHash, role, identity.sub],
      );
      user = created.rows[0];
      if (role === 'candidate') await client.query('INSERT INTO candidate_profiles (user_id) VALUES ($1)', [user.user_id]);
      await client.query('DELETE FROM registration_verifications WHERE email=$1', [email]);
    }
    const response = authResponse(user);
    await client.query('COMMIT');
    return res.json(response);
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    return res.status(error.code === '23505' ? 409 : 500).json({ detail: 'Could not complete Google sign-in. Please try again or use email sign-in.' });
  } finally { client?.release(); }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const email = normaliseEmail(req.body.email);
  const { password, role } = req.body;

  if (!isValidEmailFormat(email) || typeof password !== 'string') {
    return res.status(400).json({ detail: 'A valid email and password are required.' });
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ detail: 'Password must be at most 72 bytes.' });
  }

  const attemptKey = loginKey(req, email);
  const retryAfter = loginRetryAfter(attemptKey);
  if (retryAfter > 0) {
    res.set('Retry-After', String(retryAfter));
    return res.status(429).json({ detail: `Too many sign-in attempts. Try again in ${retryAfter} seconds.` });
  }

  try {
    const { rows } = await pool.query('SELECT * FROM users WHERE LOWER(email) = $1', [email]);
    const user = rows[0];
    const passwordMatches = await bcrypt.compare(password, user?.password_hash || DUMMY_PASSWORD_HASH);
    if (!user || !passwordMatches) {
      recordLoginFailure(attemptKey);
      return res.status(401).json({ detail: 'Incorrect email or password.' });
    }

    if (!user.is_active) return res.status(403).json({ detail: 'This account has been deactivated. Contact support.' });
    if (role && user.role !== role) return res.status(403).json({ detail: 'This account does not have the selected role.' });

    loginFailures.delete(attemptKey);
    return res.json(authResponse(user));
  } catch (error) {
    console.error('[auth/login]', error.message);
    return res.status(500).json({ detail: 'Login failed. Please try again.' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM users WHERE user_id = $1', [req.user.userId]);
    if (!rows[0]) return res.status(404).json({ detail: 'User not found.' });
    return res.json(publicUser(rows[0]));
  } catch (error) {
    console.error('[auth/me]', error.message);
    return res.status(500).json({ detail: 'Unable to load your account.' });
  }
});

// PUT /api/auth/change-password
// For an already authenticated account (including the local seeded admin), use
// the current password rather than an email-reset OTP. Incrementing auth_version
// invalidates every existing session after a successful change.
router.put('/change-password', requireAuth, async (req, res) => {
  const currentPassword = req.body.current_password;
  const newPassword = req.body.new_password;
  const invalidPassword = passwordError(newPassword);
  if (typeof currentPassword !== 'string' || invalidPassword) {
    return res.status(400).json({ detail: invalidPassword || 'Current password is required.' });
  }
  try {
    const { rows } = await pool.query('SELECT password_hash FROM users WHERE user_id=$1', [req.user.userId]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(currentPassword, user.password_hash))) {
      return res.status(401).json({ detail: 'Your current password is incorrect.' });
    }
    if (await bcrypt.compare(newPassword, user.password_hash)) {
      return res.status(400).json({ detail: 'Choose a password different from your current password.' });
    }
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await pool.query(
      'UPDATE users SET password_hash=$1, auth_version=auth_version+1 WHERE user_id=$2',
      [passwordHash, req.user.userId],
    );
    return res.json({ message: 'Password changed. Please sign in again.' });
  } catch (error) {
    console.error('[auth/change-password]', error.message);
    return res.status(500).json({ detail: 'Could not change password. Please try again.' });
  }
});

// POST /api/auth/logout
router.post('/logout', requireAuth, (_req, res) => res.json({ message: 'Logged out.' }));

// POST /api/auth/forgot-password
router.post('/forgot-password', async (req, res) => {
  const email = normaliseEmail(req.body.email);
  if (!isValidEmailFormat(email)) return res.status(400).json({ detail: 'Enter a valid email address.' });

  try {
    const { rows: users } = await pool.query(
      'SELECT user_id FROM users WHERE LOWER(email) = $1 AND is_active = TRUE',
      [email],
    );
    if (!users[0]) return res.json({ message: PUBLIC_RESET_MESSAGE });

    const { rows: existingRequests } = await pool.query(
      'SELECT last_sent_at FROM password_reset_requests WHERE email = $1',
      [email],
    );
    const lastSentAt = existingRequests[0]?.last_sent_at;
    if (lastSentAt && Date.now() - new Date(lastSentAt).getTime() < OTP_RESEND_SECONDS * 1000) {
      return res.status(429).json({ detail: `Please wait ${OTP_RESEND_SECONDS} seconds before requesting another code.` });
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = await bcrypt.hash(otp, 12);
    await pool.query(
      `INSERT INTO password_reset_requests (email, otp_hash, otp_expires_at, attempts, last_sent_at, reset_token_hash, reset_token_expires_at, used_at)
       VALUES ($1, $2, NOW() + ($3 * INTERVAL '1 minute'), 0, NOW(), NULL, NULL, NULL)
       ON CONFLICT (email) DO UPDATE SET
         otp_hash = EXCLUDED.otp_hash,
         otp_expires_at = EXCLUDED.otp_expires_at,
         attempts = 0,
         last_sent_at = NOW(),
         reset_token_hash = NULL,
         reset_token_expires_at = NULL,
         used_at = NULL`,
      [email, otpHash, OTP_EXPIRY_MINUTES],
    );

    try {
      await sendResetEmail(email, otp);
    } catch (mailError) {
      await pool.query('DELETE FROM password_reset_requests WHERE email = $1', [email]);
      console.error('[auth/forgot-password] email delivery failed:', mailError.message);
      return res.status(503).json({ detail: 'We could not send a reset email. Please try again shortly.' });
    }

    return res.json({ message: PUBLIC_RESET_MESSAGE });
  } catch (error) {
    console.error('[auth/forgot-password]', error.message);
    return res.status(500).json({ detail: 'Unable to start password reset. Please try again.' });
  }
});

// POST /api/auth/verify-otp
router.post('/verify-otp', async (req, res) => {
  const email = normaliseEmail(req.body.email);
  const otp = String(req.body.otp ?? '');
  if (!isValidEmailFormat(email) || !/^\d{6}$/.test(otp)) {
    return res.status(400).json({ detail: 'Enter the six-digit reset code.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT * FROM password_reset_requests WHERE email = $1 FOR UPDATE',
      [email],
    );
    const request = rows[0];
    if (!request || request.used_at || new Date(request.otp_expires_at) <= new Date() || request.attempts >= MAX_OTP_ATTEMPTS) {
      await client.query('ROLLBACK');
      return res.status(400).json({ detail: 'This reset code is invalid or has expired. Request a new code.' });
    }

    if (!(await bcrypt.compare(otp, request.otp_hash))) {
      await client.query('UPDATE password_reset_requests SET attempts = attempts + 1 WHERE email = $1', [email]);
      await client.query('COMMIT');
      return res.status(400).json({ detail: 'This reset code is invalid or has expired. Request a new code.' });
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    await client.query(
      `UPDATE password_reset_requests
       SET otp_hash = NULL, otp_expires_at = NULL, reset_token_hash = $2,
           reset_token_expires_at = NOW() + ($3 * INTERVAL '1 minute'), attempts = 0
       WHERE email = $1`,
      [email, sha256(resetToken), RESET_TOKEN_EXPIRY_MINUTES],
    );
    await client.query('COMMIT');
    return res.json({ reset_token: resetToken });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('[auth/verify-otp]', error.message);
    return res.status(500).json({ detail: 'Unable to verify the reset code.' });
  } finally {
    client.release();
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req, res) => {
  const resetToken = String(req.body.reset_token ?? '');
  const newPassword = req.body.new_password;
  const invalidPassword = passwordError(newPassword);
  if (!/^[a-f0-9]{64}$/i.test(resetToken) || invalidPassword) {
    return res.status(400).json({ detail: invalidPassword || 'Your password reset session is invalid or has expired.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT r.email, u.user_id, u.password_hash
       FROM password_reset_requests r
       JOIN users u ON LOWER(u.email) = r.email
       WHERE r.reset_token_hash = $1
         AND r.reset_token_expires_at > NOW()
         AND r.used_at IS NULL
       FOR UPDATE`,
      [sha256(resetToken)],
    );
    const resetRequest = rows[0];
    if (!resetRequest) {
      await client.query('ROLLBACK');
      return res.status(400).json({ detail: 'Your password reset session is invalid or has expired.' });
    }
    if (await bcrypt.compare(newPassword, resetRequest.password_hash)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ detail: 'Your new password must be different from your current password.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await client.query(
      'UPDATE users SET password_hash = $1, auth_version = auth_version + 1 WHERE user_id = $2',
      [passwordHash, resetRequest.user_id],
    );
    await client.query(
      'UPDATE password_reset_requests SET used_at = NOW(), reset_token_hash = NULL, reset_token_expires_at = NULL WHERE email = $1',
      [resetRequest.email],
    );
    await client.query('COMMIT');
    return res.json({ message: 'Password reset successfully. Please sign in with your new password.' });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('[auth/reset-password]', error.message);
    return res.status(500).json({ detail: 'Password reset failed. Please try again.' });
  } finally {
    client.release();
  }
});

export default router;
