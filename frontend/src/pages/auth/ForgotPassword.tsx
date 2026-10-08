// src/pages/auth/ForgotPassword.tsx
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Mail, ArrowLeft, CheckCircle, RefreshCw, ShieldCheck, Lock, Eye, EyeOff, KeyRound } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { authApi } from '../../api/auth.api';
import { fadeInUp, staggerContainer } from '../../constants/animations';

// ── Schemas ──────────────────────────────────────────────────────────────────
const emailSchema = z.object({ email: z.string().email('Enter a valid email address') });
const otpSchema = z.object({ otp: z.string().length(6, 'OTP must be exactly 6 digits').regex(/^\d{6}$/, 'OTP must be 6 digits') });
const passwordSchema = z.object({
  password: z.string().min(8, 'At least 8 characters').regex(/[A-Z]/, 'Include an uppercase letter').regex(/[0-9]/, 'Include a number'),
  confirmPassword: z.string(),
}).refine(d => d.password === d.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] });

type EmailData = z.infer<typeof emailSchema>;
type OTPData = z.infer<typeof otpSchema>;
type PasswordData = z.infer<typeof passwordSchema>;

type Step = 'email' | 'otp' | 'reset' | 'success';

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('email');
  const [loading, setLoading] = useState(false);
  const [sentEmail, setSentEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [otpValues, setOtpValues] = useState(['', '', '', '', '', '']);

  const emailForm = useForm<EmailData>({ resolver: zodResolver(emailSchema), mode: 'onTouched' });
  const otpForm = useForm<OTPData>({ resolver: zodResolver(otpSchema), mode: 'onTouched' });
  const passwordForm = useForm<PasswordData>({ resolver: zodResolver(passwordSchema), mode: 'onTouched' });

  const startCooldown = () => {
    let t = 60;
    setCooldown(t);
    const interval = setInterval(() => { t--; setCooldown(t); if (t <= 0) clearInterval(interval); }, 1000);
  };

  // ── Step 1: Send OTP ──────────────────────────────────────────────────────
  const onEmailSubmit = async (data: EmailData) => {
    setLoading(true);
    try {
      await authApi.forgotPassword(data.email);
      setSentEmail(data.email);
      setStep('otp');
      startCooldown();
      toast.success('OTP sent. Check your inbox and spam folder.');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
        || 'Failed to send OTP. Please check the email.';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  // ── Step 2: Verify OTP ─────────────────────────────────────────────────────
  const onOTPSubmit = async (data: OTPData) => {
    setLoading(true);
    try {
      const res = await authApi.verifyOTP(sentEmail, data.otp);
      setResetToken(res.data.reset_token);
      setStep('reset');
      toast.success('OTP verified! Set your new password.');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(msg || 'Invalid OTP. Please try again.');


    } finally {
      setLoading(false);
    }
  };

  // ── Step 3: Reset Password ─────────────────────────────────────────────────
  const onPasswordSubmit = async (data: PasswordData) => {
    setLoading(true);
    try {
      await authApi.resetPassword(resetToken, data.password);
      setStep('success');
      toast.success('Password reset successfully!');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(msg || 'Failed to reset password.');


    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0) return;
    setLoading(true);
    try {
      await authApi.forgotPassword(sentEmail);
      startCooldown();
      toast.success('OTP resent. Check your inbox and spam folder.');
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      toast.error(detail || 'Could not resend the OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // ── OTP Input Handler ──────────────────────────────────────────────────────
  const handleOtpChange = (idx: number, value: string) => {
    if (value.length > 1) value = value.slice(-1);
    if (value && !/^\d$/.test(value)) return;
    const newValues = [...otpValues];
    newValues[idx] = value;
    setOtpValues(newValues);
    otpForm.setValue('otp', newValues.join(''));
    // Auto-focus next input
    if (value && idx < 5) {
      const next = document.getElementById(`otp-${idx + 1}`);
      next?.focus();
    }
  };

  const handleOtpKeyDown = (idx: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !otpValues[idx] && idx > 0) {
      const prev = document.getElementById(`otp-${idx - 1}`);
      prev?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    const newValues = [...otpValues];
    for (let i = 0; i < 6; i++) newValues[i] = pasted[i] || '';
    setOtpValues(newValues);
    otpForm.setValue('otp', newValues.join(''));
    if (pasted.length === 6) {
      const last = document.getElementById('otp-5');
      last?.focus();
    }
  };

  const labelStyle = { fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 as const, letterSpacing: '0.5px', display: 'block', marginBottom: 6 };
  const iconStyle = { position: 'absolute' as const, left: 13, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' as const };

  return (
    <div className="min-h-screen bg-[var(--void)] flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Ambient glow */}
      <div style={{ position: 'absolute', width: 400, height: 400, background: 'radial-gradient(circle, rgba(27,79,216,0.10) 0%, transparent 70%)', top: '-5%', left: '-5%', pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', width: 300, height: 300, background: 'radial-gradient(circle, rgba(0,212,255,0.06) 0%, transparent 70%)', bottom: '10%', right: '10%', pointerEvents: 'none' }} />

      <motion.div
        variants={staggerContainer} initial="hidden" animate="show"
        style={{ width: '100%', maxWidth: 440, position: 'relative', zIndex: 1 }}
      >
        {/* Brand */}
        <motion.div variants={fadeInUp} style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
            <img src="/logo.png" alt="RecruitaX" style={{ width: 42, height: 42, borderRadius: 9, objectFit: 'cover' }} />
            <span style={{ fontFamily: '"Sora",sans-serif', fontSize: 24, fontWeight: 700, color: 'var(--text-primary)' }}>
              Recruita<span style={{ color: 'var(--cyan)' }}>X</span>
            </span>
          </div>
        </motion.div>

        {/* Progress Steps */}
        <motion.div variants={fadeInUp} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 24 }}>
          {['email', 'otp', 'reset', 'success'].map((s, i) => (
            <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{
                width: 28, height: 28, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 12, fontWeight: 600, fontFamily: '"JetBrains Mono",monospace',
                background: step === s ? 'rgba(0,212,255,0.15)' : (['email', 'otp', 'reset', 'success'].indexOf(step) > i ? 'rgba(16,185,129,0.15)' : 'rgba(var(--neutral-rgb),0.04)'),
                border: `1px solid ${step === s ? 'rgba(0,212,255,0.40)' : (['email', 'otp', 'reset', 'success'].indexOf(step) > i ? 'rgba(16,185,129,0.30)' : 'rgba(var(--neutral-rgb),0.06)')}`,
                color: step === s ? 'var(--cyan)' : (['email', 'otp', 'reset', 'success'].indexOf(step) > i ? 'var(--success)' : 'var(--text-muted)'),
              }}>
                {['email', 'otp', 'reset', 'success'].indexOf(step) > i ? '✓' : i + 1}
              </div>
              {i < 3 && <div style={{ width: 24, height: 1, background: ['email', 'otp', 'reset', 'success'].indexOf(step) > i ? 'rgba(16,185,129,0.30)' : 'rgba(var(--neutral-rgb),0.06)' }} />}
            </div>
          ))}
        </motion.div>

        <motion.div variants={fadeInUp} className="card p-6 sm:p-9">
          <AnimatePresence mode="wait">

            {/* ── STEP 1: Email ── */}
            {step === 'email' && (
              <motion.div key="email" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <Link to="/login" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)', fontSize: 13, textDecoration: 'none', marginBottom: 24, transition: 'color 150ms' }}
                  onMouseEnter={e => (e.currentTarget.style.color = 'var(--text-secondary)')}
                  onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-muted)')}
                >
                  <ArrowLeft size={15} /> Back to Sign In
                </Link>
                <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(0,212,255,0.08)', border: '1px solid rgba(0,212,255,0.20)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
                  <Mail size={26} color="var(--cyan)" />
                </div>
                <h1 style={{ fontFamily: '"Sora",sans-serif', fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
                  Forgot Password?
                </h1>
                <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7, marginBottom: 28 }}>
                  Enter your email and we'll send you a 6-digit OTP to reset your password.
                </p>
                <form onSubmit={emailForm.handleSubmit(onEmailSubmit)} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <label htmlFor="forgot-email" style={labelStyle}>EMAIL ADDRESS</label>
                    <div style={{ position: 'relative' }}>
                      <Mail size={15} style={iconStyle} />
                      <input id="forgot-email" {...emailForm.register('email')} type="email" placeholder="you@example.com" className="input-dark" style={{ paddingLeft: 38 }} autoComplete="email" />
                    </div>
                    {emailForm.formState.errors.email && <p style={{ fontSize: 12, color: 'var(--danger)', marginTop: 4 }}>⚠ {emailForm.formState.errors.email.message}</p>}
                  </div>
                  <button type="submit" className="btn-primary btn-primary-lg" style={{ width: '100%', justifyContent: 'center' }} disabled={loading}>
                    {loading ? (<><span style={{ width: 16, height: 16, border: '2px solid rgba(var(--neutral-rgb),0.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.7s linear infinite', display: 'inline-block' }} /> Sending OTP...</>) : 'Send OTP Code'}
                  </button>
                </form>
              </motion.div>
            )}

            {/* ── STEP 2: OTP Verification ── */}
            {step === 'otp' && (
              <motion.div key="otp" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <button type="button" onClick={() => setStep('email')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 13, cursor: 'pointer', padding: 0, marginBottom: 24 }}>
                  <ArrowLeft size={15} /> Change email
                </button>
                <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(129,140,248,0.08)', border: '1px solid rgba(129,140,248,0.20)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
                  <ShieldCheck size={26} color="var(--violet)" />
                </div>
                <h2 style={{ fontFamily: '"Sora",sans-serif', fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
                  Verify OTP
                </h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7, marginBottom: 8 }}>
                  We've sent a 6-digit code to:
                </p>
                <p style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 14, fontWeight: 600, color: 'var(--cyan)', marginBottom: 24, padding: '8px 16px', background: 'rgba(0,212,255,0.06)', borderRadius: 8, display: 'inline-block' }}>
                  {sentEmail}
                </p>

                <form onSubmit={otpForm.handleSubmit(onOTPSubmit)} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                  {/* OTP Input Grid */}
                  <div className="flex gap-2 sm:gap-3 justify-center" onPaste={handleOtpPaste}>
                    {otpValues.map((v, i) => (
                      <input
                        key={i} id={`otp-${i}`}
                        type="text" inputMode="numeric" maxLength={1}
                        value={v}
                        onChange={e => handleOtpChange(i, e.target.value)}
                        onKeyDown={e => handleOtpKeyDown(i, e)}
                        autoFocus={i === 0}
                        style={{
                          width: '100%', maxWidth: 48, height: 56, textAlign: 'center',
                          fontSize: 24, fontWeight: 700, fontFamily: '"JetBrains Mono",monospace',
                          color: 'var(--text-primary)', background: 'var(--deep)',
                          border: `1px solid ${v ? 'rgba(0,212,255,0.40)' : 'rgba(var(--neutral-rgb),0.08)'}`,
                          borderRadius: 10, outline: 'none',
                          transition: 'border-color 200ms, box-shadow 200ms',
                        }}
                        onFocus={e => { e.target.style.borderColor = 'rgba(0,212,255,0.50)'; e.target.style.boxShadow = '0 0 0 3px rgba(0,212,255,0.10)'; }}
                        onBlur={e => { e.target.style.borderColor = v ? 'rgba(0,212,255,0.40)' : 'rgba(var(--neutral-rgb),0.08)'; e.target.style.boxShadow = 'none'; }}
                      />
                    ))}
                  </div>
                  {otpForm.formState.errors.otp && <p style={{ fontSize: 12, color: 'var(--danger)', textAlign: 'center' }}>⚠ {otpForm.formState.errors.otp.message}</p>}

                  <button type="submit" className="btn-primary btn-primary-lg" style={{ width: '100%', justifyContent: 'center' }} disabled={loading || otpValues.join('').length < 6}>
                    {loading ? (<><span style={{ width: 16, height: 16, border: '2px solid rgba(var(--neutral-rgb),0.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.7s linear infinite', display: 'inline-block' }} /> Verifying...</>) : (<><ShieldCheck size={16} /> Verify OTP</>)}
                  </button>

                  {/* Resend */}
                  <div style={{ textAlign: 'center' }}>
                    <button type="button" onClick={handleResend} disabled={cooldown > 0 || loading}
                      style={{ background: 'none', border: 'none', fontSize: 13, color: cooldown > 0 ? 'var(--text-muted)' : 'var(--cyan)', cursor: cooldown > 0 ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, padding: 0 }}
                    >
                      <RefreshCw size={13} style={{ animation: loading ? 'spin 0.7s linear infinite' : undefined }} />
                      {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
                    </button>
                  </div>

                  <div style={{ padding: '10px 14px', background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.15)', borderRadius: 8 }}>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                      Check your <strong style={{ color: 'var(--text-primary)' }}>inbox and spam folder</strong>. The OTP expires in <strong style={{ color: 'var(--warning)' }}>15 minutes</strong>.
                    </p>
                  </div>
                </form>
              </motion.div>
            )}

            {/* ── STEP 3: New Password ── */}
            {step === 'reset' && (
              <motion.div key="reset" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(0,212,255,0.08)', border: '1px solid rgba(0,212,255,0.20)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
                  <KeyRound size={26} color="var(--cyan)" />
                </div>
                <h2 style={{ fontFamily: '"Sora",sans-serif', fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
                  Set New Password
                </h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.7, marginBottom: 24 }}>
                  Create a strong password for your account.
                </p>

                <form onSubmit={passwordForm.handleSubmit(onPasswordSubmit)} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <label htmlFor="new-password" style={labelStyle}>NEW PASSWORD</label>
                    <div style={{ position: 'relative' }}>
                      <Lock size={15} style={iconStyle} />
                      <input id="new-password" {...passwordForm.register('password')} type={showPass ? 'text' : 'password'} placeholder="Min 8 chars, 1 uppercase, 1 number" className="input-dark" style={{ paddingLeft: 38, paddingRight: 42 }} />
                      <button type="button" onClick={() => setShowPass(!showPass)} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0, display: 'flex' }}>
                        {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                    {passwordForm.formState.errors.password && <p style={{ fontSize: 12, color: 'var(--danger)', marginTop: 4 }}>⚠ {passwordForm.formState.errors.password.message}</p>}
                  </div>

                  <div>
                    <label htmlFor="confirm-new-password" style={labelStyle}>CONFIRM PASSWORD</label>
                    <div style={{ position: 'relative' }}>
                      <Lock size={15} style={iconStyle} />
                      <input id="confirm-new-password" {...passwordForm.register('confirmPassword')} type={showConfirm ? 'text' : 'password'} placeholder="Repeat new password" className="input-dark" style={{ paddingLeft: 38, paddingRight: 42 }} />
                      <button type="button" onClick={() => setShowConfirm(!showConfirm)} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0, display: 'flex' }}>
                        {showConfirm ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                    {passwordForm.formState.errors.confirmPassword && <p style={{ fontSize: 12, color: 'var(--danger)', marginTop: 4 }}>⚠ {passwordForm.formState.errors.confirmPassword.message}</p>}
                  </div>

                  <button type="submit" className="btn-primary btn-primary-lg" style={{ width: '100%', justifyContent: 'center', marginTop: 4 }} disabled={loading}>
                    {loading ? (<><span style={{ width: 16, height: 16, border: '2px solid rgba(var(--neutral-rgb),0.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.7s linear infinite', display: 'inline-block' }} /> Resetting...</>) : 'Reset Password'}
                  </button>
                </form>
              </motion.div>
            )}

            {/* ── STEP 4: Success ── */}
            {step === 'success' && (
              <motion.div key="success" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} style={{ textAlign: 'center' }}>
                <motion.div
                  initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 15 }}
                  style={{ width: 72, height: 72, borderRadius: '50%', background: 'rgba(16,185,129,0.10)', border: '1px solid rgba(16,185,129,0.30)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}
                >
                  <CheckCircle size={34} color="var(--success)" />
                </motion.div>
                <h2 style={{ fontFamily: '"Sora",sans-serif', fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 12 }}>
                  Password Reset!
                </h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.8, marginBottom: 28 }}>
                  Your password has been successfully updated. You can now sign in with your new password.
                </p>
                <button type="button" onClick={() => navigate('/login')} className="btn-primary btn-primary-lg" style={{ width: '100%', justifyContent: 'center' }}>
                  <ArrowLeft size={16} /> Back to Sign In
                </button>
              </motion.div>
            )}

          </AnimatePresence>
        </motion.div>

        <motion.p variants={fadeInUp} style={{ textAlign: 'center', fontSize: 12, color: 'var(--text-muted)', marginTop: 24 }}>
          © 2026 RecruitaX — FAST NUCES Chiniot-Faisalabad
        </motion.p>
      </motion.div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
