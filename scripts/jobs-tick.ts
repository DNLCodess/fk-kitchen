export {};
// Local stand-in for pg_cron (plan D3): POST the job runner every 30 seconds.
const url = `${process.env.SITE_URL ?? 'http://localhost:3000'}/api/jobs/run`;
const secret = process.env.JOBS_SECRET ?? '';
if (!secret) throw new Error('JOBS_SECRET is not set');

async function tick() {
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'x-jobs-secret': secret } });
    console.log(new Date().toLocaleTimeString(), res.status, await res.text());
  } catch (e) {
    console.log(new Date().toLocaleTimeString(), 'runner unreachable:', e instanceof Error ? e.message : e);
  }
}
await tick();
setInterval(tick, 30_000);
