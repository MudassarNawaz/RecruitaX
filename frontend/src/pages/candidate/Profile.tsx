// src/pages/candidate/Profile.tsx
import { useState } from 'react';
import { motion } from 'framer-motion';
import { User, Mail, Phone, Briefcase, Upload, Save, Edit2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { AIBadge } from '../../components/shared/AIBadge';
import { ScoreRing } from '../../components/ui/ScoreRing';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { useAuthStore } from '../../store/authStore';
import { candidateApi } from '../../api/candidate.api';
import type { CandidateProfileUpdate } from '../../api/candidate.api';
import toast from 'react-hot-toast';

const SKILLS = ['React','TypeScript','Node.js','Python','MongoDB','AWS','Docker','GraphQL'];
const STATS = [
  { label:'Applications', value:8  },
  { label:'Interviews',   value:3  },
  { label:'Shortlisted',  value:2  },
  { label:'Best Score',   value:84 },
];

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
  const { register, handleSubmit } = useForm<ProfileFormData>({ defaultValues: { name: user?.name || '', email: user?.email || '', phone: '', headline: '', bio: '' } });

  const onSubmit = async (data: ProfileFormData) => {
    setSaving(true);
    const payload: CandidateProfileUpdate = {
      bio: data.bio,
    };
    try {
      await candidateApi.updateProfile(payload);
      updateProfile({ name: data.name });
      toast.success('Profile updated!');
      setEditing(false);
    } catch {
      toast.error('Failed to save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const initials = user?.name?.split(' ').map((n:string) => n[0]).join('').toUpperCase().slice(0,2) || 'U';

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ marginBottom:28, display:'flex', alignItems:'center', justifyContent:'space-between' }}>
        <div>
          <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'#E8F0FF',marginBottom:4 }}>My Profile</h2>
          <p style={{ color:'#8BA3C7',fontSize:14 }}>Manage your personal information and preferences</p>
        </div>
        <button onClick={() => setEditing(!editing)} className={editing ? 'btn-danger' : 'btn-ghost'} style={{ height:40,fontSize:13 }}>
          <Edit2 size={14}/>{editing ? 'Cancel Editing' : 'Edit Profile'}
        </button>
      </motion.div>

      <div style={{ display:'grid', gridTemplateColumns:'280px 1fr', gap:20 }}>
        {/* Avatar column */}
        <div style={{ display:'flex',flexDirection:'column',gap:16 }}>
          <motion.div variants={fadeInUp} className="card" style={{ textAlign:'center',padding:'32px 24px' }}>
            <div style={{ width:90,height:90,borderRadius:'50%',background:'linear-gradient(135deg,#1B4FD8,#00D4FF)',display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto 16px',fontFamily:'"Sora",sans-serif',fontSize:32,fontWeight:700,color:'#fff' }}>
              {initials}
            </div>
            <p style={{ fontFamily:'"Sora",sans-serif',fontSize:18,fontWeight:700,color:'#E8F0FF',marginBottom:4 }}>{user?.name || 'Your Name'}</p>
            <p style={{ fontSize:13,color:'#3D5A80',marginBottom:8 }}>{user?.email}</p>
            <AIBadge label="AI Candidate"/>
            <button className="btn-ghost" style={{ marginTop:16,width:'100%',justifyContent:'center',height:36,fontSize:12 }}><Upload size={13}/>Upload Photo</button>
          </motion.div>

          <motion.div variants={fadeInUp} className="card">
            <p style={{ fontSize:12,color:'#3D5A80',fontWeight:500,letterSpacing:'0.5px',marginBottom:16 }}>PERFORMANCE STATS</p>
            <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:12 }}>
              {STATS.map(s => (
                <div key={s.label} style={{ textAlign:'center',padding:'12px 8px',background:'#070F1E',borderRadius:10,border:'1px solid rgba(255,255,255,0.04)' }}>
                  <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:20,fontWeight:600,color:'#E8F0FF',lineHeight:1,marginBottom:4 }}>{s.value}</p>
                  <p style={{ fontSize:10,color:'#3D5A80',textTransform:'uppercase',letterSpacing:'0.5px' }}>{s.label}</p>
                </div>
              ))}
            </div>
          </motion.div>

          <motion.div variants={fadeInUp} className="card">
            <div style={{ display:'flex',alignItems:'center',gap:8,marginBottom:14 }}>
              <p style={{ fontSize:12,color:'#3D5A80',fontWeight:500,letterSpacing:'0.5px',flex:1 }}>BEST AI SCORE</p>
            </div>
            <div style={{ display:'flex',justifyContent:'center' }}>
              <ScoreRing score={84} size={100}/>
            </div>
            <div style={{ marginTop:14,display:'flex',flexDirection:'column',gap:10 }}>
              <ProgressBar value={88} color="cyan"  label="NLP"     showValue/>
              <ProgressBar value={76} color="violet" label="Emotion" showValue/>
              <ProgressBar value={80} color="blue"   label="Voice"   showValue/>
            </div>
          </motion.div>
        </div>

        {/* Form column */}
        <div style={{ display:'flex',flexDirection:'column',gap:16 }}>
          <motion.div variants={fadeInUp} className="card">
            <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:17,fontWeight:600,color:'#E8F0FF',marginBottom:20 }}>Personal Information</h3>
            <form onSubmit={handleSubmit(onSubmit)}>
              <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,marginBottom:16 }}>
                <div>
                  <label style={{ fontSize:12,color:'#8BA3C7',fontWeight:500,display:'block',marginBottom:6 }}>FULL NAME</label>
                  <div style={{ position:'relative' }}>
                    <User size={14} style={{ position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'#3D5A80' }}/>
                    <input {...register('name')} className="input-dark" style={{ paddingLeft:36 }} disabled={!editing}/>
                  </div>
                </div>
                <div>
                  <label style={{ fontSize:12,color:'#8BA3C7',fontWeight:500,display:'block',marginBottom:6 }}>EMAIL</label>
                  <div style={{ position:'relative' }}>
                    <Mail size={14} style={{ position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'#3D5A80' }}/>
                    <input {...register('email')} type="email" className="input-dark" style={{ paddingLeft:36 }} disabled={!editing}/>
                  </div>
                </div>
                <div>
                  <label style={{ fontSize:12,color:'#8BA3C7',fontWeight:500,display:'block',marginBottom:6 }}>PHONE</label>
                  <div style={{ position:'relative' }}>
                    <Phone size={14} style={{ position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'#3D5A80' }}/>
                    <input {...register('phone')} className="input-dark" style={{ paddingLeft:36 }} disabled={!editing} placeholder="+92 300 0000000"/>
                  </div>
                </div>
                <div>
                  <label style={{ fontSize:12,color:'#8BA3C7',fontWeight:500,display:'block',marginBottom:6 }}>HEADLINE</label>
                  <div style={{ position:'relative' }}>
                    <Briefcase size={14} style={{ position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'#3D5A80' }}/>
                    <input {...register('headline')} className="input-dark" style={{ paddingLeft:36 }} disabled={!editing} placeholder="e.g. Senior React Developer"/>
                  </div>
                </div>
              </div>
              <div style={{ marginBottom:16 }}>
                <label style={{ fontSize:12,color:'#8BA3C7',fontWeight:500,display:'block',marginBottom:6 }}>BIO</label>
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
            <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:17,fontWeight:600,color:'#E8F0FF',marginBottom:16 }}>Skills</h3>
            <div style={{ display:'flex',flexWrap:'wrap',gap:8 }}>
              {SKILLS.map(s => (
                <span key={s} style={{ padding:'6px 14px',background:'rgba(37,99,235,0.10)',border:'1px solid rgba(37,99,235,0.20)',borderRadius:20,fontSize:12,color:'#60A5FA',fontWeight:500 }}>{s}</span>
              ))}
              {editing && <button className="btn-ghost" style={{ height:34,fontSize:12,padding:'0 12px' }}>+ Add Skill</button>}
            </div>
          </motion.div>

          <motion.div variants={fadeInUp} className="card">
            <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:16 }}>
              <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:17,fontWeight:600,color:'#E8F0FF' }}>Resume / CV</h3>
              <button className="btn-ghost" style={{ height:36,fontSize:12 }}><Upload size={13}/>Upload New</button>
            </div>
            <div style={{ padding:'14px 16px',background:'rgba(0,212,255,0.04)',border:'1px dashed rgba(0,212,255,0.20)',borderRadius:10,display:'flex',alignItems:'center',gap:12 }}>
              <div style={{ width:40,height:40,background:'rgba(0,212,255,0.10)',borderRadius:8,display:'flex',alignItems:'center',justifyContent:'center' }}>
                <Briefcase size={18} color="#00D4FF"/>
              </div>
              <div>
                <p style={{ fontSize:13,fontWeight:500,color:'#E8F0FF' }}>CV_Resume_2025.pdf</p>
                <p style={{ fontSize:11,color:'#3D5A80' }}>Uploaded 2 days ago · 1.2 MB</p>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
}
