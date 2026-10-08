// src/utils/scoreHelpers.ts
// Score color and label utilities — used by ScoreRing, ProgressBar, and all pages

export const getScoreColor = (score: number): string => {
  if (score >= 90) return 'var(--success)'; // emerald — Exceptional
  if (score >= 70) return 'var(--cyan)'; // cyan — Strong
  if (score >= 50) return 'var(--warning)'; // amber — Average
  if (score >= 30) return 'var(--score-low)'; // orange — Below Average
  return 'var(--danger)';                  // red — Poor
};

export const getScoreLabel = (score: number): string => {
  if (score >= 90) return 'Exceptional';
  if (score >= 70) return 'Strong';
  if (score >= 50) return 'Average';
  if (score >= 30) return 'Below Average';
  return 'Poor';
};

export const getScoreBgClass = (score: number): string => {
  if (score >= 90) return 'card-score-high';
  if (score >= 70) return 'card-score-good';
  if (score >= 50) return 'card-score-avg';
  return 'card-score-low';
};

export const getScoreProgressClass = (score: number): string => {
  if (score >= 90) return 'progress-green';
  if (score >= 70) return 'progress-cyan';
  if (score >= 50) return 'progress-amber';
  return 'progress-red';
};
