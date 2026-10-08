// src/pages/candidate/Profile.tsx
import { useEffect, useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { User, Mail, Phone, Briefcase, Upload, Save, Edit2, Eye, Trash2, X } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { AIBadge } from '../../components/shared/AIBadge';
import { ScoreRing } from '../../components/ui/ScoreRing';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { useAuthStore } from '../../store/authStore';
import { candidateApi } from '../../api/candidate.api';
import type { CandidateProfileUpdate, DashboardStats } from '../../api/candidate.api';
import { usePrivateMedia } from '../../hooks/usePrivateMedia';
import toast from 'react-hot-toast';

interface ProfileFormData {
  name: string;
  email: string;
  phone: string;
  headline: string;
  bio: string;
}

export default function Profile() {
  const { user, updateProfile } = useAuthStore();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving]   = useState(false);
  const [cvFile, setCvFile] = useState<{name: string, url: string, size: number} | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [profileSkills, setProfileSkills] = useState<string[]>([]);
  const [skillDraft, setSkillDraft] = useState('');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const mediaUrl = usePrivateMedia([photoUrl, cvFile?.url]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      try {
        const { data } = await candidateApi.uploadResume(file);
        setCvFile({ name: file.name, url: data.resume_url, size: file.size });
        toast.success('CV uploaded successfully!');
      } catch (err) {
        const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
        toast.error(detail || 'Could not upload your CV.');
      }
    }
  };

  const handleDeleteCV = async () => {
    try {
      await candidateApi.deleteResume();
      setCvFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      toast.success('CV removed. Upload a new CV before applying to jobs.');
    } catch {
      toast.error('Could not remove your CV.');
    }
  };
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { data } = await candidateApi.uploadPhoto(file);
      setPhotoUrl(data.profile_photo_url);
      toast.success('Profile photo updated.');
    } catch (err) {
      const detail = (err as { response?: { data?: { detail?: string } } }).response?.data?.detail;
      toast.error(detail || 'Could not upload profile photo.');
    }
  };
  const { register, handleSubmit, reset } = useForm<ProfileFormData>({ defaultValues: { name: user?.name || '', email: user?.email || '', phone: '', headline: '', bio: '' } });

  useEffect(() => {
    void Promise.all([candidateApi.getProfile(), candidateApi.getDashboard()]).then(([profile, dashboard]) => {
      const data = profile.data;
      reset({ name: data.name || '', email: data.email || '', phone: data.phone || '', headline: data.headline || '', bio: data.bio || '' });
      setProfileSkills(Array.isArray(data.skills_profile) ? data.skills_profile : []);
      if (data.resume_url) setCvFile({ name: data.resume_url.split('/').pop() || 'resume', url: data.resume_url, size: 0 });
      setPhotoUrl(data.profile_photo_url || null);
      setStats(dashboard.data);
    }).catch(() => toast.error('Could not load your profile data.'))
      .finally(() => setStatsLoading(false));
  }, [reset]);

  const onSubmit = async (data: ProfileFormData) => {
    setSaving(true);
    const payload: CandidateProfileUpdate = {
      name: data.name,
      phone: data.phone,
      headline: data.headline,
      bio: data.bio,
      skills_profile: profileSkills,
    };
    try {
      const { data: saved } = await candidateApi.updateProfile(payload);
      updateProfile({ name: saved.name, phone: saved.phone || undefined });
      setProfileSkills(Array.isArray(saved.skills_profile) ? saved.skills_profile : []);
      reset({ name: saved.name, email: saved.email, phone: saved.phone || '', headline: saved.headline || '', bio: saved.bio || '' });
      toast.success('Profile updated!');
      setEditing(false);
    } catch {
      toast.error('Failed to save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const initials = user?.name?.split(' ').map((n:string) => n[0]).join('').toUpperCase().slice(0,2) || 'U';
  const scoreDetail = stats?.best_score_detail ?? null;
  const statCards = [
    { label: 'Applications', value: stats ? String(stats.applications_count) : '—' },
    { label: 'Interviews', value: stats ? String(stats.completed_interviews) : '—' },
    { label: 'Shortlisted', value: stats ? String(stats.shortlisted_count) : '—' },
    { label: 'Best Score', value: stats?.best_score === null || stats?.best_score === undefined ? '—' : String(stats.best_score) },
  ];
  const addSkill = () => {
    const skill = skillDraft.trim();
    if (!skill) return;
    if (profileSkills.some(existing => existing.toLowerCase() === skill.toLowerCase())) {
      toast.error('That skill is already listed.');
      return;
    }
    if (profileSkills.length >= 30) { toast.error('You can add up to 30 skills.'); return; }
    setProfileSkills(current => [...current, skill]);
    setSkillDraft('');
  };

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ marginBottom:28, display:'flex', alignItems:'center', justifyContent:'space-between' }}>
        <div>
          <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'var(--text-primary)',marginBottom:4 }}>My Profile</h2>
          <p style={{ color:'var(--text-secondary)',fontSize:14 }}>Manage your personal information and preferences</p>
        </div>
        <button onClick={() => setEditing(!editing)} className={editing ? 'btn-danger' : 'btn-ghost'} style={{ height:40,fontSize:13 }}>
          <Edit2 size={14}/>{editing ? 'Cancel Editing' : 'Edit Profile'}
        </button>
      </motion.div>

      <div style={{ display:'grid', gridTemplateColumns:'280px 1fr', gap:20 }}>
        {/* Avatar column */}
        <div style={{ display:'flex',flexDirection:'column',gap:16 }}>
          <motion.div variants={fadeInUp} className="card" style={{ textAlign:'center',padding:'32px 24px' }}>
            <div style={{ width:90,height:90,borderRadius:'50%',background:'linear-gradient(135deg,var(--primary),var(--cyan))',display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto 16px',fontFamily:'"Sora",sans-serif',fontSize:32,fontWeight:700,color:'#fff',overflow:'hidden' }}>
              {photoUrl ? <img src={mediaUrl(photoUrl) || undefined} alt="Profile" style={{ width:'100%',height:'100%',objectFit:'cover' }}/> : initials}
            </div>
            <p style={{ fontFamily:'"Sora",sans-serif',fontSize:18,fontWeight:700,color:'var(--text-primary)',marginBottom:4 }}>{user?.name || 'Your Name'}</p>
            <p style={{ fontSize:13,color:'var(--text-muted)',marginBottom:8 }}>{user?.email}</p>
            <AIBadge label="AI Candidate"/>
            <input type="file" ref={photoInputRef} onChange={handlePhotoUpload} accept="image/jpeg,image/png,image/webp" style={{ display:'none' }}/>
            <button type="button" onClick={() => photoInputRef.current?.click()} className="btn-ghost" style={{ marginTop:16,width:'100%',justifyContent:'center',height:36,fontSize:12 }}><Upload size={13}/>Upload Photo</button>
          </motion.div>

          <motion.div variants={fadeInUp} className="card">
            <p style={{ fontSize:12,color:'var(--text-muted)',fontWeight:500,letterSpacing:'0.5px',marginBottom:16 }}>PERFORMANCE STATS</p>
            <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:12 }}>
              {statCards.map(s => (
                <div key={s.label} style={{ textAlign:'center',padding:'12px 8px',background:'var(--deep)',borderRadius:10,border:'1px solid rgba(var(--neutral-rgb),0.04)' }}>
                  <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:20,fontWeight:600,color:s.value === '—' ? 'var(--text-muted)' : 'var(--text-primary)',lineHeight:1,marginBottom:4 }}>{statsLoading ? '…' : s.value}</p>
                  <p style={{ fontSize:10,color:'var(--text-muted)',textTransform:'uppercase',letterSpacing:'0.5px' }}>{s.label}</p>
                </div>
              ))}
            </div>
          </motion.div>

          <motion.div variants={fadeInUp} className="card">
            <div style={{ display:'flex',alignItems:'center',gap:8,marginBottom:14 }}>
              <p style={{ fontSize:12,color:'var(--text-muted)',fontWeight:500,letterSpacing:'0.5px',flex:1 }}>BEST AI SCORE</p>
            </div>
            {statsLoading ? <p style={{ color:'var(--text-muted)',fontSize:13,textAlign:'center',padding:'26px 0' }}>Loading score…</p>
              : scoreDetail ? <>
                <div style={{ display:'flex',justifyContent:'center' }}><ScoreRing score={scoreDetail.final_score} size={100}/></div>
                <div style={{ marginTop:14,display:'flex',flexDirection:'column',gap:10 }}>
                  {scoreDetail.nlp_score === null ? <p style={{ color:'var(--text-muted)',fontSize:12 }}>Content score not measured.</p> : <ProgressBar value={scoreDetail.nlp_score} color="cyan" label="NLP" showValue/>}
                  {scoreDetail.emotion_score === null ? <p style={{ color:'var(--text-muted)',fontSize:12 }}>Emotion score not measured.</p> : <ProgressBar value={scoreDetail.emotion_score} color="violet" label="Emotion" showValue/>}
                  {scoreDetail.voice_score === null ? <p style={{ color:'var(--text-muted)',fontSize:12 }}>Voice score not measured.</p> : <ProgressBar value={scoreDetail.voice_score} color="blue" label="Voice" showValue/>}
                </div>
              </> : <p style={{ color:'var(--text-muted)',fontSize:13,lineHeight:1.7,textAlign:'center',padding:'18px 0' }}>No completed AI score yet.</p>}
          </motion.div>
        </div>

        {/* Form column */}
        <div style={{ display:'flex',flexDirection:'column',gap:16 }}>
          <motion.div variants={fadeInUp} className="card">
            <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:17,fontWeight:600,color:'var(--text-primary)',marginBottom:20 }}>Personal Information</h3>
            <form onSubmit={handleSubmit(onSubmit)}>
              <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,marginBottom:16 }}>
                <div>
                  <label style={{ fontSize:12,color:'var(--text-secondary)',fontWeight:500,display:'block',marginBottom:6 }}>FULL NAME</label>
                  <div style={{ position:'relative' }}>
                    <User size={14} style={{ position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'var(--text-muted)' }}/>
                    <input {...register('name')} className="input-dark" style={{ paddingLeft:36 }} disabled={!editing}/>
                  </div>
                </div>
                <div>
                  <label style={{ fontSize:12,color:'var(--text-secondary)',fontWeight:500,display:'block',marginBottom:6 }}>EMAIL</label>
                  <div style={{ position:'relative' }}>
                    <Mail size={14} style={{ position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'var(--text-muted)' }}/>
                    <input {...register('email')} type="email" className="input-dark" style={{ paddingLeft:36 }} disabled title="Email changes require account verification"/>
                  </div>
                </div>
                <div>
                  <label style={{ fontSize:12,color:'var(--text-secondary)',fontWeight:500,display:'block',marginBottom:6 }}>PHONE</label>
                  <div style={{ position:'relative' }}>
                    <Phone size={14} style={{ position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'var(--text-muted)' }}/>
                    <input {...register('phone')} className="input-dark" style={{ paddingLeft:36 }} disabled={!editing} placeholder="+92 300 0000000"/>
                  </div>
                </div>
                <div>
                  <label style={{ fontSize:12,color:'var(--text-secondary)',fontWeight:500,display:'block',marginBottom:6 }}>HEADLINE</label>
                  <div style={{ position:'relative' }}>
                    <Briefcase size={14} style={{ position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'var(--text-muted)' }}/>
                    <input {...register('headline')} className="input-dark" style={{ paddingLeft:36 }} disabled={!editing} placeholder="e.g. Senior React Developer"/>
                  </div>
                </div>
              </div>
              <div style={{ marginBottom:16 }}>
                <label style={{ fontSize:12,color:'var(--text-secondary)',fontWeight:500,display:'block',marginBottom:6 }}>BIO</label>
                <textarea {...register('bio')} className="textarea-dark" rows={4} disabled={!editing} placeholder="Tell recruiters about yourself..."/>
              </div>
              {editing && (
                <button type="submit" className="btn-primary" style={{ height:44 }} disabled={saving}>
                  <Save size={15}/>{saving ? 'Saving...' : 'Save Changes'}
                </button>
              )}
            </form>
          </motion.div>

          <motion.div variants={fadeInUp} className="card">
            <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:17,fontWeight:600,color:'var(--text-primary)',marginBottom:16 }}>Skills</h3>
            <div style={{ display:'flex',flexWrap:'wrap',gap:8 }}>
              {profileSkills.map(skill => (
                <span key={skill} style={{ display:'inline-flex',alignItems:'center',gap:6,padding:'6px 10px 6px 14px',background:'rgba(37,99,235,0.10)',border:'1px solid rgba(37,99,235,0.20)',borderRadius:20,fontSize:12,color:'var(--nav-active)',fontWeight:500 }}>
                  {skill}
                  {editing && <button type="button" onClick={() => setProfileSkills(current => current.filter(item => item !== skill))} aria-label={`Remove ${skill}`} style={{ border:0,background:'transparent',padding:0,color:'var(--text-secondary)',display:'inline-flex',cursor:'pointer' }}><X size={13}/></button>}
                </span>
              ))}
              {!profileSkills.length && <p style={{ fontSize:13,color:'var(--text-muted)' }}>No skills added yet.</p>}
            </div>
            {editing && <div style={{ display:'flex',gap:8,marginTop:14 }}>
              <input value={skillDraft} onChange={event => setSkillDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addSkill(); } }} className="input-dark" placeholder="e.g. React" style={{ height:36,fontSize:12,flex:1 }}/>
              <button type="button" onClick={addSkill} className="btn-ghost" style={{ height:36,fontSize:12 }}>Add skill</button>
            </div>}
            {editing && <p style={{ fontSize:11,color:'var(--text-muted)',marginTop:8 }}>Save profile changes to keep your skills.</p>}
          </motion.div>

          <motion.div variants={fadeInUp} className="card">
            <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:16 }}>
              <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:17,fontWeight:600,color:'var(--text-primary)' }}>Resume / CV</h3>
              <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept=".pdf,.doc,.docx" style={{ display: 'none' }} />
              <button onClick={() => fileInputRef.current?.click()} className="btn-ghost" style={{ height:36,fontSize:12 }}><Upload size={13}/>Upload New</button>
            </div>
            {cvFile ? (
              <div style={{ padding:'14px 16px',background:'rgba(0,212,255,0.04)',border:'1px dashed rgba(0,212,255,0.20)',borderRadius:10,display:'flex',alignItems:'center',gap:12 }}>
                <div style={{ width:40,height:40,background:'rgba(0,212,255,0.10)',borderRadius:8,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0 }}>
                  <Briefcase size={18} color="var(--cyan)"/>
                </div>
                <div style={{ flex: 1, overflow: 'hidden' }}>
                  <p style={{ fontSize:13,fontWeight:500,color:'var(--text-primary)',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis' }}>{cvFile.name}</p>
                  <p style={{ fontSize:11,color:'var(--text-muted)' }}>Uploaded just now · {(cvFile.size / 1024 / 1024).toFixed(2)} MB</p>
                </div>
                <div style={{ display:'flex',gap:8 }}>
                  <button type="button" disabled={!mediaUrl(cvFile.url)} onClick={() => window.open(mediaUrl(cvFile.url), '_blank', 'noopener,noreferrer')} className="btn-ghost" style={{ height:32,width:32,padding:0,justifyContent:'center' }} title="Download CV">
                    <Eye size={14}/>
                  </button>
                  <button type="button" onClick={handleDeleteCV} className="btn-danger" style={{ height:32,width:32,padding:0,justifyContent:'center' }} title="Delete CV">
                    <Trash2 size={14}/>
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ padding:'20px',background:'rgba(var(--neutral-rgb),0.02)',border:'1px dashed rgba(var(--neutral-rgb),0.1)',borderRadius:10,textAlign:'center' }}>
                <p style={{ fontSize:13,color:'var(--text-secondary)' }}>No CV uploaded yet.</p>
              </div>
            )}
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
}
