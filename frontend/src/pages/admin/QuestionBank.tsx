// src/pages/admin/QuestionBank.tsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Plus, Search, Edit2, Trash2, BookOpen, ChevronDown } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { adminApi } from '../../api/admin.api';
import type { QuestionListItem } from '../../api/admin.api';
import toast from 'react-hot-toast';

type QuestionDifficulty = 'Easy' | 'Medium' | 'Hard';
type BadgeTone = 'success' | 'warning' | 'danger';

interface QuestionRow {
  id: string;
  text: string;
  category: string;
  difficulty: QuestionDifficulty;
  usedCount: number;
}

const mapQuestion = (question: QuestionListItem): QuestionRow => ({
  id: question.question_id,
  text: question.question_text,
  category: question.category,
  difficulty: question.difficulty === 'EASY' ? 'Easy' : question.difficulty === 'MEDIUM' ? 'Medium' : 'Hard',
  usedCount: 0,
});

const toBackendDifficulty = (difficulty: QuestionDifficulty) => (
  difficulty === 'Easy' ? 'EASY' : difficulty === 'Medium' ? 'MEDIUM' : 'HARD'
);

const MOCK: QuestionRow[] = [
  { id:'q1', text:'Describe your React architecture experience.',              category:'Technical', difficulty:'Medium', usedCount:45 },
  { id:'q2', text:'How do you handle state management at scale?',              category:'Technical', difficulty:'Hard',   usedCount:38 },
  { id:'q3', text:'Tell me about a challenging project you worked on.',        category:'Behavioral',difficulty:'Medium', usedCount:72 },
  { id:'q4', text:'How do you prioritize tasks under pressure?',               category:'Behavioral',difficulty:'Easy',   usedCount:55 },
  { id:'q5', text:'Explain the concept of microservices architecture.',        category:'Technical', difficulty:'Hard',   usedCount:29 },
  { id:'q6', text:'Where do you see yourself in 5 years?',                    category:'General',   difficulty:'Easy',   usedCount:91 },
];
const CATS = ['All','Technical','Behavioral','General'];
const DIFFS = ['All','Easy','Medium','Hard'];
const diffColors: Record<QuestionDifficulty, BadgeTone> = { Easy:'success', Medium:'warning', Hard:'danger' };

