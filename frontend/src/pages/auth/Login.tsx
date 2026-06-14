// src/pages/auth/Login.tsx
import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Mail, Lock, Eye, EyeOff, Zap } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { authApi } from '../../api/auth.api';
import { useAuthStore } from '../../store/authStore';
import { getRoleDashboard } from '../../constants/routes';
import { fadeInUp, staggerContainer } from '../../constants/animations';
import type { User } from '../../types';

const schema = z.object({
  email:      z.string().email('Enter a valid email address'),
  password:   z.string().min(6, 'Password must be at least 6 characters'),
  role:       z.enum(['candidate', 'hr_manager', 'admin']),
  rememberMe: z.boolean().optional(),
});
type FormData = z.infer<typeof schema>;

// ── Demo credentials per role ─────────────────────────────────────
const DEMO: Record<string, { email: string; password: string; user: User }> = {
  candidate: {
    email: 'candidate@demo.com',
    password: 'demo1234',
    user: { userId:'demo-c1', name:'Asad Asghar', email:'candidate@demo.com', role:'candidate', isActive:true },
  },
  hr_manager: {
    email: 'hr@demo.com',
    password: 'demo1234',
    user: { userId:'demo-h1', name:'Mudassar Nawaz', email:'hr@demo.com', role:'hr_manager', isActive:true },
  },
  admin: {
    email: 'admin@demo.com',
    password: 'demo1234',
    user: { userId:'demo-a1', name:'Admin User', email:'admin@demo.com', role:'admin', isActive:true },
  },
};

