import 'server-only';
import { after } from 'next/server';
import { runDueJobs } from './runner';

/** Run queued jobs right after the current response is sent (spec §12), instead of waiting for cron. */
export function kickJobs(): void {
  after(async () => {
    try {
      await runDueJobs({ budgetMs: 8000 });
    } catch (e) {
      console.error('[jobs] kick failed', e instanceof Error ? e.message : e);
    }
  });
}
