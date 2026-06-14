// src/pages/auth/Register.tsx
import { useState, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { User, Mail, Phone, Lock, Eye, EyeOff, Upload, X, CheckCircle, ChevronRight } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { authApi } from '../../api/auth.api';
import { fadeInUp, staggerContainer } from '../../constants/animations';
import { useAuthStore } from '../../store/authStore';
import { getRoleDashboard } from '../../constants/routes';


const schema = z.object({
  firstName:       z.string().min(2, 'Min 2 characters').max(30),
  lastName:        z.string().min(2, 'Min 2 characters').max(30),
  email:           z.string().email('Enter a valid email address'),
  phone:           z.string().min(10, 'Enter a valid phone number').max(15),
  role:            z.enum(['candidate', 'hr_manager', 'admin']),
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
const strengthColor  = ['', '#EF4444', '#EF4444', '#F59E0B', '#10B981', '#10B981'];



export default function Register() {
  const [showPass, setShowPass]       = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading]         = useState(false);
  const [apiError, setApiError]       = useState('');
  const [cvFile, setCvFile]           = useState<File | null>(null);
  const [cvDragOver, setCvDragOver]   = useState(false);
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

  // Drag-and-drop for CV
  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); setCvDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f && (f.type.includes('pdf') || f.name.match(/\.(doc|docx)$/))) {
      if (f.size > 5 * 1024 * 1024) { toast.error('File too large (max 5MB)'); return; }
      setCvFile(f);
    } else {
      toast.error('Only PDF, DOC, DOCX files are accepted');
    }
  }, []);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { toast.error('File too large (max 5MB)'); return; }
    setCvFile(f);
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    setApiError('');
    try {
      const res = await authApi.loginWithGoogle();
      login(res.data.user, res.data.token);
      toast.success('Account linked successfully!');
      navigate(getRoleDashboard(res.data.user.role));
    } catch (err: any) {
      setApiError(err.response?.data?.message || 'Google registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    setApiError('');
    try {
      await authApi.register({ name: `${data.firstName} ${data.lastName}`, email: data.email, password: data.password, role: data.role, cvFile: cvFile || undefined });
      toast.success('Account created! Signing you in...');
      // Auto-login after registration
      try {
        const res = await authApi.login({ email: data.email, password: data.password, role: data.role });
        login(res.data.user, res.data.token);
        navigate(getRoleDashboard(res.data.user.role));
      } catch {
        navigate('/login');
      }
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number; data?: { message?: string } } })?.response?.status;
      const msg    = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;



      if (status === 409) setApiError('An account with this email already exists. Sign in instead.');
      else setApiError(msg || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const labelStyle = { fontSize:12, color:'#8BA3C7', fontWeight:500 as const, letterSpacing:'0.5px', display:'block', marginBottom:6 };
  const iconStyle  = { position:'absolute' as const, left:13, top:'50%', transform:'translateY(-50%)', color:'#3D5A80', pointerEvents:'none' as const };

  const fieldBorder = (field: keyof FormData) =>
    touchedFields[field] && errors[field]
      ? { border:'1px solid rgba(239,68,68,0.50)', boxShadow:'0 0 0 3px rgba(239,68,68,0.08)' }
      : touchedFields[field] && !errors[field]
      ? { border:'1px solid rgba(16,185,129,0.40)' }
      : {};

  return (
    <div className="min-h-screen bg-[#030B18] flex items-center justify-center py-8 px-4 sm:p-8 relative overflow-hidden">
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
            <span style={{ fontFamily:'"Sora",sans-serif', fontSize:24, fontWeight:700, color:'#E8F0FF' }}>
              Recruita<span style={{ color:'#00D4FF' }}>X</span>
            </span>
          </div>
          <h1 style={{ fontFamily:'"Sora",sans-serif', fontSize:20, fontWeight:700, color:'#E8F0FF', marginBottom:4 }}>Create Your Account</h1>
          <p style={{ color:'#3D5A80', fontSize:13 }}>
            Already registered?{' '}
            <Link to="/login" style={{ color:'#00D4FF', textDecoration:'none', fontWeight:500 }}>Sign in</Link>
          </p>
        </motion.div>

        <motion.div variants={fadeInUp} className="card p-5 sm:p-8">

          {/* Global error */}
          <AnimatePresence>
            {apiError && (
              <motion.div initial={{ opacity:0, y:-8 }} animate={{ opacity:1, y:0 }} exit={{ opacity:0 }}
                style={{ padding:'10px 14px', background:'rgba(239,68,68,0.08)', border:'1px solid rgba(239,68,68,0.20)', borderRadius:8, marginBottom:18 }}
              >
                <p style={{ fontSize:13, color:'#EF4444' }}>⚠ {apiError}</p>
              </motion.div>
            )}
          </AnimatePresence>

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
            <span style={{ fontSize: 12, color: '#3D5A80' }}>OR REGISTER WITH EMAIL</span>
            <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.06)' }} />
          </div>

          <form onSubmit={handleSubmit(onSubmit)} style={{ display:'flex', flexDirection:'column', gap:16 }} noValidate>

            {/* Role picker */}
            <div>
              <label style={labelStyle}>REGISTER AS</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
                {([['candidate','👤','Job Seeker'],['hr_manager','💼','HR Manager'],['admin','🛡️','System Admin']] as const).map(([r, icon, label]) => (
                  <label key={r} style={{
                    display:'flex', alignItems:'center', gap:12, padding:'12px 16px', borderRadius:10, cursor:'pointer',
                    border:`1px solid ${role===r ? 'rgba(0,212,255,0.40)' : 'rgba(255,255,255,0.06)'}`,
                    background: role===r ? 'rgba(0,212,255,0.06)' : 'rgba(255,255,255,0.02)',
                    transition:'all 200ms',
                  }}>
                    <input {...register('role')} type="radio" value={r} style={{ display:'none' }}/>
                    <span style={{ fontSize:20 }}>{icon}</span>
                    <div>
                      <p style={{ fontSize:13, fontWeight:600, color: role===r ? '#00D4FF' : '#E8F0FF', marginBottom:1 }}>{label}</p>
                      <p style={{ fontSize:11, color:'#3D5A80' }}>{r==='candidate'?'Apply to jobs':r==='admin'?'Manage system':'Post jobs'}</p>
                    </div>
                    {role===r && <CheckCircle size={16} color="#00D4FF" style={{ marginLeft:'auto', flexShrink:0 }}/>}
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
                  {errors[f] && <p style={{ fontSize:11, color:'#EF4444', marginTop:3 }}>⚠ {errors[f]?.message}</p>}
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
              {errors.email && <p style={{ fontSize:11, color:'#EF4444', marginTop:3 }}>⚠ {errors.email.message}</p>}
            </div>

            {/* Phone */}
            <div>
              <label htmlFor="phone" style={labelStyle}>PHONE NUMBER</label>
              <div style={{ position:'relative' }}>
                <Phone size={14} style={iconStyle}/>
                <input id="phone" {...register('phone')} type="tel" placeholder="+92 300 1234567" className="input-dark" style={{ paddingLeft:36, ...fieldBorder('phone') }}/>
              </div>
              {errors.phone && <p style={{ fontSize:11, color:'#EF4444', marginTop:3 }}>⚠ {errors.phone.message}</p>}
            </div>

            {/* Passwords */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              {/* Password */}
              <div>
                <label htmlFor="reg-password" style={labelStyle}>PASSWORD</label>
                <div style={{ position:'relative' }}>
                  <Lock size={14} style={iconStyle}/>
                  <input id="reg-password" {...register('password')} type={showPass?'text':'password'} placeholder="Min 8 chars" className="input-dark" style={{ paddingLeft:36, paddingRight:38, ...fieldBorder('password') }}/>
                  <button type="button" onClick={()=>setShowPass(!showPass)} style={{ position:'absolute', right:10, top:'50%', transform:'translateY(-50%)', background:'none', border:'none', color:'#3D5A80', cursor:'pointer', padding:0, display:'flex' }}>
                    {showPass ? <EyeOff size={14}/> : <Eye size={14}/>}
                  </button>
                </div>
                {errors.password && <p style={{ fontSize:11, color:'#EF4444', marginTop:3 }}>⚠ {errors.password.message}</p>}
                {/* Strength bar */}
                {password.length > 0 && (
                  <div style={{ marginTop:6 }}>
                    <div style={{ display:'flex', gap:3 }}>
                      {[1,2,3,4,5].map(i => (
                        <div key={i} style={{ flex:1, height:3, borderRadius:2, transition:'background 300ms', background: i<=strength ? strengthColor[strength] : 'rgba(255,255,255,0.06)' }}/>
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
                  <button type="button" onClick={()=>setShowConfirm(!showConfirm)} style={{ position:'absolute', right:10, top:'50%', transform:'translateY(-50%)', background:'none', border:'none', color:'#3D5A80', cursor:'pointer', padding:0, display:'flex' }}>
                    {showConfirm ? <EyeOff size={14}/> : <Eye size={14}/>}
                  </button>
                </div>
                {errors.confirmPassword && <p style={{ fontSize:11, color:'#EF4444', marginTop:3 }}>⚠ {errors.confirmPassword.message}</p>}
              </div>
            </div>

            {/* CV Upload (candidate only) */}
            <AnimatePresence>
              {role==='candidate' && (
                <motion.div initial={{ opacity:0, height:0 }} animate={{ opacity:1, height:'auto' }} exit={{ opacity:0, height:0 }}>
                  <label style={labelStyle}>CV / RESUME <span style={{ color:'#3D5A80', fontWeight:400 }}>(optional)</span></label>
                  {cvFile ? (
                    <div style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 14px', background:'rgba(16,185,129,0.08)', border:'1px solid rgba(16,185,129,0.25)', borderRadius:10 }}>
                      <CheckCircle size={16} color="#10B981" style={{ flexShrink:0 }}/>
                      <div style={{ flex:1, minWidth:0 }}>
                        <p style={{ fontSize:13, color:'#E8F0FF', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{cvFile.name}</p>
                        <p style={{ fontSize:11, color:'#3D5A80' }}>{(cvFile.size/1024).toFixed(0)} KB</p>
                      </div>
                      <button type="button" onClick={()=>setCvFile(null)} style={{ background:'none', border:'none', color:'#3D5A80', cursor:'pointer', padding:0, display:'flex' }}>
                        <X size={16}/>
                      </button>
                    </div>
                  ) : (
                    <label
                      htmlFor="cv-upload"
                      onDragOver={e=>{e.preventDefault();setCvDragOver(true);}}
                      onDragLeave={()=>setCvDragOver(false)}
                      onDrop={handleDrop}
                      style={{
                        display:'flex', flexDirection:'column', alignItems:'center', gap:8, padding:'20px 16px',
                        background: cvDragOver ? 'rgba(0,212,255,0.06)' : '#070F1E',
                        border:`1px dashed ${cvDragOver ? 'rgba(0,212,255,0.50)' : 'rgba(0,212,255,0.20)'}`,
                        borderRadius:10, cursor:'pointer', transition:'all 200ms', textAlign:'center',
                      }}
                    >
                      <Upload size={20} color={cvDragOver ? '#00D4FF' : '#3D5A80'}/>
                      <div>
                        <p style={{ fontSize:13, color: cvDragOver ? '#00D4FF' : '#8BA3C7' }}>
                          {cvDragOver ? 'Drop to upload' : 'Drag & drop or click to upload'}
                        </p>
                        <p style={{ fontSize:11, color:'#3D5A80' }}>PDF, DOC, DOCX — max 5MB</p>
                      </div>
                      <input id="cv-upload" type="file" accept=".pdf,.doc,.docx" style={{ display:'none' }} onChange={handleFileInput}/>
                    </label>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Terms */}
            <label style={{ display:'flex', alignItems:'flex-start', gap:10, cursor:'pointer' }}>
              <div
                onClick={() => setValue('agreeTerms', !agree as unknown as true)}
                style={{
                  width:18, height:18, borderRadius:4, flexShrink:0, marginTop:1,
                  border:`1px solid ${agree ? 'rgba(0,212,255,0.50)' : errors.agreeTerms ? 'rgba(239,68,68,0.50)' : 'rgba(255,255,255,0.12)'}`,
                  background: agree ? 'rgba(0,212,255,0.15)' : 'transparent',
                  display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer', transition:'all 200ms',
                }}
              >
                {agree && <span style={{ fontSize:11, color:'#00D4FF', lineHeight:1 }}>✓</span>}
              </div>
              <span style={{ fontSize:13, color:'#8BA3C7', lineHeight:1.6 }}>
                I agree to the{' '}
                <a href="#" style={{ color:'#00D4FF', textDecoration:'none' }}>Terms of Service</a>
                {' '}and{' '}
                <a href="#" style={{ color:'#00D4FF', textDecoration:'none' }}>Privacy Policy</a>
              </span>
            </label>
            {errors.agreeTerms && <p style={{ fontSize:11, color:'#EF4444', marginTop:-10 }}>⚠ {errors.agreeTerms.message}</p>}

            {/* Submit */}
            <button
              type="submit" id="btn-register"
              className="btn-primary btn-primary-lg"
              style={{ width:'100%', justifyContent:'center', marginTop:4 }}
              disabled={loading}
            >
              {loading ? (
                <>
                  <span style={{ width:16, height:16, border:'2px solid rgba(255,255,255,0.3)', borderTopColor:'#fff', borderRadius:'50%', animation:'spin 0.7s linear infinite', display:'inline-block' }}/>
                  Creating Account...
                </>
              ) : (
                <>Create Account <ChevronRight size={16}/></>
              )}
            </button>
          </form>
        </motion.div>

        <motion.p variants={fadeInUp} style={{ textAlign:'center', fontSize:12, color:'#3D5A80', marginTop:20 }}>
          © 2026 RecruitaX — FAST NUCES Chiniot-Faisalabad
        </motion.p>
      </motion.div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
