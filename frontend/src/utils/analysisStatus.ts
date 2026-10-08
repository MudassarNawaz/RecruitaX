// A saved score must not prevent polling a newer analysis run.
export const isAnalysisPending = (status: string | null | undefined, hasScore: boolean): boolean =>
  status === 'queued' || status === 'running' || (status === 'pending' && !hasScore);
