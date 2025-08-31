import type { Job } from '../../../shared/types';

export type QueueEvent =
  | { type: 'job-added'; job: Job }
  | { type: 'job-updated'; job: Job }
  | { type: 'job-removed'; id: string };
