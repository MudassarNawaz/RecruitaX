// src/pages/auth/Register.tsx
import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { User, Mail, Phone, Lock, Eye, EyeOff, CheckCircle, ChevronRight } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { authApi } from '../../api/auth.api';
import { GoogleSignInButton } from '../../components/ui/GoogleSignInButton';
import type { RegisterPayload } from '../../api/auth.api';
import { fadeInUp, staggerContainer } from '../../constants/animations';
import { useAuthStore } from '../../store/authStore';
import { getRoleDashboard } from '../../constants/routes';


const schema = z.object({
  firstName:       z.string().min(2, 'Min 2 characters').max(30),
  lastName:        z.string().min(2, 'Min 2 characters').max(30),
  email:           z.string().email('Enter a valid email address'),
  phone:           z.string().min(10, 'Enter a valid phone number').max(15),
  role:            z.enum(['candidate', 'hr_manager']),
  password:        z.string()
    .min(8, 'At least 8 characters')
    .regex(/[A-Z]/, 'Include an uppercase letter')
    .regex(/[0-9]/, 'Include a number'),
  confirmPassword: z.string(),
  agreeTerms:      z.literal(true, { message: 'You must accept the terms' }),
}).refine(d => d.password === d.confirmPassword, {
  message: 'Passwords do not match', path: ['confirmPassword'],
});
type FormData = z.infer<typeof schema>;

// Password strength helper
const getStrength = (pw: string) => {
  let score = 0;
  if (pw.length >= 8)               score++;
  if (pw.length >= 12)              score++;
  if (/[A-Z]/.test(pw))             score++;
  if (/[0-9]/.test(pw))             score++;
  if (/[^A-Za-z0-9]/.test(pw))     score++;
  return score;
};
const strengthLabel  = ['', 'Very Weak', 'Weak', 'Fair', 'Strong', 'Very Strong'];
const strengthColor  = ['', 'var(--danger)', 'var(--danger)', 'var(--warning)', 'var(--success)', 'var(--success)'];



