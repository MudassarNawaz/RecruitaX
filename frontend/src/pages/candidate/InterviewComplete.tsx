// src/pages/candidate/InterviewComplete.tsx
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle, ArrowRight, Star } from 'lucide-react';
import { staggerContainer, fadeInUp, scaleIn } from '../../constants/animations';

export default function InterviewComplete() {
  const { id } = useParams<{id:string}>();
  const navigate = useNavigate();

  return (
    <div style={{ minHeight:'100vh', background:'#030B18', display:'flex', alignItems:'center', justifyContent:'center', padding:24, position:'relative', overflow:'hidden' }}>
      {/* Background glow */}
      <div style={{ position:'absolute', width:500, height:500, background:'radial-gradient(circle, rgba(16,185,129,0.08) 0%, transparent 70%)', top:'50%', left:'50%', transform:'translate(-50%,-50%)', pointerEvents:'none' }}/>

      <motion.div variants={staggerContainer} initial="hidden" animate="show" style={{ textAlign:'center', maxWidth:520, width:'100%', position:'relative', zIndex:1 }}>
        {/* Logo */}
        <motion.div variants={fadeInUp} style={{ display:'flex',alignItems:'center',justifyContent:'center',gap:10,marginBottom:48 }}>
          <img src="/logo.png" alt="RecruitaX" style={{ width:36,height:36,borderRadius:8,objectFit:'cover' }}/>
          <span style={{ fontFamily:'"Sora",sans-serif',fontSize:20,fontWeight:700,color:'#E8F0FF' }}>Recruita<span style={{ color:'#00D4FF' }}>X</span></span>
        </motion.div>

        {/* Success Icon */}
        <motion.div variants={scaleIn} style={{ marginBottom:32 }}>
          <div style={{ width:100,height:100,borderRadius:'50%',background:'rgba(16,185,129,0.10)',border:'2px solid rgba(16,185,129,0.30)',display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto',boxShadow:'0 0 40px rgba(16,185,129,0.15)' }}>
            <CheckCircle size={52} color="#10B981"/>
          </div>
        </motion.div>

        {/* Text */}
        <motion.div variants={fadeInUp} style={{ marginBottom:32 }}>
          <h1 style={{ fontFamily:'"Sora",sans-serif',fontSize:32,fontWeight:700,color:'#E8F0FF',marginBottom:12 }}>Interview Complete! 🎉</h1>
          <p style={{ fontSize:15,color:'#8BA3C7',lineHeight:1.7,marginBottom:8 }}>
            Your responses have been submitted and are now being analyzed by our AI system.
          </p>
          <p style={{ fontSize:13,color:'#3D5A80' }}>
            You'll receive your results within a few minutes. We'll notify you by email.
          </p>
        </motion.div>

        {/* Processing Steps */}
        <motion.div variants={fadeInUp} className="card" style={{ textAlign:'left',marginBottom:28 }}>
          <p style={{ fontSize:12,color:'#3D5A80',fontWeight:500,letterSpacing:'0.5px',marginBottom:14 }}>AI ANALYSIS IN PROGRESS</p>
          {[
            { step:'NLP Analysis',    desc:'Processing your language patterns and content quality', done:true  },
            { step:'Emotion AI',      desc:'Analyzing facial expressions and emotional signals',    done:true  },
            { step:'Voice Analysis',  desc:'Evaluating speaking pace, clarity and confidence',      done:false },
            { step:'Final Scoring',   desc:'Computing weighted composite AI score',                 done:false },
          ].map(s => (
            <div key={s.step} style={{ display:'flex',alignItems:'center',gap:12,marginBottom:12 }}>
              <div style={{ width:20,height:20,borderRadius:'50%',background:s.done?'rgba(16,185,129,0.15)':'rgba(255,255,255,0.04)',border:`1px solid ${s.done?'rgba(16,185,129,0.40)':'rgba(255,255,255,0.06)'}`,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0 }}>
                {s.done ? <CheckCircle size={12} color="#10B981"/> : <div style={{ width:6,height:6,borderRadius:'50%',background:'#3D5A80' }}/>}
              </div>
              <div>
                <p style={{ fontSize:13,fontWeight:500,color:s.done?'#E8F0FF':'#3D5A80' }}>{s.step}</p>
                <p style={{ fontSize:11,color:'#3D5A80' }}>{s.desc}</p>
              </div>
            </div>
          ))}
        </motion.div>

        {/* Actions */}
        <motion.div variants={fadeInUp} style={{ display:'flex',flexDirection:'column',gap:10 }}>
          <button onClick={() => navigate(`/candidate/interview/${id}/feedback`)} className="btn-primary btn-primary-lg" style={{ width:'100%',justifyContent:'center' }}>
            <Star size={18}/> View My Results
          </button>
          <button onClick={() => navigate('/candidate/dashboard')} className="btn-ghost" style={{ width:'100%',justifyContent:'center',height:48 }}>
            Go to Dashboard <ArrowRight size={16}/>
          </button>
        </motion.div>
      </motion.div>
    </div>
  );
}
