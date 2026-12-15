import { handleSchedule } from '@vercel/schedules';
import archive from '../lib/st-ac-server.cjs';
export const POST = handleSchedule(async () => {
  const result = await archive.collect();
  console.info('ST A/C server research', JSON.stringify(result));
  if ('failed' in result && result.failed) throw new Error('Some research records failed; see log');
});
