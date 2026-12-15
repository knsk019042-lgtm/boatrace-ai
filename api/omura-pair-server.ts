import { handleSchedule } from '@vercel/schedules';
import study from '../lib/omura-pair-server.cjs';
export const POST = handleSchedule(async () => {
  const result = await study.collect();
  console.info('Omura server A/B research', JSON.stringify(result));
  if ('failed' in result && result.failed) throw new Error('Omura research records failed; see log');
});
