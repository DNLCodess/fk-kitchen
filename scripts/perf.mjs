#!/usr/bin/env node
// Local performance-budget check (NFR-P1). There is no CI to run Lighthouse CI
// (GitHub Actions is billing-locked), and the Turbopack build emits no
// app-build-manifest, so this measures the shared first-load JS — the framework
// + shared client runtime loaded on EVERY route, which dominates each route's
// first load — and asserts it against the 130 KB gzipped budget.
//
// Per-route Core Web Vitals / Lighthouse remain a manual pre-launch step: run
// Lighthouse against `pnpm start` on the key pages.
import { existsSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const BUDGET = 130 * 1024;
const root = process.cwd();
const manifestPath = join(root, '.next', 'build-manifest.json');

if (!existsSync(manifestPath)) {
  console.error('No .next/build-manifest.json found — run `pnpm build` first.');
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const files = [...new Set(manifest.rootMainFiles ?? [])].filter((f) => f.endsWith('.js'));

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
let total = 0;
const rows = [];
for (const f of files) {
  const p = join(root, '.next', f);
  if (!existsSync(p)) continue;
  const gz = gzipSync(readFileSync(p)).length;
  total += gz;
  rows.push([f, gz]);
}

console.log('Shared first-load JS (gzipped) — the baseline every route pays:');
for (const [f, gz] of rows.sort((a, b) => b[1] - a[1])) console.log(`  ${kb(gz).padStart(10)}  ${f}`);
console.log(`  ${'-'.repeat(10)}`);
console.log(`  ${kb(total).padStart(10)}  total   (budget ${kb(BUDGET)}, NFR-P1)`);
console.log('\nPer-route Core Web Vitals / Lighthouse is a manual pre-launch check (no CI). Run Lighthouse against `pnpm start`.');

if (total > BUDGET) {
  console.error(`\n✗ Shared first-load JS ${kb(total)} exceeds the ${kb(BUDGET)} budget.`);
  process.exit(1);
}
console.log('\n✓ Shared first-load JS within budget.');
