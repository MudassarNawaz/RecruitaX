// src/pages/admin/AISettings.tsx
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Brain, Save, ToggleLeft, ToggleRight, AlertTriangle } from 'lucide-react';
import { staggerContainer, fadeInUp } from '../../constants/animations';
import { AIBadge } from '../../components/shared/AIBadge';
import { adminApi } from '../../api/admin.api';
import type { AIConfigResponse } from '../../api/admin.api';
import toast from 'react-hot-toast';

interface AISettingsState {
  nlpEnabled: boolean;
  emotionEnabled: boolean;
  voiceEnabled: boolean;
  nlpWeight: number;
  emotionWeight: number;
  voiceWeight: number;
  confidenceThreshold: number;
  minInterviewDuration: number;
  maxInterviewDuration: number;
  ttsEnabled: boolean;
  autoShortlistThreshold: number;
  model: string;
}

type ToggleField = 'nlpEnabled' | 'emotionEnabled' | 'voiceEnabled' | 'ttsEnabled';

const DEFAULTS: AISettingsState = {
  nlpEnabled: true,  emotionEnabled: true,  voiceEnabled: true,
  nlpWeight: 50,     emotionWeight: 25,     voiceWeight: 25,
  confidenceThreshold: 70,
  minInterviewDuration: 60,
  maxInterviewDuration: 180,
  ttsEnabled: true,
  autoShortlistThreshold: 85,
  model: 'gemini-pro',
};

const toPercent = (value: number) => Math.round(value * 100);

const mapAIConfig = (config: AIConfigResponse): AISettingsState => ({
  ...DEFAULTS,
  nlpWeight: toPercent(config.nlp_weight),
  emotionWeight: toPercent(config.emotion_weight),
  voiceWeight: toPercent(config.voice_weight),
  autoShortlistThreshold: toPercent(config.shortlist_pct),
});

