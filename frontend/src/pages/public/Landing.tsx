// src/pages/public/Landing.tsx
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Zap, Brain, BarChart3, Shield, ArrowRight, Play, CheckCircle } from 'lucide-react';
import { fadeInUp, staggerContainer, scaleIn } from '../../constants/animations';

const features = [
  { icon: Brain,     color: 'var(--cyan)', title: 'AI-Powered Analysis',   desc: 'NLP, emotion detection, and voice analysis combined into a single score.' },
  { icon: BarChart3, color: 'var(--violet)', title: 'Real-Time Scoring',     desc: 'Candidates are scored instantly across 3 AI modalities after each response.' },
  { icon: Zap,       color: 'var(--success)', title: 'Automated Interviews',  desc: 'Schedule, run, and evaluate hundreds of candidates simultaneously.' },
  { icon: Shield,    color: 'var(--warning)', title: 'Bias-Free Evaluation',  desc: 'Consistent AI scoring eliminates unconscious bias from the hiring process.' },
];

const stats = [
  { value: '3x',   label: 'Faster Hiring' },
  { value: '94%',  label: 'Accuracy Rate' },
  { value: '10K+', label: 'Interviews Run' },
  { value: '40%',  label: 'Cost Reduction' },
];

export default function Landing() {
  const navigate = useNavigate();

  return (
    <div style={{ minHeight: '100vh', background: 'var(--void)', color: 'var(--text-primary)', overflow: 'hidden' }}>
      {/* Navbar */}
      <nav style={{
        height: 72, padding: '0 64px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        background: 'rgba(var(--void-rgb),0.80)', backdropFilter: 'blur(12px)',
        borderBottom: '1px solid rgba(var(--neutral-rgb),0.04)',
        position: 'sticky', top: 0, zIndex: 100,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <img src="/logo.png" alt="RecruitaX Logo" style={{ width: 38, height: 38, borderRadius: 8, objectFit: 'cover' }} />
          <span style={{ fontFamily: '"Sora", sans-serif', fontSize: 20, fontWeight: 700 }}>
            Recruita<span style={{ color: 'var(--cyan)' }}>X</span>
          </span>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <button onClick={() => navigate('/login')}    className="btn-ghost" style={{ height: 40 }}>Sign In</button>
          <button onClick={() => navigate('/register')} className="btn-primary" style={{ height: 40 }}>Get Started</button>
        </div>
      </nav>

      {/* Hero */}
      <section style={{
        minHeight: 'calc(100vh - 72px)',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        textAlign: 'center', padding: '80px 24px',
        position: 'relative',
      }}>
        {/* Background orbs */}
        <div style={{ position: 'absolute', width: 700, height: 700, background: 'radial-gradient(circle, rgba(27,79,216,0.12) 0%, transparent 65%)', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', width: 400, height: 400, background: 'radial-gradient(circle, rgba(0,212,255,0.06) 0%, transparent 70%)', top: '20%', right: '10%', pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', width: 300, height: 300, background: 'radial-gradient(circle, rgba(129,140,248,0.06) 0%, transparent 70%)', bottom: '15%', left: '8%', pointerEvents: 'none' }} />

        <motion.div variants={staggerContainer} initial="hidden" animate="show" style={{ position: 'relative', zIndex: 1, maxWidth: 800 }}>
          {/* AI badge */}
          <motion.div variants={fadeInUp} style={{ marginBottom: 24 }}>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '6px 16px', borderRadius: 24,
              background: 'rgba(0,212,255,0.08)', border: '1px solid rgba(0,212,255,0.20)',
              color: 'var(--cyan)', fontSize: 13, fontWeight: 500,
            }}>
              <span>⬡</span> Powered by AI — NLP + Emotion + Voice
            </span>
          </motion.div>

          {/* Headline */}
          <motion.h1 variants={fadeInUp} style={{
            fontFamily: '"Sora", sans-serif',
            fontSize: 'clamp(36px, 7vw, 64px)',
            fontWeight: 700, lineHeight: 1.1,
            color: 'var(--text-primary)', marginBottom: 20,
          }}>
            Hire Smarter with{' '}
            <span style={{ background: 'linear-gradient(135deg, var(--primary), var(--cyan))', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' }}>
              AI-Automated
            </span>
            {' '}Interviews
          </motion.h1>

          <motion.p variants={fadeInUp} style={{ fontSize: 18, color: 'var(--text-secondary)', marginBottom: 40, maxWidth: 560, margin: '0 auto 40px' }}>
            RecruitaX evaluates candidates through intelligent video interviews using advanced NLP, emotion detection, and voice analysis — delivering unbiased scores in real-time.
          </motion.p>

          {/* CTAs */}
          <motion.div variants={fadeInUp} style={{ display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              onClick={() => navigate('/register')}
              className="btn-primary btn-primary-lg"
              id="cta-get-started"
            >
              Start For Free <ArrowRight size={18} />
            </button>
            <button className="btn-ghost" style={{ height: 52, gap: 8, padding: '0 28px' }}>
              <Play size={16} /> Watch Demo
            </button>
          </motion.div>
        </motion.div>
      </section>

      {/* Stats Bar */}
      <section style={{
        borderTop: '1px solid rgba(var(--neutral-rgb),0.04)',
        borderBottom: '1px solid rgba(var(--neutral-rgb),0.04)',
        padding: '32px 64px',
        background: 'rgba(var(--deep-rgb),0.50)',
      }}>
        <motion.div
          variants={staggerContainer} initial="hidden" whileInView="show" viewport={{ once: true }}
          style={{ display: 'flex', justifyContent: 'space-around', flexWrap: 'wrap', gap: 24 }}
        >
          {stats.map((s) => (
            <motion.div key={s.value} variants={scaleIn} style={{ textAlign: 'center' }}>
              <p style={{ fontFamily: '"JetBrains Mono", monospace', fontSize: 36, fontWeight: 600, color: 'var(--cyan)' }}>{s.value}</p>
              <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>{s.label}</p>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* Features */}
      <section style={{ padding: '96px 64px', maxWidth: 1200, margin: '0 auto' }}>
        <motion.div variants={staggerContainer} initial="hidden" whileInView="show" viewport={{ once: true, margin: '-100px' }}>
          <motion.div variants={fadeInUp} style={{ textAlign: 'center', marginBottom: 56 }}>
            <h2 style={{ fontFamily: '"Sora", sans-serif', fontSize: 36, fontWeight: 700, marginBottom: 12 }}>
              Everything You Need to Hire Faster
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: 16, maxWidth: 500, margin: '0 auto' }}>
              RecruitaX automates the screening process with AI so your HR team can focus on what matters.
            </p>
          </motion.div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 20 }}>
            {features.map((feat) => (
              <motion.div
                key={feat.title}
                variants={fadeInUp}
                whileHover={{ y: -4, borderColor: 'rgba(0,212,255,0.20)' }}
                className="card"
                style={{ cursor: 'default' }}
              >
                <div style={{
                  width: 48, height: 48, borderRadius: 12,
                  background: `${feat.color}15`, border: `1px solid ${feat.color}30`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  marginBottom: 16,
                }}>
                  <feat.icon size={22} color={feat.color} />
                </div>
                <h3 style={{ fontFamily: '"Sora", sans-serif', fontSize: 16, fontWeight: 600, marginBottom: 8 }}>{feat.title}</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.6 }}>{feat.desc}</p>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* How It Works */}
      <section style={{ padding: '80px 64px', background: 'rgba(var(--deep-rgb),0.40)', borderTop: '1px solid rgba(var(--neutral-rgb),0.04)' }}>
        <motion.div variants={staggerContainer} initial="hidden" whileInView="show" viewport={{ once: true, margin: '-80px' }} style={{ maxWidth: 900, margin: '0 auto', textAlign: 'center' }}>
          <motion.h2 variants={fadeInUp} style={{ fontFamily: '"Sora", sans-serif', fontSize: 32, fontWeight: 700, marginBottom: 48 }}>
            How RecruitaX Works
          </motion.h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 32 }}>
            {[
              { step: '01', title: 'Post a Job',          desc: 'HR creates a job with AI-generated questions and sets evaluation weights.' },
              { step: '02', title: 'Candidates Interview', desc: 'Applicants take AI-guided video interviews from anywhere, anytime.' },
              { step: '03', title: 'AI Scores & Ranks',   desc: 'RecruitaX scores candidates across NLP, emotion, and voice dimensions.' },
            ].map((item) => (
              <motion.div key={item.step} variants={fadeInUp} style={{ textAlign: 'center' }}>
                <div style={{
                  width: 56, height: 56, borderRadius: '50%',
                  background: 'rgba(27,79,216,0.15)', border: '1px solid rgba(27,79,216,0.30)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  margin: '0 auto 16px',
                  fontFamily: '"JetBrains Mono", monospace', fontSize: 18, fontWeight: 600, color: 'var(--interactive)',
                }}>
                  {item.step}
                </div>
                <h3 style={{ fontFamily: '"Sora", sans-serif', fontSize: 16, fontWeight: 600, marginBottom: 8 }}>{item.title}</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.6 }}>{item.desc}</p>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* CTA Banner */}
      <section style={{ padding: '80px 64px', textAlign: 'center' }}>
        <motion.div variants={staggerContainer} initial="hidden" whileInView="show" viewport={{ once: true }}>
          <div style={{
            background: 'linear-gradient(135deg, rgba(27,79,216,0.12), rgba(0,212,255,0.06))',
            border: '1px solid rgba(0,212,255,0.12)', borderRadius: 24,
            padding: '56px 48px', maxWidth: 700, margin: '0 auto',
          }}>
            <motion.h2 variants={fadeInUp} style={{ fontFamily: '"Sora", sans-serif', fontSize: 32, fontWeight: 700, marginBottom: 12 }}>
              Ready to Transform Your Hiring?
            </motion.h2>
            <motion.p variants={fadeInUp} style={{ color: 'var(--text-secondary)', fontSize: 16, marginBottom: 32 }}>
              Join hundreds of companies using RecruitaX to build better teams faster.
            </motion.p>
            <motion.div variants={fadeInUp} style={{ display: 'flex', gap: 12, justifyContent: 'center', marginBottom: 24 }}>
              <button onClick={() => navigate('/register')} className="btn-primary btn-primary-lg">
                Get Started Free <ArrowRight size={18} />
              </button>
            </motion.div>
            <motion.div variants={fadeInUp} style={{ display: 'flex', gap: 20, justifyContent: 'center' }}>
              {['No credit card', 'Free forever plan', 'Setup in 5 minutes'].map(item => (
                <span key={item} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text-muted)' }}>
                  <CheckCircle size={14} color="var(--success)" /> {item}
                </span>
              ))}
            </motion.div>
          </div>
        </motion.div>
      </section>

      {/* Footer */}
      <footer style={{
        borderTop: '1px solid rgba(var(--neutral-rgb),0.04)',
        padding: '24px 64px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <img src="/logo.png" alt="RecruitaX" style={{ width: 28, height: 28, borderRadius: 6 }} />
          <span style={{ fontFamily: '"Sora", sans-serif', fontSize: 15, fontWeight: 700 }}>
            Recruita<span style={{ color: 'var(--cyan)' }}>X</span>
          </span>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>© 2025 RecruitaX — FAST NUCES Chiniot-Faisalabad FYP</p>
      </footer>
    </div>
  );
}
