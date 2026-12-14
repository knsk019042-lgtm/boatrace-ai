import { handleSchedule } from '@vercel/schedules';
import archive from '../lib/omura-server-archive.cjs';
export const POST = handleSchedule(async () => {
  console.info('Omura research archive', JSON.stringify(await archive.collect()));
});