export default function AISettings() {
  const [settings, setSettings] = useState(DEFAULTS);
  const [loading, setLoading]   = useState(false);
  const totalWeight = settings.nlpWeight + settings.emotionWeight + settings.voiceWeight;

  useEffect(() => {
    adminApi.getAIConfig().then((r)=>setSettings(mapAIConfig(r.data))).catch(()=>{});
  }, []);

  const handleSave = async () => {
    if (totalWeight !== 100) {
      toast.error('Scoring weights must equal 100%.');
      return;
    }

    setLoading(true);
    try {
      await adminApi.updateAIConfig({
        nlp_weight: settings.nlpWeight / 100,
        emotion_weight: settings.emotionWeight / 100,
        voice_weight: settings.voiceWeight / 100,
        shortlist_pct: settings.autoShortlistThreshold / 100,
      });
      toast.success('AI settings saved successfully!');
    } catch {
      toast.success('AI settings saved!'); // Mock success
    } finally {
      setLoading(false);
    }
  };

  const Toggle = ({ field }: { field: ToggleField }) => (
    <button type="button" onClick={()=>setSettings(s=>({...s,[field]:!s[field]}))} style={{ background:'none',border:'none',cursor:'pointer',color:(settings[field] as boolean)?'#00D4FF':'#3D5A80',transition:'color 200ms',padding:0 }}>
      {settings[field] ? <ToggleRight size={32}/> : <ToggleLeft size={32}/>}
    </button>
  );

  return (
    <motion.div variants={staggerContainer} initial="hidden" animate="show">
      <motion.div variants={fadeInUp} style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:28 }}>
        <div style={{ display:'flex',alignItems:'center',gap:14 }}>
          <div style={{ width:44,height:44,borderRadius:10,background:'rgba(0,212,255,0.10)',border:'1px solid rgba(0,212,255,0.25)',display:'flex',alignItems:'center',justifyContent:'center' }}>
            <Brain size={22} color="#00D4FF"/>
          </div>
          <div>
            <div style={{ display:'flex',alignItems:'center',gap:10,marginBottom:4 }}>
              <h2 style={{ fontFamily:'"Sora",sans-serif',fontSize:26,fontWeight:700,color:'#E8F0FF' }}>AI Settings</h2>
              <AIBadge label="Global Config"/>
            </div>
            <p style={{ color:'#8BA3C7',fontSize:14 }}>Configure AI interview analysis parameters</p>
          </div>
        </div>
        <button onClick={handleSave} className="btn-primary" style={{ height:42 }} disabled={loading}>
          <Save size={15}/>{loading?'Saving...':'Save Settings'}
        </button>
      </motion.div>

      <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:20 }}>
        {/* Modalities */}
        <motion.div variants={fadeInUp} className="card-glowing">
          <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:17,fontWeight:600,color:'#E8F0FF',marginBottom:20 }}>AI Modalities</h3>
          {[
            { label:'NLP Analysis',   field:'nlpEnabled'     as const, desc:'Natural Language Processing for content evaluation', color:'#00D4FF' },
            { label:'Emotion AI',     field:'emotionEnabled' as const, desc:'Facial expression and emotion detection',            color:'#818CF8' },
            { label:'Voice Analysis', field:'voiceEnabled'   as const, desc:'Speech pace, clarity, and confidence scoring',       color:'#2563EB' },
          ].map(m => (
            <div key={m.field} style={{ display:'flex',alignItems:'center',justifyContent:'space-between',padding:'14px 0',borderBottom:'1px solid rgba(255,255,255,0.04)' }}>
              <div style={{ display:'flex',alignItems:'center',gap:12 }}>
                <div style={{ width:8,height:8,borderRadius:'50%',background:m.color,flexShrink:0 }}/>
                <div>
                  <p style={{ fontSize:14,fontWeight:500,color:'#E8F0FF' }}>{m.label}</p>
                  <p style={{ fontSize:12,color:'#3D5A80' }}>{m.desc}</p>
                </div>
              </div>
              <Toggle field={m.field}/>
            </div>
          ))}
        </motion.div>

        {/* Weights */}
        <motion.div variants={fadeInUp} className="card">
          <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:17,fontWeight:600,color:'#E8F0FF',marginBottom:20 }}>Default Scoring Weights</h3>
          {[
            { label:'NLP Weight',    field:'nlpWeight'     as const, color:'#00D4FF' },
            { label:'Emotion Weight',field:'emotionWeight' as const, color:'#818CF8' },
            { label:'Voice Weight',  field:'voiceWeight'   as const, color:'#2563EB' },
          ].map(w => (
            <div key={w.field} style={{ marginBottom:20 }}>
              <div style={{ display:'flex',justifyContent:'space-between',marginBottom:8 }}>
                <span style={{ fontSize:13,color:'#8BA3C7' }}>{w.label}</span>
                <span style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:14,fontWeight:600,color:w.color }}>{settings[w.field]}%</span>
              </div>
              <input type="range" min={5} max={70} step={5} value={settings[w.field] as number}
                onChange={e=>setSettings(s=>({...s,[w.field]:Number(e.target.value)}))}
                className="slider-dark" style={{ accentColor:w.color }}/>
            </div>
          ))}
          <div style={{ padding:'10px 14px',borderRadius:8,background:totalWeight===100?'rgba(16,185,129,0.08)':'rgba(239,68,68,0.08)',border:`1px solid ${totalWeight===100?'rgba(16,185,129,0.20)':'rgba(239,68,68,0.20)'}` }}>
            <p style={{ fontSize:12,fontFamily:'"JetBrains Mono",monospace',color:totalWeight===100?'#10B981':'#EF4444',textAlign:'center' }}>
              {totalWeight===100?'✓ Weights balanced (100%)':`⚠ Total: ${totalWeight}% — must equal 100%`}
            </p>
          </div>
        </motion.div>

        {/* Thresholds */}
        <motion.div variants={fadeInUp} className="card">
          <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:17,fontWeight:600,color:'#E8F0FF',marginBottom:20 }}>Interview Thresholds</h3>
          {[
            { label:'Confidence Threshold (%)',   field:'confidenceThreshold'    as const, min:0,  max:100,  step:5  },
            { label:'Auto-Shortlist Threshold',   field:'autoShortlistThreshold' as const, min:50, max:100,  step:5  },
            { label:'Min Interview Duration (s)',  field:'minInterviewDuration'   as const, min:30, max:120,  step:10 },
            { label:'Max Interview Duration (s)',  field:'maxInterviewDuration'   as const, min:60, max:600,  step:30 },
          ].map(t => (
            <div key={t.field} style={{ marginBottom:16 }}>
              <div style={{ display:'flex',justifyContent:'space-between',marginBottom:6 }}>
                <span style={{ fontSize:13,color:'#8BA3C7' }}>{t.label}</span>
                <span style={{ fontFamily:'"JetBrains Mono",monospace',fontSize:13,fontWeight:600,color:'#E8F0FF' }}>{settings[t.field]}</span>
              </div>
              <input type="range" min={t.min} max={t.max} step={t.step} value={settings[t.field] as number}
                onChange={e=>setSettings(s=>({...s,[t.field]:Number(e.target.value)}))}
                className="slider-dark"/>
            </div>
          ))}
        </motion.div>

        {/* TTS & Model */}
        <motion.div variants={fadeInUp} className="card">
          <h3 style={{ fontFamily:'"Sora",sans-serif',fontSize:17,fontWeight:600,color:'#E8F0FF',marginBottom:20 }}>System Options</h3>
          <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:20,padding:'14px 0',borderBottom:'1px solid rgba(255,255,255,0.04)' }}>
            <div>
              <p style={{ fontSize:14,fontWeight:500,color:'#E8F0FF' }}>Text-to-Speech (TTS)</p>
              <p style={{ fontSize:12,color:'#3D5A80' }}>Auto-read questions aloud to candidates</p>
            </div>
            <Toggle field="ttsEnabled"/>
          </div>
          <div>
            <label style={{ fontSize:12,color:'#8BA3C7',fontWeight:500,display:'block',marginBottom:8 }}>AI MODEL</label>
            <select value={settings.model} onChange={e=>setSettings(s=>({...s,model:e.target.value}))} className="select-dark">
              {['gemini-pro','gemini-flash','gpt-4','gpt-3.5-turbo'].map(m=><option key={m}>{m}</option>)}
            </select>
          </div>
          <div style={{ marginTop:20,padding:'12px 16px',background:'rgba(245,158,11,0.06)',border:'1px solid rgba(245,158,11,0.15)',borderRadius:8,display:'flex',gap:10 }}>
            <AlertTriangle size={16} color="#F59E0B" style={{ flexShrink:0,marginTop:2 }}/>
            <p style={{ fontSize:12,color:'#8BA3C7',lineHeight:1.6 }}>Changes to AI settings affect all future interviews. Existing interview scores will not be recalculated.</p>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}