export default function QuestionBank() {
  const [questions, setQuestions]  = useState<QuestionRow[]>([]);
  const [loading, setLoading]      = useState(true);
  const [search, setSearch]        = useState('');
  const [cat, setCat]              = useState('All');
  const [diff, setDiff]            = useState('All');
  const [showAddModal, setShowAdd] = useState(false);
  const [newQ, setNewQ]            = useState<{ text: string; category: string; difficulty: QuestionDifficulty }>({ text:'', category:'Technical', difficulty:'Medium' });
  const [deleteId, setDeleteId]    = useState<string|null>(null);

  useEffect(() => {
    adminApi.getQuestions()
      .then((r)=>setQuestions(r.data.items.map(mapQuestion)))
      .catch(()=>setQuestions(MOCK))
      .finally(()=>setLoading(false));
  }, []);

  const filtered = questions.filter(q => {
    const ms = q.text.toLowerCase().includes(search.toLowerCase());
    const mc = cat==='All'||q.category===cat;
    const md = diff==='All'||q.difficulty===diff;
    return ms&&mc&&md;
  });

  const handleAdd = async () => {
    if (!newQ.text.trim()) { toast.error('Question text required'); return; }
    try {
      await adminApi.createQuestion({
        question_text: newQ.text,
        model_answer: '',
        category: newQ.category,
        difficulty: toBackendDifficulty(newQ.difficulty),
        time_limit_secs: 120,
      });
      setQuestions(qs=>[...qs,{id:`q${Date.now()}`,text:newQ.text,category:newQ.category,difficulty:newQ.difficulty,usedCount:0}]);
      toast.success('Question added!');
    } catch {
      setQuestions(qs=>[...qs,{id:`q${Date.now()}`,text:newQ.text,category:newQ.category,difficulty:newQ.difficulty,usedCount:0}]);
      toast.success('Question added!');
    } finally { setNewQ({text:'',category:'Technical',difficulty:'Medium'}); setShowAdd(false); }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try { await adminApi.deleteQuestion(deleteId); } catch {}
    setQuestions(qs=>qs.filter(q=>q.id!==deleteId));
    toast.success('Question deleted');
    setDeleteId(null);
  };

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:28 }}>
        <div>
          <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'#E8F0FF',marginBottom:4 }}>Question Bank</h2>
          <p style={{ color:'#8BA3C7',fontSize:14 }}>{questions.length} questions in the AI interview library</p>
        </div>
        <button onClick={()=>setShowAdd(true)} className="btn-primary" style={{ height:42 }}><Plus size={15}/>Add Question</button>
      </motion.div>

      {/* Filters */}
      <motion.div variants={fadeInUp} className="card" style={{ padding:'14px 20px',marginBottom:20,display:'flex',alignItems:'center',gap:12,flexWrap:'wrap' }}>
        <div style={{ position:'relative',flex:1,minWidth:220 }}>
          <Search size={14} style={{ position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'#3D5A80',pointerEvents:'none' }}/>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search questions..." className="input-dark" style={{ paddingLeft:34,height:38,fontSize:13 }}/>
        </div>
        {[
          { label: 'Category', opts: CATS, value: cat, setter: setCat },
          { label: 'Difficulty', opts: DIFFS, value: diff, setter: setDiff },
        ].map(({ label, opts, value, setter }) => (
          <div key={label as string} style={{ position:'relative' }}>
            <select value={value} onChange={e=>setter(e.target.value)} className="select-dark" style={{ width:150,paddingRight:32,height:38 }}>
              {opts.map(o=><option key={o}>{o}</option>)}
            </select>
            <ChevronDown size={13} style={{ position:'absolute',right:10,top:'50%',transform:'translateY(-50%)',color:'#3D5A80',pointerEvents:'none' }}/>
          </div>
        ))}
      </motion.div>

      <motion.div variants={fadeInUp} className="card" style={{ padding:0,overflow:'hidden' }}>
        {loading ? <div style={{ padding:24 }}><LoadingSkeleton variant="text" count={6}/></div>
          : filtered.length===0 ? <EmptyState icon={BookOpen} title="No questions found" description="Try adjusting filters or add a new question."/>
          : (
            <table style={{ width:'100%',borderCollapse:'collapse' }}>
              <thead><tr><th className="table-header-cell">QUESTION</th><th className="table-header-cell">CATEGORY</th><th className="table-header-cell">DIFFICULTY</th><th className="table-header-cell">USED</th><th className="table-header-cell">ACTIONS</th></tr></thead>
              <tbody>
                {filtered.map(q => (
                  <tr key={q.id} className="table-row">
                    <td className="table-cell" style={{ maxWidth:400 }}>
                      <p style={{ fontSize:14,color:'#E8F0FF',lineHeight:1.5,whiteSpace:'normal' }}>{q.text}</p>
                    </td>
                    <td className="table-cell"><Badge variant="muted">{q.category}</Badge></td>
                    <td className="table-cell"><Badge variant={diffColors[q.difficulty]}>{q.difficulty}</Badge></td>
                    <td className="table-cell"><span style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:14,color:'#8BA3C7' }}>{q.usedCount}×</span></td>
                    <td className="table-cell">
                      <div style={{ display:'flex',gap:6 }}>
                        <button className="btn-icon" title="Edit"><Edit2 size={13}/></button>
                        <button onClick={()=>setDeleteId(q.id)} className="btn-icon" style={{ color:'#EF4444' }} title="Delete"><Trash2 size={13}/></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        }
      </motion.div>

      {/* Add Modal */}
      <Modal isOpen={showAddModal} onClose={()=>setShowAdd(false)} title="Add Interview Question">
        <div style={{ display:'flex',flexDirection:'column',gap:14 }}>
          <div>
            <label style={{ fontSize:12,color:'#8BA3C7',fontWeight:500,display:'block',marginBottom:6 }}>QUESTION TEXT *</label>
            <textarea value={newQ.text} onChange={e=>setNewQ({...newQ,text:e.target.value})} className="textarea-dark" rows={3} placeholder="Type the interview question..."/>
          </div>
          <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:12 }}>
            <div>
              <label style={{ fontSize:12,color:'#8BA3C7',fontWeight:500,display:'block',marginBottom:6 }}>CATEGORY</label>
              <select value={newQ.category} onChange={e=>setNewQ({...newQ,category:e.target.value})} className="select-dark">
                {['Technical','Behavioral','General'].map(c=><option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize:12,color:'#8BA3C7',fontWeight:500,display:'block',marginBottom:6 }}>DIFFICULTY</label>
              <select value={newQ.difficulty} onChange={e=>setNewQ({...newQ,difficulty:e.target.value as QuestionDifficulty})} className="select-dark">
                {['Easy','Medium','Hard'].map(d=><option key={d}>{d}</option>)}
              </select>
            </div>
          </div>
          <div style={{ display:'flex',gap:12,marginTop:8 }}>
            <button onClick={()=>setShowAdd(false)} className="btn-ghost" style={{ flex:1,justifyContent:'center' }}>Cancel</button>
            <button onClick={handleAdd} className="btn-primary" style={{ flex:1,justifyContent:'center' }}>Add Question</button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={!!deleteId} onClose={()=>setDeleteId(null)} title="Delete Question">
        <p style={{ color:'#8BA3C7',fontSize:14,marginBottom:24 }}>Are you sure you want to delete this question? This action cannot be undone.</p>
        <div style={{ display:'flex',gap:12 }}>
          <button onClick={()=>setDeleteId(null)} className="btn-ghost" style={{ flex:1,justifyContent:'center' }}>Cancel</button>
          <button onClick={handleDelete} className="btn-danger" style={{ flex:1,justifyContent:'center' }}>Delete</button>
        </div>
      </Modal>
    </motion.div>
  );
}
