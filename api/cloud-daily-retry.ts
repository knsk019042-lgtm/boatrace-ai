import { handleSchedule } from '@vercel/schedules';
import retry from '../lib/cloud-daily-retry.cjs';
export const POST = handleSchedule(async () => {
  const result = await retry.runRetry();
  console.info('Research daily archive retry', JSON.stringify(result));
});
