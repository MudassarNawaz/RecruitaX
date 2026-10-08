import api from './axiosInstance';
export interface PracticeQuestion { id: string; text: string }
export interface PracticeFeedback {
  questionId: string; transcript: string; score: number | null; note: string;
  exampleAnswer: string; wordsPerMinute: number | null; pauseCount: number | null;
}
export const practiceApi = {
  questions: (signal?: AbortSignal) => api.get<PracticeQuestion[]>('/api/practice/questions', { signal }),
  ready: (signal?: AbortSignal) => api.get('/api/practice/ready', { signal }),
  evaluate: (questionId: string, recording: Blob, signal?: AbortSignal) => {
    const form = new FormData();
    form.append('question_id', questionId);
    form.append('recording', recording, recording.type.includes('mp4') ? 'practice.mp4' : 'practice.webm');
    return api.post<PracticeFeedback>('/api/practice/evaluate', form, {
      headers: { 'Content-Type': undefined }, timeout: 330000, signal,
    });
  },
};