export default function Login() {
  const [showPass, setShowPass]     = useState(false);
  const [loading, setLoading]       = useState(false);
  const [apiError, setApiError]     = useState('');
  const navigate   = useNavigate();
  const { login }  = useAuthStore();

  const { register, handleSubmit, watch, setValue, formState: { errors, touchedFields } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { role: 'candidate', rememberMe: false },
    mode: 'onTouched',
  });

  const selectedRole = watch('role');

  const fillDemo = () => {
    const d = DEMO[selectedRole];
    setValue('email', d.email);
    setValue('password', d.password);
    toast('Demo credentials filled!', { icon: '⚡' });
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    setApiError('');
    try {
      const res = await authApi.loginWithGoogle();
      login(res.data.user, res.data.token);
      toast.success(`Welcome back, ${res.data.user.name.split(' ')[0]}!`);
      navigate(getRoleDashboard(res.data.user.role));
    } catch (err: any) {
      setApiError(err.response?.data?.message || 'Google login failed.');
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    setApiError('');
    try {
      const res = await authApi.login({ email: data.email, password: data.password, role: data.role });
      login(res.data.user, res.data.token);
      toast.success(`Welcome back, ${res.data.user.name.split(' ')[0]}!`);
      navigate(getRoleDashboard(res.data.user.role));
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number; data?: { message?: string; detail?: string } } })?.response?.status;
      const msg    = (err as { response?: { data?: { message?: string; detail?: string } } })?.response?.data?.detail
                  || (err as { response?: { data?: { message?: string } } })?.response?.data?.message;



      if (status === 401) setApiError('Incorrect email or password. Please try again.');
      else if (status === 404) setApiError('No account found with this email.');
      else setApiError(msg || 'Unable to connect. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  const inputWrap  = { position: 'relative' as const };
  const iconStyle  = { position: 'absolute' as const, left: 13, top: '50%', transform: 'translateY(-50%)', color: '#3D5A80', pointerEvents: 'none' as const };
  const labelStyle = { fontSize: 12, color: '#8BA3C7', fontWeight: 500, letterSpacing: '0.5px', display: 'block', marginBottom: 6 } as const;

  const fieldError = (field: keyof FormData) =>
    touchedFields[field] && errors[field]
      ? { border: '1px solid rgba(239,68,68,0.50)', boxShadow: '0 0 0 3px rgba(239,68,68,0.08)' }
      : touchedFields[field] && !errors[field]
      ? { border: '1px solid rgba(16,185,129,0.40)' }
      : {};

  return (
    <div className="min-h-screen bg-[#030B18] flex items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Ambient glow orbs */}
      <div style={{ position:'absolute', width:500, height:500, background:'radial-gradient(circle, rgba(27,79,216,0.12) 0%, transparent 70%)', top:'-10%', left:'-5%', pointerEvents:'none' }}/>
      <div style={{ position:'absolute', width:350, height:350, background:'radial-gradient(circle, rgba(0,212,255,0.07) 0%, transparent 70%)', bottom:'5%', right:'5%', pointerEvents:'none' }}/>

      <motion.div
        variants={staggerContainer} initial="hidden" animate="show"
        style={{ width:'100%', maxWidth:440, position:'relative', zIndex:1 }}
      >
        {/* Brand */}
        <motion.div variants={fadeInUp} style={{ textAlign:'center', marginBottom:32 }}>
          <div style={{ display:'inline-flex', alignItems:'center', gap:12, marginBottom:10 }}>
            <img src="/logo.png" alt="RecruitaX" style={{ width:46, height:46, borderRadius:10, objectFit:'cover' }}/>
            <span style={{ fontFamily:'"Sora",sans-serif', fontSize:28, fontWeight:700, color:'#E8F0FF' }}>
              Recruita<span style={{ color:'#00D4FF' }}>X</span>
            </span>
          </div>
          <p style={{ color:'#8BA3C7', fontSize:13 }}>AI-Powered Automated Interview System</p>
        </motion.div>

        {/* Card */}
        <motion.div variants={fadeInUp} className="card p-6 sm:p-9">
          <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:24 }}>
            <div>
              <h1 style={{ fontFamily:'"Sora",sans-serif', fontSize:22, fontWeight:700, color:'#E8F0FF', marginBottom:4 }}>
                Sign In
              </h1>
              <p style={{ color:'#3D5A80', fontSize:13 }}>
                Don't have an account?{' '}
                <Link to="/register" style={{ color:'#00D4FF', textDecoration:'none', fontWeight:500 }}>Create one</Link>
              </p>
            </div>
            {/* Demo Button */}
            <button
              type="button" onClick={fillDemo}
              style={{ display:'inline-flex', alignItems:'center', gap:6, padding:'6px 12px', background:'rgba(245,158,11,0.10)', border:'1px solid rgba(245,158,11,0.25)', borderRadius:8, color:'#F59E0B', fontSize:11, fontWeight:600, cursor:'pointer', flexShrink:0 }}
            >
              <Zap size={12}/> Demo
            </button>
          </div>

          {/* Global API error */}
          {apiError && (
            <motion.div initial={{ opacity:0, y:-8 }} animate={{ opacity:1, y:0 }}
              style={{ padding:'10px 14px', background:'rgba(239,68,68,0.08)', border:'1px solid rgba(239,68,68,0.20)', borderRadius:8, marginBottom:18 }}
            >
              <p style={{ fontSize:13, color:'#EF4444' }}>⚠ {apiError}</p>
            </motion.div>
          )}

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading}
            style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, padding: '12px', background: '#fff', color: '#111827', borderRadius: 10, fontWeight: 600, fontSize: 14, marginBottom: 20, cursor: 'pointer', border: 'none' }}
          >
            <img src="https://www.svgrepo.com/show/475656/google-color.svg" alt="Google" style={{ width: 18, height: 18 }} />
            Continue with Google
          </button>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
            <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.06)' }} />
            <span style={{ fontSize: 12, color: '#3D5A80' }}>OR SIGN IN WITH EMAIL</span>
            <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.06)' }} />
          </div>

          <form onSubmit={handleSubmit(onSubmit)} style={{ display:'flex', flexDirection:'column', gap:18 }} noValidate>

            {/* Role Selector */}
            <div>
              <label style={labelStyle}>SIGNING IN AS</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                {(['candidate','hr_manager','admin'] as const).map(r => (
                  <label key={r} style={{
                    display:'flex', flexDirection:'column', alignItems:'center', gap:4,
                    padding:'10px 8px', borderRadius:10, cursor:'pointer',
                    border:`1px solid ${selectedRole===r ? 'rgba(0,212,255,0.40)' : 'rgba(255,255,255,0.06)'}`,
                    background: selectedRole===r ? 'rgba(0,212,255,0.06)' : 'rgba(255,255,255,0.02)',
                    transition:'all 200ms',
                  }}>
                    <input {...register('role')} type="radio" value={r} style={{ display:'none' }}/>
                    <span style={{ fontSize:16 }}>{r==='candidate'?'👤':r==='hr_manager'?'💼':'🛡️'}</span>
                    <span style={{ fontSize:11, fontWeight:600, color: selectedRole===r ? '#00D4FF' : '#3D5A80', letterSpacing:'0.3px' }}>
                      {r==='candidate'?'Candidate':r==='hr_manager'?'HR Manager':'Admin'}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Email */}
            <div>
              <label htmlFor="email" style={labelStyle}>EMAIL ADDRESS</label>
              <div style={inputWrap}>
                <Mail size={15} style={iconStyle}/>
                <input
                  id="email" {...register('email')}
                  type="email" placeholder="you@example.com"
                  className="input-dark" style={{ paddingLeft:38, ...fieldError('email') }}
                  autoComplete="email"
                />
              </div>
              {errors.email && <p style={{ fontSize:12, color:'#EF4444', marginTop:4 }}>⚠ {errors.email.message}</p>}
            </div>

            {/* Password */}
            <div>
              <div style={{ display:'flex', justifyContent:'space-between', marginBottom:6 }}>
                <label htmlFor="password" style={{ ...labelStyle, marginBottom:0 }}>PASSWORD</label>
                <Link to="/forgot-password" style={{ fontSize:12, color:'#00D4FF', textDecoration:'none' }}>
                  Forgot password?
                </Link>
              </div>
              <div style={inputWrap}>
                <Lock size={15} style={iconStyle}/>
                <input
                  id="password" {...register('password')}
                  type={showPass ? 'text' : 'password'}
                  placeholder="••••••••"
                  className="input-dark" style={{ paddingLeft:38, paddingRight:42, ...fieldError('password') }}
                  autoComplete="current-password"
                />
                <button
                  type="button" onClick={() => setShowPass(!showPass)}
                  style={{ position:'absolute', right:12, top:'50%', transform:'translateY(-50%)', background:'none', border:'none', color:'#3D5A80', cursor:'pointer', padding:0, display:'flex' }}
                >
                  {showPass ? <EyeOff size={15}/> : <Eye size={15}/>}
                </button>
              </div>
              {errors.password && <p style={{ fontSize:12, color:'#EF4444', marginTop:4 }}>⚠ {errors.password.message}</p>}
            </div>

            {/* Remember Me */}
            <label style={{ display:'flex', alignItems:'center', gap:10, cursor:'pointer' }}>
              <div style={{ position:'relative', flexShrink:0 }}>
                <input {...register('rememberMe')} id="remember-me" type="checkbox" style={{ display:'none' }}/>
                <div onClick={() => setValue('rememberMe', !watch('rememberMe'))} style={{
                  width:18, height:18, borderRadius:4, border:`1px solid ${watch('rememberMe') ? 'rgba(0,212,255,0.50)' : 'rgba(255,255,255,0.12)'}`,
                  background: watch('rememberMe') ? 'rgba(0,212,255,0.15)' : 'transparent',
                  display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer', transition:'all 200ms',
                }}>
                  {watch('rememberMe') && <span style={{ fontSize:11, color:'#00D4FF', lineHeight:1 }}>✓</span>}
                </div>
              </div>
              <span style={{ fontSize:13, color:'#8BA3C7' }}>Remember me for 30 days</span>
            </label>

            {/* Submit */}
            <button
              type="submit" id="btn-login"
              className="btn-primary btn-primary-lg"
              style={{ width:'100%', justifyContent:'center', marginTop:4 }}
              disabled={loading}
            >
              {loading ? (
                <>
                  <span style={{ width:16, height:16, border:'2px solid rgba(255,255,255,0.3)', borderTopColor:'#fff', borderRadius:'50%', animation:'spin 0.7s linear infinite', display:'inline-block' }}/>
                  Signing in...
                </>
              ) : 'Sign In'}
            </button>

            {/* Demo hint */}
            <p style={{ fontSize:11, color:'#3D5A80', textAlign:'center', lineHeight:1.6 }}>
              No backend? Click <strong style={{ color:'#F59E0B' }}>Demo</strong> to auto-fill credentials for instant access.
            </p>
          </form>
        </motion.div>

        <motion.p variants={fadeInUp} style={{ textAlign:'center', fontSize:12, color:'#3D5A80', marginTop:24 }}>
          © 2026 RecruitaX — FAST NUCES Chiniot-Faisalabad
        </motion.p>
      </motion.div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