export default function Register() {
  const [showPass, setShowPass]       = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading]         = useState(false);
  const [apiError, setApiError]       = useState('');
  const [verificationEmail, setVerificationEmail] = useState<string | null>(null);
  const [verificationCode, setVerificationCode] = useState('');
  const [pendingPayload, setPendingPayload] = useState<RegisterPayload | null>(null);
  const navigate  = useNavigate();
  const { login } = useAuthStore();

  const { register, handleSubmit, watch, setValue, formState: { errors, touchedFields } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { role: 'candidate', agreeTerms: false as unknown as true },
    mode: 'onTouched',
  });

  const role     = watch('role');
  const password = watch('password') || '';
  const agree    = watch('agreeTerms');
  const strength = getStrength(password);

  const onGoogle = async (credential: string) => {
    if (loading) return;
    if (!agree) { setApiError('Please accept the terms before continuing with Google.'); return; }
    setLoading(true);
    setApiError('');
    try {
      const { data } = await authApi.google(credential, role, 'register', true);
      login(data.user, data.token);
      navigate(getRoleDashboard(data.user.role), { replace: true });
    } catch (error) {
      setApiError((error as { response?: { data?: { detail?: string } } }).response?.data?.detail || 'Google sign-up failed. Please try again.');
    } finally { setLoading(false); }
  };

  const startRegistration = async (payload: RegisterPayload) => {
    setLoading(true);
    setApiError('');
    try {
      const res = await authApi.register(payload);
      setPendingPayload(payload);
      setVerificationEmail(res.data.email);
      setVerificationCode('');
      toast.success('Verification code sent. Check your inbox.');
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number; data?: { message?: string; detail?: string } } })?.response?.status;
      const msg    = (err as { response?: { data?: { message?: string; detail?: string } } })?.response?.data?.message
                  || (err as { response?: { data?: { message?: string; detail?: string } } })?.response?.data?.detail;

      if (status === 409) setApiError('An account with this email already exists. Sign in instead.');
      else if (status === 400 && msg?.includes('email')) setApiError(msg);
      else setApiError(msg || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = async (data: FormData) => startRegistration({
    name: `${data.firstName} ${data.lastName}`,
    email: data.email,
    phone: data.phone,
    password: data.password,
    role: data.role,
  });

  const verifyRegistration = async () => {
    if (!verificationEmail || !/^\d{6}$/.test(verificationCode)) {
      setApiError('Enter the six-digit code sent to your email.');
      return;
    }
    setLoading(true);
    setApiError('');
    try {
      const result = await authApi.verifyRegistration(verificationEmail, verificationCode);
      login(result.data.user, result.data.token);
      toast.success('Email verified. Welcome to RecruitaX!');
      navigate(getRoleDashboard(result.data.user.role));
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      setApiError(message || 'Could not verify this code.');
    } finally {
      setLoading(false);
    }
  };

  const labelStyle = { fontSize:12, color:'var(--text-secondary)', fontWeight:500 as const, letterSpacing:'0.5px', display:'block', marginBottom:6 };
  const iconStyle  = { position:'absolute' as const, left:13, top:'50%', transform:'translateY(-50%)', color:'var(--text-muted)', pointerEvents:'none' as const };

  const fieldBorder = (field: keyof FormData) =>
    touchedFields[field] && errors[field]
      ? { border:'1px solid rgba(239,68,68,0.50)', boxShadow:'0 0 0 3px rgba(239,68,68,0.08)' }
      : touchedFields[field] && !errors[field]
      ? { border:'1px solid rgba(16,185,129,0.40)' }
      : {};

  if (verificationEmail) {
    return (
      <div className="min-h-screen bg-[var(--void)] flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
        <motion.div variants={staggerContainer} initial="hidden" animate="show" style={{ width:'100%', maxWidth:440, position:'relative', zIndex:1 }}>
          <motion.div variants={fadeInUp} style={{ textAlign:'center', marginBottom:28 }}>
            <img src="/logo.png" alt="RecruitaX" style={{ width:46, height:46, borderRadius:10, objectFit:'cover', marginBottom:10 }}/>
            <h1 style={{ fontFamily:'"Sora",sans-serif', fontSize:22, fontWeight:700, color:'var(--text-primary)', marginBottom:6 }}>Verify your email</h1>
            <p style={{ color:'var(--text-secondary)', fontSize:13, lineHeight:1.7 }}>We sent a six-digit code to <strong style={{ color:'var(--text-primary)' }}>{verificationEmail}</strong>. Your account will be created after verification.</p>
          </motion.div>
          <motion.div variants={fadeInUp} className="card p-5 sm:p-8">
            {apiError && <p style={{ fontSize:13, color:'var(--danger)', marginBottom:16 }}>⚠ {apiError}</p>}
            <label style={labelStyle}>VERIFICATION CODE</label>
            <input value={verificationCode} onChange={event => setVerificationCode(event.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="123456" className="input-dark" style={{ textAlign:'center', letterSpacing:8, fontFamily:'"JetBrains Mono",monospace', fontSize:22, marginBottom:16 }}/>
            <button type="button" onClick={verifyRegistration} className="btn-primary btn-primary-lg" style={{ width:'100%', justifyContent:'center' }} disabled={loading}>
              {loading ? 'Verifying…' : <>Verify and create account <ChevronRight size={16}/></>}
            </button>
            <div style={{ display:'flex', justifyContent:'space-between', gap:12, marginTop:16 }}>
              <button type="button" onClick={() => { setVerificationEmail(null); setApiError(''); }} className="btn-ghost" style={{ height:36, fontSize:12 }}>Use another email</button>
              <button type="button" onClick={() => pendingPayload && void startRegistration(pendingPayload)} className="btn-ghost" style={{ height:36, fontSize:12 }} disabled={loading}>Resend code</button>
            </div>
          </motion.div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--void)] flex items-center justify-center py-8 px-4 sm:p-8 relative overflow-hidden">
      {/* Ambient orbs */}
      <div style={{ position:'absolute', width:450, height:450, background:'radial-gradient(circle, rgba(27,79,216,0.10) 0%, transparent 70%)', top:'0%', right:'0%', pointerEvents:'none' }}/>
      <div style={{ position:'absolute', width:300, height:300, background:'radial-gradient(circle, rgba(129,140,248,0.07) 0%, transparent 70%)', bottom:'10%', left:'5%', pointerEvents:'none' }}/>

      <motion.div
        variants={staggerContainer} initial="hidden" animate="show"
        style={{ width:'100%', maxWidth:540, position:'relative', zIndex:1 }}
      >
        {/* Brand */}
        <motion.div variants={fadeInUp} style={{ textAlign:'center', marginBottom:28 }}>
          <div style={{ display:'inline-flex', alignItems:'center', gap:10, marginBottom:10 }}>
            <img src="/logo.png" alt="RecruitaX" style={{ width:42, height:42, borderRadius:9, objectFit:'cover' }}/>
            <span style={{ fontFamily:'"Sora",sans-serif', fontSize:24, fontWeight:700, color:'var(--text-primary)' }}>
              Recruita<span style={{ color:'var(--cyan)' }}>X</span>
            </span>
          </div>
          <h1 style={{ fontFamily:'"Sora",sans-serif', fontSize:20, fontWeight:700, color:'var(--text-primary)', marginBottom:4 }}>Create Your Account</h1>
          <p style={{ color:'var(--text-muted)', fontSize:13 }}>
            Already registered?{' '}
            <Link to="/login" style={{ color:'var(--cyan)', textDecoration:'none', fontWeight:500 }}>Sign in</Link>
          </p>
        </motion.div>

        <motion.div variants={fadeInUp} className="card p-5 sm:p-8">

          {/* Global error */}
          <AnimatePresence>
            {apiError && (
              <motion.div initial={{ opacity:0, y:-8 }} animate={{ opacity:1, y:0 }} exit={{ opacity:0 }}
                style={{ padding:'10px 14px', background:'rgba(239,68,68,0.08)', border:'1px solid rgba(239,68,68,0.20)', borderRadius:8, marginBottom:18 }}
              >
                <p style={{ fontSize:13, color:'var(--danger)' }}>⚠ {apiError}</p>
              </motion.div>
            )}
          </AnimatePresence>

          <form onSubmit={handleSubmit(onSubmit)} style={{ display:'flex', flexDirection:'column', gap:16 }} noValidate>

            {/* Role picker */}
            <div>
              <label style={labelStyle}>REGISTER AS</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
                {([['candidate','👤','Job Seeker'],['hr_manager','💼','HR Manager']] as const).map(([r, icon, label]) => (
                  <label key={r} style={{
                    display:'flex', alignItems:'center', gap:12, padding:'12px 16px', borderRadius:10, cursor:'pointer',
                    border:`1px solid ${role===r ? 'rgba(0,212,255,0.40)' : 'rgba(var(--neutral-rgb),0.06)'}`,
                    background: role===r ? 'rgba(0,212,255,0.06)' : 'rgba(var(--neutral-rgb),0.02)',
                    transition:'all 200ms',
                  }}>
                    <input {...register('role')} type="radio" value={r} style={{ display:'none' }}/>
                    <span style={{ fontSize:20 }}>{icon}</span>
                    <div>
                      <p style={{ fontSize:13, fontWeight:600, color: role===r ? 'var(--cyan)' : 'var(--text-primary)', marginBottom:1 }}>{label}</p>
                      <p style={{ fontSize:11, color:'var(--text-muted)' }}>{r==='candidate'?'Apply to jobs':'Post jobs'}</p>
                    </div>
                    {role===r && <CheckCircle size={16} color="var(--cyan)" style={{ marginLeft:'auto', flexShrink:0 }}/>}
                  </label>
                ))}
              </div>
            </div>

            {/* Name row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              {(['firstName','lastName'] as const).map((f, i) => (
                <div key={f}>
                  <label htmlFor={f} style={labelStyle}>{i===0?'FIRST NAME':'LAST NAME'}</label>
                  <div style={{ position:'relative' }}>
                    <User size={14} style={iconStyle}/>
                    <input id={f} {...register(f)} placeholder={i===0?'First name':'Last name'} className="input-dark" style={{ paddingLeft:36, ...fieldBorder(f) }}/>
                  </div>
                  {errors[f] && <p style={{ fontSize:11, color:'var(--danger)', marginTop:3 }}>⚠ {errors[f]?.message}</p>}
                </div>
              ))}
            </div>

            {/* Email */}
            <div>
              <label htmlFor="reg-email" style={labelStyle}>EMAIL ADDRESS</label>
              <div style={{ position:'relative' }}>
                <Mail size={14} style={iconStyle}/>
                <input id="reg-email" {...register('email')} type="email" placeholder="you@example.com" className="input-dark" style={{ paddingLeft:36, ...fieldBorder('email') }}/>
              </div>
              {errors.email && <p style={{ fontSize:11, color:'var(--danger)', marginTop:3 }}>⚠ {errors.email.message}</p>}
            </div>

            {/* Phone */}
            <div>
              <label htmlFor="phone" style={labelStyle}>PHONE NUMBER</label>
              <div style={{ position:'relative' }}>
                <Phone size={14} style={iconStyle}/>
                <input id="phone" {...register('phone')} type="tel" placeholder="+92 300 1234567" className="input-dark" style={{ paddingLeft:36, ...fieldBorder('phone') }}/>
              </div>
              {errors.phone && <p style={{ fontSize:11, color:'var(--danger)', marginTop:3 }}>⚠ {errors.phone.message}</p>}
            </div>

            {/* Passwords */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              {/* Password */}
              <div>
                <label htmlFor="reg-password" style={labelStyle}>PASSWORD</label>
                <div style={{ position:'relative' }}>
                  <Lock size={14} style={iconStyle}/>
                  <input id="reg-password" {...register('password')} type={showPass?'text':'password'} placeholder="Min 8 chars" className="input-dark" style={{ paddingLeft:36, paddingRight:38, ...fieldBorder('password') }}/>
                  <button type="button" onClick={()=>setShowPass(!showPass)} style={{ position:'absolute', right:10, top:'50%', transform:'translateY(-50%)', background:'none', border:'none', color:'var(--text-muted)', cursor:'pointer', padding:0, display:'flex' }}>
                    {showPass ? <EyeOff size={14}/> : <Eye size={14}/>}
                  </button>
                </div>
                {errors.password && <p style={{ fontSize:11, color:'var(--danger)', marginTop:3 }}>⚠ {errors.password.message}</p>}
                {/* Strength bar */}
                {password.length > 0 && (
                  <div style={{ marginTop:6 }}>
                    <div style={{ display:'flex', gap:3 }}>
                      {[1,2,3,4,5].map(i => (
                        <div key={i} style={{ flex:1, height:3, borderRadius:2, transition:'background 300ms', background: i<=strength ? strengthColor[strength] : 'rgba(var(--neutral-rgb),0.06)' }}/>
                      ))}
                    </div>
                    <p style={{ fontSize:10, color:strengthColor[strength], marginTop:3 }}>{strengthLabel[strength]}</p>
                  </div>
                )}
              </div>
              {/* Confirm */}
              <div>
                <label htmlFor="confirmPassword" style={labelStyle}>CONFIRM</label>
                <div style={{ position:'relative' }}>
                  <Lock size={14} style={iconStyle}/>
                  <input id="confirmPassword" {...register('confirmPassword')} type={showConfirm?'text':'password'} placeholder="Repeat password" className="input-dark" style={{ paddingLeft:36, paddingRight:38, ...fieldBorder('confirmPassword') }}/>
                  <button type="button" onClick={()=>setShowConfirm(!showConfirm)} style={{ position:'absolute', right:10, top:'50%', transform:'translateY(-50%)', background:'none', border:'none', color:'var(--text-muted)', cursor:'pointer', padding:0, display:'flex' }}>
                    {showConfirm ? <EyeOff size={14}/> : <Eye size={14}/>}
                  </button>
                </div>
                {errors.confirmPassword && <p style={{ fontSize:11, color:'var(--danger)', marginTop:3 }}>⚠ {errors.confirmPassword.message}</p>}
              </div>
            </div>


            {/* Terms */}
            <label style={{ display:'flex', alignItems:'flex-start', gap:10, cursor:'pointer' }}>
              <div
                onClick={() => setValue('agreeTerms', !agree as unknown as true)}
                style={{
                  width:18, height:18, borderRadius:4, flexShrink:0, marginTop:1,
                  border:`1px solid ${agree ? 'rgba(0,212,255,0.50)' : errors.agreeTerms ? 'rgba(239,68,68,0.50)' : 'rgba(var(--neutral-rgb),0.12)'}`,
                  background: agree ? 'rgba(0,212,255,0.15)' : 'transparent',
                  display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer', transition:'all 200ms',
                }}
              >
                {agree && <span style={{ fontSize:11, color:'var(--cyan)', lineHeight:1 }}>✓</span>}
              </div>
              <span style={{ fontSize:13, color:'var(--text-secondary)', lineHeight:1.6 }}>
                I agree to the{' '}
                <a href="#" style={{ color:'var(--cyan)', textDecoration:'none' }}>Terms of Service</a>
                {' '}and{' '}
                <a href="#" style={{ color:'var(--cyan)', textDecoration:'none' }}>Privacy Policy</a>
              </span>
            </label>
            {errors.agreeTerms && <p style={{ fontSize:11, color:'var(--danger)', marginTop:-10 }}>⚠ {errors.agreeTerms.message}</p>}

            {/* Submit */}
            <button
              type="submit" id="btn-register"
              className="btn-primary btn-primary-lg"
              style={{ width:'100%', justifyContent:'center', marginTop:4 }}
              disabled={loading}
            >
              {loading ? (
                <>
                  <span style={{ width:16, height:16, border:'2px solid rgba(var(--neutral-rgb),0.3)', borderTopColor:'#fff', borderRadius:'50%', animation:'spin 0.7s linear infinite', display:'inline-block' }}/>
                  Creating Account...
                </>
              ) : (
                <>Create Account <ChevronRight size={16}/></>
              )}
            </button>
          </form>
          <GoogleSignInButton onCredential={onGoogle} disabled={loading || !agree} />
        </motion.div>

        <motion.p variants={fadeInUp} style={{ textAlign:'center', fontSize:12, color:'var(--text-muted)', marginTop:20 }}>
          © 2026 RecruitaX — FAST NUCES Chiniot-Faisalabad
        </motion.p>
      </motion.div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
