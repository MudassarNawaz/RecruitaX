export const SESSION_EVENT_LABELS = {
  session_observation_started: 'Session observation started',
  session_observation_stopped: 'Session observation stopped',
  page_hidden: 'Interview page became hidden',
  page_visible: 'Interview page became visible',
  fullscreen_entered: 'Entered fullscreen',
  fullscreen_exited: 'Exited fullscreen',
  camera_muted: 'Camera track temporarily unavailable',
  camera_unmuted: 'Camera track resumed',
  camera_disconnected: 'Camera track ended',
  microphone_muted: 'Microphone track temporarily unavailable',
  microphone_unmuted: 'Microphone track resumed',
  microphone_disconnected: 'Microphone track ended',
  camera_disabled: 'Camera switched off',
  camera_enabled: 'Camera switched on',
  microphone_disabled: 'Microphone switched off',
  microphone_enabled: 'Microphone switched on',
} as const;

export type SessionEventKind = keyof typeof SESSION_EVENT_LABELS;
export interface SessionEventInput {
  eventId: string;
  kind: SessionEventKind;
  elapsedMs: number;
}
export interface SessionEvent extends SessionEventInput {
  receivedAt: string;
}
