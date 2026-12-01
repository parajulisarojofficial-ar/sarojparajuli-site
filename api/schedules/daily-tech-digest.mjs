import { handleSchedule } from '@vercel/schedules';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { runDigestPipeline } = require('../../scripts/daily-tech-digest/index.js');

export const POST = handleSchedule(async (metadata) => {
  console.log(
    `[vercel-schedule] Running ${metadata.name} (executionId=${metadata.executionId}, scheduledAt=${metadata.scheduledAt.toISOString()})`
  );
  const result = await runDigestPipeline({
    triggerSource: 'vercel_schedule'
  });
  console.log('[vercel-schedule] Finished:', JSON.stringify(result || {}));
});
