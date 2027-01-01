/**
 * Scheduled CRM Automation runner for cPanel Cron Job (MihanWebHost).
 * Recommended cPanel Cron (hourly):
 *   0 * * * * cd /home/YOUR_USER/zebilo-backend && npm run crm:cron >> crm-cron.log 2>&1
 */
import 'dotenv/config';
import { closePool } from '../server/db/client.ts';
import { runDueCrmAutomations } from '../server/modules/crm.ts';

runDueCrmAutomations()
  .then((res) => {
    console.log(`[crm:cron] checked=${res.checked} triggered=${res.triggered}`);
  })
  .catch((err) => {
    console.error('[crm:cron] failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => closePool());
