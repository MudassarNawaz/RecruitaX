import { z } from 'zod';

export const interviewQuestionValueSchema = z.object({
  questionText: z.string(), modelAnswer: z.string(),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']), timeLimitSecs: z.number(),
});
export type InterviewTemplateQuestion = z.infer<typeof interviewQuestionValueSchema>;
export interface InterviewQuestionFields { interviewQuestions: InterviewTemplateQuestion[] }

export const interviewTemplateSchema = z.array(interviewQuestionValueSchema.extend({
  questionText: z.string().trim().min(12, 'Use at least 12 characters.').max(1500, 'Maximum 1,500 characters.'),
  timeLimitSecs: z.number().int().min(60, 'Minimum 60 seconds.').max(180, 'Maximum 180 seconds.'),
})).min(1).max(10, 'Use no more than 10 questions.').superRefine((questions, ctx) => {
  const seen = new Set<string>();
  questions.forEach((question, index) => {
    const key = question.questionText.toLowerCase();
    if (seen.has(key)) ctx.addIssue({ code: 'custom', path: [index, 'questionText'], message: 'Use a different question; duplicates are not allowed.' });
    seen.add(key);
  });
});

// Empty means automatic generation. Validate custom questions only for AI jobs.
export function validateJobInterviewTemplate(data: InterviewQuestionFields & { aiEnabled: boolean }, ctx: z.RefinementCtx) {
  if (!data.aiEnabled || data.interviewQuestions.length === 0) return;
  const result = interviewTemplateSchema.safeParse(data.interviewQuestions);
  if (!result.success) for (const issue of result.error.issues) {
    ctx.addIssue({ code: 'custom', path: ['interviewQuestions', ...issue.path], message: issue.message });
  }
}
