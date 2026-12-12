import { handleSchedule } from '@vercel/schedules';
import observation from '../lib/cloud-observation.cjs';
export const POST = handleSchedule(async () => {
  const result = await observation.collectObservation();
  if (result.status >= 400) throw new Error('Research archive failed: ' + result.status);
  console.info('Research schedule result', JSON.stringify(result.body));
});
