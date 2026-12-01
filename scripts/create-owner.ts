// Creates the kitchen owner's sign-in (plan D1). Run it yourself: `pnpm owner:create`.
// It asks for email, name and password in this terminal; the password is never echoed or logged.
import { createClient } from '@supabase/supabase-js';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (in .env.local / .env).');

let muted = false;
const out = new Writable({
  write(chunk, _enc, cb) {
    if (!muted) process.stdout.write(chunk);
    cb();
  },
});
const rl = createInterface({ input: process.stdin, output: out, terminal: true });
const ask = (q: string, hidden = false) =>
  new Promise<string>((resolve) => {
    process.stdout.write(q);
    muted = hidden;
    rl.question('', (a) => {
      muted = false;
      if (hidden) process.stdout.write('\n');
      resolve(a.trim());
    });
  });

const email = await ask('Owner email: ');
const name = await ask('Owner name (shown in the dashboard): ');
const password = await ask('Password (at least 10 characters, hidden): ', true);
const again = await ask('Password again: ', true);
rl.close();
if (password.length < 10) throw new Error('Password must be at least 10 characters.');
if (password !== again) throw new Error('Passwords did not match.');

const db = createClient(url, key, { auth: { persistSession: false } });
const { data: existing } = await db.from('admins').select('user_id').eq('role', 'owner').maybeSingle();
if (existing) throw new Error('An owner account already exists. Use "Forgot password?" on the sign-in page instead.');
const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
if (error || !data.user) throw new Error(`Could not create the sign-in: ${error?.message}`);
const { error: adminError } = await db.from('admins').insert({ user_id: data.user.id, name, role: 'owner' });
if (adminError) {
  await db.auth.admin.deleteUser(data.user.id);
  throw new Error(`Could not register the owner: ${adminError.message}`);
}
console.log(`Owner ${name} <${email}> created. Sign in at /admin/login.`);
