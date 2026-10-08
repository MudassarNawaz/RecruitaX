export const applicationStatusLabel = (status: string | null | undefined): string => ({
  pending: 'Applied', under_review: 'Awaiting HR decision', interview_scheduled: 'Interview invited',
  shortlisted: 'Shortlisted by HR', selected: 'Selected by HR', rejected: 'Rejected by HR',
}[status || ''] || 'Awaiting HR review');

export const applicationStatusTone = (status: string | null | undefined): 'success' | 'danger' | 'warning' | 'ai' | 'muted' => {
  if (status === 'selected' || status === 'shortlisted') return 'success';
  if (status === 'rejected') return 'danger';
  if (status === 'under_review') return 'warning';
  if (status === 'interview_scheduled') return 'ai';
  return 'muted';
};
