import { handleSchedule } from '@vercel/schedules';
import archive from '../lib/omura-server-archive.cjs';
import study from '../lib/omura-pair-server.cjs';

// Share one serverless function; independent jobs and immutable archives.
export const POST = handleSchedule(async () => {
  const now = new Date();
  const hour = (now.getUTCHours() + 9) % 24;
  const jobs: { name: string; run: () => Promise<any> }[] = [];
  // Do not gate by exact minute: the scheduler can run late.
  jobs.push({ name: 'Omura research archive', run: () => archive.collect() });
  if (hour >= 7 && hour <= 22) jobs.push({ name: 'Omura server A/B research', run: () => study.collect() });
  const results = await Promise.allSettled(jobs.map(async job => {
    const result = await job.run();
    console.info(job.name, JSON.stringify(result));
    if (result.failed) throw new Error(job.name + ' failed; see log');
  }));
  if (results.some(r => r.status === 'rejected')) throw new Error('One or more Omura research jobs failed; see log');
});
