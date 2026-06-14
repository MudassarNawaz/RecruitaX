import express from 'express';
import cors from 'cors';
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import pkg from 'pg';

dotenv.config();

const { Pool } = pkg;
const app = express();
app.use(cors());
app.use(express.json());

// ── PostgreSQL Connection ─────────────────────────────────────────────────────
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && process.env.DATABASE_URL.includes('localhost') 
    ? false 
    : { rejectUnauthorized: false }
});

// Auto-create the otp_records table if it doesn't exist
const initDB = async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS otp_records (
        email       TEXT PRIMARY KEY,
        otp         TEXT NOT NULL,
        expires_at  BIGINT NOT NULL
      );
    `);
    console.log('✅ PostgreSQL connected — otp_records table ready.');
  } catch (err) {
    console.error('❌ PostgreSQL connection error:', err.message);
    console.error('   Make sure your DATABASE_URL in backend/.env is correct and PostgreSQL is running.');
  }
};

initDB();

// ── Nodemailer Transporter ────────────────────────────────────────────────────
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

// ── POST /api/auth/forgot-password ───────────────────────────────────────────
app.post('/api/auth/forgot-password', async (req, res) => {
  const { email } = req.body;
  if (!email) {
    return res.status(400).json({ detail: 'Email is required.' });
  }

  // Generate 6-digit OTP
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = Date.now() + 15 * 60 * 1000; // 15 minutes

  try {
    // Upsert into PostgreSQL — replaces any existing OTP for this email
    await pool.query(
      `INSERT INTO otp_records (email, otp, expires_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (email) DO UPDATE SET otp = $2, expires_at = $3`,
      [email, otp, expiresAt]
    );
  } catch (dbErr) {
    console.error('DB Error saving OTP:', dbErr.message);
    return res.status(500).json({ detail: 'Database error. Please try again.' });
  }

  // For demo accounts — skip real email, just return success
  if (email.includes('@demo.com')) {
    console.log(`[DEMO] OTP for ${email}: ${otp}`);
    return res.json({ message: `OTP generated for demo account.` });
  }

  // Send real email via SMTP
  try {
    await transporter.sendMail({
      from: `"RecruitaX" <${process.env.SMTP_USER}>`,
      to: email,
      subject: 'Your RecruitaX Password Reset OTP',
      html: `
        <div style="font-family:sans-serif;max-width:480px;margin:auto;background:#0D1626;color:#E8F0FF;padding:32px;border-radius:12px;">
          <h2 style="color:#00D4FF;margin-bottom:8px;">RecruitaX</h2>
          <p style="color:#8BA3C7;">You requested a password reset. Use the OTP below:</p>
          <div style="font-size:40px;font-weight:700;letter-spacing:10px;text-align:center;padding:24px;background:#070F1E;border-radius:8px;color:#00D4FF;margin:24px 0;">
            ${otp}
          </div>
          <p style="color:#8BA3C7;font-size:13px;">This code expires in <strong style="color:#F59E0B;">15 minutes</strong>. If you did not request this, you can safely ignore this email.</p>
        </div>
      `,
    });
    res.json({ message: `OTP sent to ${email}` });
  } catch (smtpErr) {
    console.error('SMTP Error:', smtpErr.message);
    res.status(500).json({ detail: 'Failed to send OTP email. Check SMTP credentials in backend/.env' });
  }
});

// ── POST /api/auth/verify-otp ─────────────────────────────────────────────────
app.post('/api/auth/verify-otp', async (req, res) => {
  const { email, otp } = req.body;
  if (!email || !otp) {
    return res.status(400).json({ detail: 'Email and OTP are required.' });
  }

  // Demo fallback: always allow 123456 for @demo.com accounts
  if (email.includes('@demo.com') && otp === '123456') {
    return res.json({ reset_token: `mock-reset-token-${email}` });
  }

  try {
    const result = await pool.query(
      'SELECT otp, expires_at FROM otp_records WHERE email = $1',
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(400).json({ detail: 'OTP not requested or already used. Please try again.' });
    }

    const { otp: storedOtp, expires_at: expiresAt } = result.rows[0];

    if (Date.now() > parseInt(expiresAt)) {
      await pool.query('DELETE FROM otp_records WHERE email = $1', [email]);
      return res.status(400).json({ detail: 'OTP has expired. Please request a new one.' });
    }

    if (storedOtp !== otp) {
      return res.status(400).json({ detail: 'Invalid OTP. Please try again.' });
    }

    // Valid — clean up from DB
    await pool.query('DELETE FROM otp_records WHERE email = $1', [email]);
    res.json({ reset_token: `mock-reset-token-${email}` });

  } catch (dbErr) {
    console.error('DB Error verifying OTP:', dbErr.message);
    res.status(500).json({ detail: 'Database error. Please try again.' });
  }
});

// ── Start Server ──────────────────────────────────────────────────────────────
if (process.env.NODE_ENV !== 'production') {
  const PORT = process.env.PORT || 8000;
  app.listen(PORT, () => {
    console.log(`🚀 RecruitaX backend running on http://localhost:${PORT}`);
  });
}

// Export for Vercel Serverless
export default app;
