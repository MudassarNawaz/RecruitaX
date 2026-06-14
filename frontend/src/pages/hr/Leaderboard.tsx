// src/pages/hr/Leaderboard.tsx
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Trophy, Star, Download, Eye } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ScoreRing } from '../../components/ui/ScoreRing';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { Badge } from '../../components/ui/Badge';
import { AIBadge } from '../../components/shared/AIBadge';
import { scoresApi } from '../../api/scores.api';
import { getScoreColor, getScoreLabel } from '../../utils/scoreHelpers';
import { formatDate } from '../../utils/formatters';
import toast from 'react-hot-toast';

const MOCK_CANDIDATES = [
  { id:'c1', name:'Asad Asghar',    score:92, nlp:95, emotion:88, voice:90, status:'shortlisted', completedAt: new Date(Date.now()-86400000).toISOString(),    email:'ali@email.com'  },
  { id:'c2', name:'Mudassar Nawaz',     score:88, nlp:90, emotion:82, voice:88, status:'pending',     completedAt: new Date(Date.now()-2*86400000).toISOString(),  email:'sara@email.com' },
  { id:'c3', name:'Muhammad Awais',   score:81, nlp:80, emotion:79, voice:86, status:'pending',     completedAt: new Date(Date.now()-3*86400000).toISOString(),  email:'omar@email.com' },
  { id:'c4', name:'Zara Malik',    score:79, nlp:75, emotion:80, voice:83, status:'rejected',    completedAt: new Date(Date.now()-4*86400000).toISOString(),  email:'zara@email.com' },
  { id:'c5', name:'Hamza Sheikh',  score:74, nlp:72, emotion:70, voice:82, status:'pending',     completedAt: new Date(Date.now()-5*86400000).toISOString(),  email:'hamza@email.com'},
  { id:'c6', name:'Nadia Ahmed',   score:68, nlp:65, emotion:73, voice:65, status:'pending',     completedAt: new Date(Date.now()-6*86400000).toISOString(),  email:'nadia@email.com'},
];

const rankColors = ['#F59E0B','#8BA3C7','#CD7F32'];
const rankIcons = ['🥇','🥈','🥉'];

