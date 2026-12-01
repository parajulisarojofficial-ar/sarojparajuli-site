import { handleSchedule } from '@vercel/schedules';
import digestPipeline from '../_lib/daily-tech-digest/index.js';

export const POST = handleSchedule(async (metadata) => {
  console.log(
    `[vercel-schedule] Running ${metadata.name} (executionId=${metadata.executionId}, scheduledAt=${metadata.scheduledAt.toISOString()})`
  );
  const result = await digestPipeline.runDigestPipeline({
    triggerSource: 'vercel_schedule'
  });
  console.log('[vercel-schedule] Finished:', JSON.stringify(result || {}));
});
