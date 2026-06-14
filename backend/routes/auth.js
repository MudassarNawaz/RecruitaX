// backend/routes/auth.js
import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'recruitax-secret-key-2026';
const JWT_EXPIRES = '7d';

// ── Helper: create JWT ──────────────────────────────────────────────────────
const signToken = (user) =>
  jwt.sign(
    { userId: user.user_id, email: user.email, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES }
  );

// ── Helper: Nodemailer transporter ─────────────────────────────────────────
const getTransporter = () =>
  nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });

// ── POST /api/auth/register ─────────────────────────────────────────────────
router.post('/register', async (req, res) => {
  const { name, email, password, role, phone } = req.body;

  if (!name || !email || !password || !role) {
    return res.status(400).json({ message: 'All fields are required.' });
  }

  const validRoles = ['candidate', 'hr_manager', 'admin'];
  if (!validRoles.includes(role)) {
    return res.status(400).json({ message: 'Invalid role.' });
  }

  try {
    const pool = req.app.locals.pool;

    // Check duplicate email
    const existing = await pool.query('SELECT user_id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash, role, phone, is_active)
       VALUES ($1, $2, $3, $4, $5, true)
       RETURNING user_id, name, email, role, is_active, created_at`,
      [name, email, hashedPassword, role, phone || null]
    );

    const user = result.rows[0];
    const token = signToken(user);

    res.status(201).json({
      token,
      user: {
        userId: user.user_id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.is_active,
      },
    });
  } catch (err) {
    console.error('Register error:', err.message);
    res.status(500).json({ message: 'Registration failed. Please try again.' });
  }
});

// ── POST /api/auth/login ────────────────────────────────────────────────────
router.post('/login', async (req, res) => {
  const { email, password, role } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required.' });
  }

  try {
    const pool = req.app.locals.pool;

    const result = await pool.query(
      'SELECT * FROM users WHERE email = $1',
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'No account found with this email.' });
    }

    const user = result.rows[0];

    // Role check
    if (role && user.role !== role) {
      return res.status(403).json({ message: `Account exists but not for the ${role} role.` });
    }

    // Password check
    const isValid = await bcrypt.compare(password, user.password_hash);
    if (!isValid) {
      return res.status(401).json({ message: 'Incorrect email or password.' });
    }

    if (!user.is_active) {
      return res.status(403).json({ message: 'Your account has been deactivated. Contact admin.' });
    }

    const token = signToken(user);

    res.json({
      token,
      user: {
        userId: user.user_id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.is_active,
      },
    });
  } catch (err) {
    console.error('Login error:', err.message);
    res.status(500).json({ message: 'Login failed. Please try again.' });
  }
});

// ── GET /api/auth/me ────────────────────────────────────────────────────────
router.get('/me', async (req, res) => {
  // authenticate middleware already ran if called from protected route
  // but this route is also called directly — handle both
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.status(401).json({ message: 'Not authenticated.' });

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    const pool = req.app.locals.pool;

    const result = await pool.query(
      'SELECT user_id, name, email, role, is_active FROM users WHERE user_id = $1',
      [decoded.userId]
    );

    if (result.rows.length === 0) return res.status(404).json({ message: 'User not found.' });

    const user = result.rows[0];
    res.json({
      userId: user.user_id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.is_active,
    });
  } catch {
    res.status(401).json({ message: 'Invalid token.' });
  }
});

// ── POST /api/auth/forgot-password ─────────────────────────────────────────
router.post('/forgot-password', async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ detail: 'Email is required.' });

  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = Date.now() + 15 * 60 * 1000;

  try {
    const pool = req.app.locals.pool;
    await pool.query(
      `INSERT INTO otp_records (email, otp, expires_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (email) DO UPDATE SET otp = $2, expires_at = $3`,
      [email, otp, expiresAt]
    );
  } catch (err) {
    console.error('DB OTP error:', err.message);
    return res.status(500).json({ detail: 'Database error.' });
  }

  if (email.includes('@demo.com')) {
    return res.json({ message: 'OTP generated for demo account.' });
  }

  try {
    const transporter = getTransporter();
    await transporter.sendMail({
      from: `"RecruitaX" <${process.env.SMTP_USER}>`,
      to: email,
      subject: 'Your RecruitaX Password Reset OTP',
      html: `
        <div style="font-family:sans-serif;max-width:480px;margin:auto;background:#0D1626;color:#E8F0FF;padding:32px;border-radius:12px;">
          <h2 style="color:#00D4FF;">RecruitaX</h2>
          <p style="color:#8BA3C7;">You requested a password reset. Use the OTP below:</p>
          <div style="font-size:40px;font-weight:700;letter-spacing:10px;text-align:center;padding:24px;background:#070F1E;border-radius:8px;color:#00D4FF;margin:24px 0;">${otp}</div>
          <p style="color:#8BA3C7;font-size:13px;">Expires in <strong style="color:#F59E0B;">15 minutes</strong>.</p>
        </div>
      `,
    });
    res.json({ message: `OTP sent to ${email}` });
  } catch (err) {
    console.error('SMTP error:', err.message);
    res.status(500).json({ detail: 'Failed to send OTP. Check SMTP settings.' });
  }
});

// ── POST /api/auth/verify-otp ───────────────────────────────────────────────
router.post('/verify-otp', async (req, res) => {
  const { email, otp } = req.body;
  if (!email || !otp) return res.status(400).json({ detail: 'Email and OTP required.' });

  if (email.includes('@demo.com') && otp === '123456') {
    return res.json({ reset_token: `mock-reset-token-${email}` });
  }

  try {
    const pool = req.app.locals.pool;
    const result = await pool.query('SELECT otp, expires_at FROM otp_records WHERE email = $1', [email]);

    if (result.rows.length === 0) {
      return res.status(400).json({ detail: 'OTP not found or already used.' });
    }

    const { otp: storedOtp, expires_at: expiresAt } = result.rows[0];

    if (Date.now() > parseInt(expiresAt)) {
      await pool.query('DELETE FROM otp_records WHERE email = $1', [email]);
      return res.status(400).json({ detail: 'OTP expired. Request a new one.' });
    }

    if (storedOtp !== otp) {
      return res.status(400).json({ detail: 'Invalid OTP. Please try again.' });
    }

    await pool.query('DELETE FROM otp_records WHERE email = $1', [email]);
    res.json({ reset_token: `mock-reset-token-${email}` });
  } catch (err) {
    console.error('OTP verify error:', err.message);
    res.status(500).json({ detail: 'Database error.' });
  }
});

// ── POST /api/auth/reset-password ──────────────────────────────────────────
router.post('/reset-password', async (req, res) => {
  const { reset_token, new_password } = req.body;
  if (!reset_token || !new_password) {
    return res.status(400).json({ detail: 'Token and new password are required.' });
  }

  const email = reset_token.replace('mock-reset-token-', '');

  try {
    const pool = req.app.locals.pool;
    const hashedPassword = await bcrypt.hash(new_password, 12);
    const result = await pool.query(
      'UPDATE users SET password_hash = $1 WHERE email = $2 RETURNING user_id',
      [hashedPassword, email]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ detail: 'User not found.' });
    }

    res.json({ message: 'Password reset successfully.' });
  } catch (err) {
    console.error('Reset password error:', err.message);
    res.status(500).json({ detail: 'Failed to reset password.' });
  }
});

export default router;
