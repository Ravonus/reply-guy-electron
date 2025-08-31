import type { AutoLikeParams, Job } from '../../../shared/types';
import { getProvider } from '../providers';

type Ctx = {
  job: Job;
  patch: (p: Partial<Job>) => void;
  log: (m: string) => void;
  isCanceled: ()=> boolean;
};

function randInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export async function runAutoLikeJob(ctx: Ctx) {
  const { job, log, patch, isCanceled } = ctx;
  const p = job.params as AutoLikeParams;
  const provider = getProvider(job.provider);

  await provider.ensureSession(job.alias);

  let count = 0;
  const total = p.maxActions;
  patch({ progress: { done: 0, total } });

  // Target generator might be search results or timeline items depending on params
  const targets = provider.fetchLikeTargets
    ? provider.fetchLikeTargets(job.alias, { query: p.query })
    : (async function* (){ /* fallback dummy */ yield* []; })();

  for await (const targetId of targets) {
    if (isCanceled()) { log('Canceled during run.'); return; }
    if (count >= total) break;

    const res = await provider.like(job.alias, targetId);
    if (res === 'ok') {
      count += 1;
      log(`♥️ Liked ${targetId}`);
    } else if (res === 'already') {
      log(`Skipped (already liked): ${targetId}`);
    } else if (res === 'rate_limited') {
      log('Rate limited; backing off 60s...');
      await new Promise(r=> setTimeout(r, 60_000));
    }

    patch({ progress: { done: count, total } });
    // Human-ish pacing
    const wait = randInt(p.minDelayMs, p.maxDelayMs);
    log(`Waiting ${wait} ms`);
    await new Promise(r=> setTimeout(r, wait));
  }

  log(`Done. Liked ${count} items.`);
}
