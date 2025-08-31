import Store from 'electron-store';
import type { Job } from '../../../shared/types';

export class TaskStore {
  private db = new Store<{ jobs: Record<string, Job> }>({
    name: 'jobs',
    defaults: { jobs: {} },
  });

  getAll(): Job[] {
    const jobs = this.db.get('jobs') || {};
    return Object.values(jobs).sort((a,b)=> b.createdAt - a.createdAt);
  }
  get(id: string): Job | undefined {
    const jobs = this.db.get('jobs') || {};
    return jobs[id];
  }
  put(job: Job) {
    const jobs = this.db.get('jobs') || {};
    jobs[job.id] = job;
    this.db.set('jobs', jobs);
  }
  remove(id: string) {
    const jobs = this.db.get('jobs') || {};
    delete jobs[id];
    this.db.set('jobs', jobs);
  }
}
