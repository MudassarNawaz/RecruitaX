// src/store/interviewStore.ts
import { create } from 'zustand';
import type { Interview, Question, ResponseEntry } from '../types';

type SessionStatus = 'idle' | 'permission-check' | 'ready' | 'active' | 'submitting' | 'complete';

interface InterviewState {
  currentInterview: Interview | null;
  questions: Question[];
  currentQuestionIndex: number;
  responses: ResponseEntry[];
  sessionId: string | null;
  isRecording: boolean;
  sessionStatus: SessionStatus;

  startInterview: (interview: Interview, sessionId: string) => void;
  setQuestions: (questions: Question[]) => void;
  nextQuestion: () => void;
  prevQuestion: () => void;
  addResponse: (response: ResponseEntry) => void;
  setRecording: (isRecording: boolean) => void;
  setStatus: (status: SessionStatus) => void;
  completeInterview: () => void;
  resetInterview: () => void;
}

export const useInterviewStore = create<InterviewState>((set) => ({
  currentInterview: null,
  questions: [],
  currentQuestionIndex: 0,
  responses: [],
  sessionId: null,
  isRecording: false,
  sessionStatus: 'idle',

  startInterview: (interview, sessionId) =>
    set({ currentInterview: interview, sessionId, sessionStatus: 'active', currentQuestionIndex: 0, responses: [] }),

  setQuestions: (questions) => set({ questions }),

  nextQuestion: () =>
    set((state) => ({
      currentQuestionIndex: Math.min(state.currentQuestionIndex + 1, state.questions.length - 1),
    })),

  prevQuestion: () =>
    set((state) => ({
      currentQuestionIndex: Math.max(state.currentQuestionIndex - 1, 0),
    })),

  addResponse: (response) =>
    set((state) => ({ responses: [...state.responses, response] })),

  setRecording: (isRecording) => set({ isRecording }),

  setStatus: (status) => set({ sessionStatus: status }),

  completeInterview: () =>
    set({ sessionStatus: 'complete', isRecording: false }),

  resetInterview: () =>
    set({
      currentInterview: null,
      questions: [],
      currentQuestionIndex: 0,
      responses: [],
      sessionId: null,
      isRecording: false,
      sessionStatus: 'idle',
    }),
}));
