import { EventEmitter } from 'node:events';
import type { AutoLikeParams, Job, JobKind, JobStatus, ProviderId } from '../../../shared/types';
import { TaskStore } from './taskStore';
import type { QueueEvent } from './types';
import { runAutoLikeJob } from '../jobs/autoLike';

export class Queue extends EventEmitter {
  private store = new TaskStore();
  private running = false;
  private current?: Job;

  constructor() {
    super();
  }

  list(): Job[] { return this.store.getAll(); }
  get(id: string): Job | undefined { return this.store.get(id); }

  create(kind: JobKind, provider: ProviderId, alias: string, params: Record<string,any>): Job {
    const now = Date.now();
    const job: Job = {
      id: `${now}-${Math.random().toString(36).slice(2,8)}`,
      kind, provider, alias,
      createdAt: now, updatedAt: now,
      status: 'queued',
      logs: [],
      params,
    };
    this.store.put(job);
    this.emitEvent({ type: 'job-added', job });
    this.kick();
    return job;
  }

  cancel(id: string) {
    const job = this.store.get(id);
    if (!job) return;
    job.status = (job.status === 'running') ? 'canceled' : 'canceled';
    job.updatedAt = Date.now();
    job.logs.push('Canceled by user.');
    this.store.put(job);
    this.emitEvent({ type: 'job-updated', job });
  }

  private async kick() {
    if (this.running) return;
    const next = this.store.getAll().find(j => j.status === 'queued');
    if (!next) return;
    this.running = true;
    this.current = next;
    await this.run(next).catch(()=>{});
    this.running = false;
    this.current = undefined;
    // schedule next
    setTimeout(()=> this.kick(), 50);
  }

  private async run(job: Job) {
    const patch = (p: Partial<Job>) => {
      Object.assign(job, p);
      job.updatedAt = Date.now();
      this.store.put(job);
      this.emitEvent({ type: 'job-updated', job });
    };
    const log = (m: string) => patch({ logs: [...job.logs, m] });

    patch({ status: 'running' });

    try {
      switch (job.kind) {
        case 'auto-like': {
          const params = job.params as AutoLikeParams;
          await runAutoLikeJob({ job, patch, log, isCanceled: ()=> job.status==='canceled' });
          break;
        }
        default:
          throw new Error(`Unknown job kind: ${job.kind}`);
      }
      if (job.status !== 'canceled') patch({ status: 'succeeded' });
    } catch (err: any) {
      patch({ status: 'failed', error: String(err?.message ?? err) });
    }
  }

  private emitEvent(evt: QueueEvent) {
    this.emit('event', evt);
  }
}