export default function Leaderboard() {
  const { id } = useParams<{id:string}>();
  const navigate = useNavigate();
  const [candidates, setCandidates] = useState<typeof MOCK_CANDIDATES>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    jobsApi_mock_load();
  }, [id]);

  const jobsApi_mock_load = () => {
    setTimeout(() => { setCandidates(MOCK_CANDIDATES); setLoading(false); }, 600);
  };

  const handleShortlist = async (candidateId: string) => {
    try {
      await scoresApi.shortlist(candidateId);
      setCandidates(cs => cs.map(c => c.id===candidateId ? {...c,status:'shortlisted'} : c));
      toast.success('Candidate shortlisted!');
    } catch {
      // Mock shortlist
      setCandidates(cs => cs.map(c => c.id===candidateId ? {...c,status:'shortlisted'} : c));
      toast.success('Candidate shortlisted!');
    }
  };

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ marginBottom:24 }}>
        <button onClick={()=>navigate('/hr/jobs')} style={{ display:'inline-flex',alignItems:'center',gap:8,background:'none',border:'none',color:'#8BA3C7',fontSize:14,cursor:'pointer',padding:0 }}>
          <ArrowLeft size={16}/>Back to Jobs
        </button>
      </motion.div>

      <motion.div variants={fadeInUp} style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:28 }}>
        <div style={{ display:'flex',alignItems:'center',gap:14 }}>
          <div style={{ width:44,height:44,borderRadius:10,background:'rgba(245,158,11,0.10)',border:'1px solid rgba(245,158,11,0.25)',display:'flex',alignItems:'center',justifyContent:'center' }}>
            <Trophy size={22} color="#F59E0B"/>
          </div>
          <div>
            <div style={{ display:'flex',alignItems:'center',gap:8,marginBottom:4 }}>
              <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:24,fontWeight:700,color:'#E8F0FF' }}>Candidate Leaderboard</h2>
              <AIBadge label="AI Ranked"/>
            </div>
            <p style={{ color:'#8BA3C7',fontSize:13 }}>{candidates.length} candidates ranked by composite AI score</p>
          </div>
        </div>
        <button className="btn-ghost" style={{ height:40,fontSize:13 }}><Download size={15}/>Export CSV</button>
      </motion.div>

      {/* Top 3 Podium */}
      {!loading && candidates.length >= 3 && (
        <motion.div variants={fadeInUp} style={{ display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:16,marginBottom:28 }}>
          {[candidates[1],candidates[0],candidates[2]].map((c,pos) => {
            const rank = pos===1?1:pos===0?2:3;
            return (
              <motion.div key={c.id} whileHover={{ y:-4 }} className="card" style={{
                textAlign:'center',padding:'24px 16px',
                borderTop:`3px solid ${rankColors[rank-1]}`,
                boxShadow: rank===1?`0 0 30px ${rankColors[0]}20`:'none',
              }}>
                <div style={{ fontSize:28,marginBottom:8 }}>{rankIcons[rank-1]}</div>
                <div style={{ width:52,height:52,borderRadius:'50%',background:'linear-gradient(135deg,#1B4FD8,#00D4FF)',display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto 10px',fontFamily:'"Sora",sans-serif',fontSize:18,fontWeight:700,color:'#fff' }}>
                  {c.name.split(' ').map(n=>n[0]).join('')}
                </div>
                <p style={{ fontFamily:'"Sora",sans-serif',fontSize:15,fontWeight:600,color:'#E8F0FF',marginBottom:6 }}>{c.name}</p>
                <p style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:28,fontWeight:600,color:getScoreColor(c.score),lineHeight:1,marginBottom:8 }}>{c.score}</p>
                <p style={{ fontSize:11,color:'#3D5A80' }}>{getScoreLabel(c.score)}</p>
              </motion.div>
            );
          })}
        </motion.div>
      )}

      {/* Full Table */}
      <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden' }}>
        <div style={{ padding:'18px 24px',borderBottom:'1px solid rgba(255,255,255,0.04)' }}>
          <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:16,fontWeight:600,color:'#E8F0FF' }}>All Candidates</h3>
        </div>
        {loading ? <div style={{ padding:24 }}><LoadingSkeleton variant="text" count={6}/></div> : (
          <table style={{ width:'100%',borderCollapse:'collapse' }}>
            <thead><tr style={{ borderBottom:'1px solid rgba(255,255,255,0.04)' }}>
              {['RANK','CANDIDATE','SCORE','NLP','EMOTION','VOICE','STATUS','ACTION'].map(h=><th key={h} className="table-header-cell">{h}</th>)}
            </tr></thead>
            <tbody>
              {candidates.map((c,i) => (
                <tr key={c.id} className={`table-row${c.status==='shortlisted'?' shortlisted':''}`}>
                  <td className="table-cell" style={{ fontFamily:'"JetBrains Mono",monospace',fontWeight:600,color:i<3?rankColors[i]:'#3D5A80',fontSize:16 }}>#{i+1}</td>
                  <td className="table-cell">
                    <div style={{ display:'flex',alignItems:'center',gap:10 }}>
                      <div style={{ width:36,height:36,borderRadius:'50%',background:'linear-gradient(135deg,#1B4FD8,#00D4FF)',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'"Sora",sans-serif',fontSize:13,fontWeight:700,color:'#fff',flexShrink:0 }}>
                        {c.name.split(' ').map(n=>n[0]).join('')}
                      </div>
                      <div>
                        <p style={{ fontWeight:500,color:'#E8F0FF',fontSize:14 }}>{c.name}</p>
                        <p style={{ fontSize:11,color:'#3D5A80' }}>{formatDate(c.completedAt)}</p>
                      </div>
                    </div>
                  </td>
                  <td className="table-cell">
                    <ScoreRing score={c.score} size={48} strokeWidth={5}/>
                  </td>
                  <td className="table-cell" style={{ width:100 }}><ProgressBar value={c.nlp} color="cyan" animated={false}/></td>
                  <td className="table-cell" style={{ width:100 }}><ProgressBar value={c.emotion} color="violet" animated={false}/></td>
                  <td className="table-cell" style={{ width:100 }}><ProgressBar value={c.voice} color="blue" animated={false}/></td>
                  <td className="table-cell">
                    <Badge variant={c.status==='shortlisted'?'success':c.status==='rejected'?'danger':'muted'}>
                      {c.status.charAt(0).toUpperCase()+c.status.slice(1)}
                    </Badge>
                  </td>
                  <td className="table-cell">
                    <div style={{ display:'flex',gap:6 }}>
                      <button onClick={()=>navigate(`/hr/candidates/${c.id}`)} className="btn-icon" title="Review"><Eye size={14}/></button>
                      {c.status!=='shortlisted' && (
                        <button onClick={()=>handleShortlist(c.id)} className="btn-success" style={{ height:30,fontSize:11,padding:'0 10px' }}><Star size={11}/>Shortlist</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </motion.div>
    </motion.div>
  );
}
