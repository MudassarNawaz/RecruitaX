import { ListChecks, RefreshCw, Plus, Trash2 } from 'lucide-react';
import { useFieldArray, useFormContext } from 'react-hook-form';
import type { InterviewQuestionFields, InterviewTemplateQuestion } from '../../utils/interviewTemplate';
export type { InterviewTemplateQuestion } from '../../utils/interviewTemplate';

export type InterviewQuestionDifficulty = 'EASY' | 'MEDIUM' | 'HARD';


export interface InterviewTemplateEditorProps {
  questions: InterviewTemplateQuestion[];
  onGenerate?: () => void;
  isGenerating?: boolean;
  disabled?: boolean;
}

export const createInterviewTemplateQuestion = (): InterviewTemplateQuestion => ({
  questionText: '', modelAnswer: '', difficulty: 'MEDIUM', timeLimitSecs: 120,
});

export function InterviewTemplateEditor({
  questions,
  onGenerate,
  isGenerating = false,
  disabled = false,
}: InterviewTemplateEditorProps) {
  const { control, register, formState: { errors } } = useFormContext<InterviewQuestionFields>();
  const { fields, append, remove } = useFieldArray({ control, name: 'interviewQuestions' });
  const busy = disabled || isGenerating;
  const generate = () => {
    if (questions.length && !window.confirm('Replace all current questions with a new automatic draft?')) return;
    onGenerate?.();
  };

  return (
    <div className="card" style={{ borderColor: 'var(--border-accent)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ width: 34, height: 34, borderRadius: 9, background: 'var(--deep)', border: '1px solid var(--border-accent)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
          <ListChecks size={17} color="var(--cyan)" />
        </div>
        <div style={{ flex: 1 }}>
          <h3 style={{ fontFamily: '"Sora",sans-serif', fontSize: 17, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>
            Interview Questions
          </h3>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            Generate five job-specific questions, edit them, or add your own (1–10 questions). Manual questions receive a private role-aware reference automatically; candidates only see the questions.
          </p>
        </div>
        {onGenerate && (
          <button type="button" className="btn-ghost" onClick={generate} disabled={busy} style={{ height: 38, flexShrink: 0, fontSize: 12 }}>
            <RefreshCw size={14} className={isGenerating ? 'animate-spin' : ''} />
            {isGenerating ? 'Generating…' : questions.length ? 'Regenerate' : 'Generate Questions'}
          </button>
        )}
      </div>

      {fields.length > 0 ? (
        <div style={{ display: 'grid', gap: 8, marginTop: 18 }}>
          {fields.map((field, index) => {
            const error = errors.interviewQuestions?.[index];
            return <fieldset key={field.id} disabled={busy} style={{ display: 'grid', gap: 12, padding: 16, borderRadius: 10, background: 'var(--deep)', border: '1px solid var(--border)' }}>
              <legend style={{ color: 'var(--cyan)', fontFamily: '"JetBrains Mono", monospace', fontSize: 13 }}>Question {index + 1}</legend>
              <label style={{ color: 'var(--text-secondary)', fontSize: 12 }}>Question text
                <textarea className="input-dark" style={{ minHeight: 80, padding: 12, marginTop: 6 }} aria-invalid={!!error?.questionText} {...register(`interviewQuestions.${index}.questionText`)} />
                {error?.questionText && <span role="alert" style={{ color: 'var(--danger)' }}>{error.questionText.message}</span>}
              </label>
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                <label style={{ color: 'var(--text-secondary)', fontSize: 12, flex: 1 }}>Difficulty
                  <select className="input-dark" style={{ marginTop: 6 }} {...register(`interviewQuestions.${index}.difficulty`)}>
                    <option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option>
                  </select>
                </label>
                <label style={{ color: 'var(--text-secondary)', fontSize: 12, flex: 1 }}>Time limit (60–180 seconds)
                  <input className="input-dark" style={{ marginTop: 6 }} type="number" min={60} max={180} aria-invalid={!!error?.timeLimitSecs} {...register(`interviewQuestions.${index}.timeLimitSecs`, { valueAsNumber: true })}/>
                  {error?.timeLimitSecs && <span role="alert" style={{ color: 'var(--danger)' }}>{error.timeLimitSecs.message}</span>}
                </label>
              </div>
              <p style={{ color: 'var(--text-secondary)', fontSize: 12 }}>RecruitaX creates the private role-aware reference used for answer-content comparison. HR reviews the candidate's recorded answer and AI analysis after the interview.</p>
              <button type="button" className="btn-danger" onClick={() => remove(index)} style={{ height: 36, justifySelf: 'start' }} aria-label={`Remove question ${index + 1}`}><Trash2 size={14}/>Remove question</button>
            </fieldset>;
          })}
        </div>
      ) : (
        <p style={{ marginTop: 16, padding: 14, borderRadius: 9, background: 'var(--deep)', color: 'var(--text-secondary)', fontSize: 13 }}>
          Questions will be generated automatically when you publish. You may preview them now after entering a job title.
        </p>
      )}
      {errors.interviewQuestions?.message && <p role="alert" style={{ color: 'var(--danger)', marginTop: 12 }}>{errors.interviewQuestions.message}</p>}
      <button type="button" className="btn-ghost" onClick={() => append(createInterviewTemplateQuestion())} disabled={busy || fields.length >= 10} style={{ height: 38, marginTop: 16 }}><Plus size={14}/>Add manual question</button>
    </div>
  );
}
