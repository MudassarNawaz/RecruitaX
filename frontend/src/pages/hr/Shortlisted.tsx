// src/pages/hr/Shortlisted.tsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Star, Eye, Download, Mail } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { ScoreRing } from '../../components/ui/ScoreRing';
import { Badge } from '../../components/ui/Badge';
import { AIBadge } from '../../components/shared/AIBadge';
import { hrApi } from '../../api/hr.api';
import { formatDate } from '../../utils/formatters';

const MOCK = [
  { id:'c1', name:'Asad Asghar', jobTitle:'Senior React Developer', score:92, nlp:95, emotion:88, voice:90, shortlistedAt: new Date(Date.now()-86400000).toISOString(), email:'ali@email.com' },
  { id:'c2', name:'Mudassar Nawaz',  jobTitle:'Full Stack Engineer',    score:88, nlp:90, emotion:82, voice:88, shortlistedAt: new Date(Date.now()-2*86400000).toISOString(), email:'sara@email.com' },
  { id:'c3', name:'Muhammad Awais',jobTitle:'DevOps Engineer',        score:81, nlp:80, emotion:79, voice:86, shortlistedAt: new Date(Date.now()-3*86400000).toISOString(), email:'omar@email.com' },
];

export default function Shortlisted() {
  const navigate = useNavigate();
  const [candidates, setCandidates] = useState<typeof MOCK>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    hrApi.getShortlisted().then((r:any)=>setCandidates(r.data?.items || r.data)).catch(()=>setCandidates(MOCK)).finally(()=>setLoading(false));
  }, []);

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:28 }}>
        <div>
          <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'#E8F0FF',marginBottom:4 }}>Shortlisted Candidates</h2>
          <p style={{ color:'#8BA3C7',fontSize:14 }}>{candidates.length} candidates shortlisted for interviews</p>
        </div>
        <button className="btn-ghost" style={{ height:40,fontSize:13 }}><Download size={15}/>Export List</button>
      </motion.div>

      {loading ? <div style={{ display:'flex',flexDirection:'column',gap:12 }}>{[1,2,3].map(i=><LoadingSkeleton key={i} variant="card" height={100}/>)}</div>
        : candidates.length===0 ? <EmptyState icon={Star} title="No shortlisted candidates" description="Shortlist candidates from the leaderboard to see them here."/>
        : (
          <motion.div variants={staggerContainer} style={{ display:'flex',flexDirection:'column',gap:12 }}>
            {candidates.map(c => (
              <motion.div key={c.id} variants={fadeInUp} className="card" style={{ display:'flex',alignItems:'center',gap:20,borderLeft:'3px solid #10B981' }}>
                <ScoreRing score={c.score} size={70} strokeWidth={6}/>
                <div style={{ flex:1 }}>
                  <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:4 }}>
                    <p style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'#E8F0FF' }}>{c.name}</p>
                    <Badge variant="success">Shortlisted</Badge>
                    <AIBadge label="AI Scored"/>
                  </div>
                  <p style={{ fontSize:13,color:'#8BA3C7',marginBottom:8 }}>{c.jobTitle} · {c.email}</p>
                  <div style={{ display:'flex',gap:20 }}>
                    {[['NLP','#00D4FF',c.nlp],['Emotion','#818CF8',c.emotion],['Voice','#2563EB',c.voice]].map(([l,col,v])=>(
                      <div key={l as string} style={{ display:'flex',alignItems:'center',gap:6 }}>
                        <span style={{ fontSize:11,color:'#3D5A80' }}>{l as string}:</span>
                        <span style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:13,fontWeight:600,color:col as string }}>{v as number}</span>
                      </div>
                    ))}
                    <span style={{ fontSize:11,color:'#3D5A80' }}>Shortlisted {formatDate(c.shortlistedAt)}</span>
                  </div>
                </div>
                <div style={{ display:'flex',gap:8,flexShrink:0 }}>
                  <button className="btn-icon" title="Send Email"><Mail size={15}/></button>
                  <button onClick={()=>navigate(`/hr/candidates/${c.id}`)} className="btn-ghost" style={{ height:36,fontSize:12,padding:'0 12px' }}><Eye size={13}/>Review</button>
                </div>
              </motion.div>
            ))}
          </motion.div>
        )
      }
    </motion.div>
  );
}
