export interface User {
  id: string;
  misskey_username: string;
  misskey_host: string;
  name: string;
  avatar_url: string | null;
  is_admin: boolean;
  is_active: boolean;
  notify_on_event_day: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export type ScheduleMode = 'normal' | 'ambiguous';
export type EventStatus = 'active' | 'cancelled' | 'completed' | 'postponed';
export type ParticipantStatus = 'attending' | 'declined' | 'pending';
export type AvailabilityMark = '' | 'o' | 't' | 'x';

export interface Availability {
  id: string;
  event_id: string;
  user_id: string;
  marks: AvailabilityMark[];
  created_at: string;
  updated_at: string;
}

export interface Event {
  id: string;
  creator_id: string;
  title: string;
  description: string | null;
  location: string | null;
  notes: string | null;
  contact_url?: string | null;
  event_date: string | null;
  deadline: string | null;
  notification_timing?: number[];
  status: EventStatus;
  link_only: boolean;
  login_required: boolean;
  schedule_mode: ScheduleMode;
  candidate_dates: string[];
  has_ogp_image?: boolean;
  finalized_at: string | null;
  created_at: string;
  updated_at: string;
  creator?: User;
  participants?: Participant[];
  availability?: Availability[];
  best_dates?: string[];
  current_user_status?: string | null;
}

export interface Participant {
  id: string;
  event_id: string;
  user_id: string;
  status: ParticipantStatus;
  comment?: string | null;
  created_at: string;
  updated_at: string;
  user?: User;
}

export type InstanceMode = 'allowlist' | 'blocklist';

export interface InstanceAllow {
  id: string;
  host: string;
  description: string | null;
  enabled: boolean;
  protected: boolean;
  also_in_other_list: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface InstanceBlock {
  id: string;
  host: string;
  description: string | null;
  enabled: boolean;
  also_in_other_list: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface PaginatedInstances<T> {
  instances: T[];
  total_count: number;
  page: number;
  limit: number;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: unknown;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
  actor?: User;
}

export interface LoginResponse {
  miauth_url: string;
  session_id: string;
  csrf_token: string;
}

export interface CallbackResponse {
  jwt: string;
  refresh_token: string;
  user: User;
}

export interface CreateEventInput {
  title: string;
  description?: string;
  location?: string;
  notes?: string;
  contact_url?: string | null;
  event_date?: string;
  deadline?: string;
  notification_timing?: number[];
  link_only?: boolean;
  login_required?: boolean;
  schedule_mode?: ScheduleMode;
  candidate_dates?: string[];
  marks?: AvailabilityMark[];
}

export interface UpdateEventInput {
  title?: string;
  description?: string | null;
  location?: string | null;
  notes?: string | null;
  contact_url?: string | null;
  event_date?: string | null;
  deadline?: string | null;
  notification_timing?: number[];
  status?: string;
  link_only?: boolean;
  login_required?: boolean;
  candidate_dates?: string[];
  marks?: AvailabilityMark[];
}

export interface JoinEventInput {
  status: string;
  comment?: string;
}

export interface ProfileSettings {
  bio: string;
  hide_past_events: boolean;
}

export interface MisskeyProfileBio {
  bio: string;
}

export interface ProfileEvent {
  id: string;
  title: string;
  event_date: string | null;
  deadline: string | null;
  status: EventStatus;
  schedule_mode: ScheduleMode;
  finalized_at: string | null;
}

export interface UserProfile {
  id: string;
  name: string;
  avatar_url: string | null;
  misskey_username: string;
  misskey_host: string;
  bio: string;
  misskey_profile_url: string;
  upcoming_events: ProfileEvent[];
  past_events: ProfileEvent[];
  upcoming_total: number;
  past_total: number;
  page_size: number;
}

export interface ProfileEventPage {
  events: ProfileEvent[];
  total: number;
  has_more: boolean;
}

export interface EventLimitInfo {
  max: number;
  current: number;
}

export interface AuditLogParams {
  page?: number;
  limit?: number;
  actor_id?: string;
  action?: string;
  target_type?: string;
  from?: string;
  to?: string;
}
