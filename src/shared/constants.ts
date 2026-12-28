import type { EventStatus, ParticipantStatus, ScheduleMode } from './types';

export const EVENT_STATUS = {
  ACTIVE: 'active',
  CANCELLED: 'cancelled',
  COMPLETED: 'completed',
  POSTPONED: 'postponed',
} as const satisfies Record<string, EventStatus>;

export const SCHEDULE_MODE = {
  NORMAL: 'normal',
  AMBIGUOUS: 'ambiguous',
} as const satisfies Record<string, ScheduleMode>;

export const PARTICIPANT_STATUS = {
  ATTENDING: 'attending',
  PENDING: 'pending',
  DECLINED: 'declined',
} as const satisfies Record<string, ParticipantStatus>;
