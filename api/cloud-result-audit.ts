import { handleSchedule } from '@vercel/schedules';
import audit from '../lib/cloud-result-audit.cjs';
export const POST = handleSchedule(async () => {
  const result = await audit.runAudit();
  console.info('Research result audit', JSON.stringify(result));
});
