# Owner account

## Create the owner (once)
1. In the project folder, run `pnpm owner:create`.
2. Enter the owner's email, the name to show in the dashboard, and a password of at least 10 characters. The password stays hidden as you type.
3. Sign in at `/admin/login`.

There is exactly one owner account (FR-22). The script refuses to create a second one.

## Forgotten password
Use **Forgot password?** on the sign-in page. The email link opens `/admin/reset`, where the owner sets a new password.

For the email to be delivered, Supabase must send it through Resend:
1. In the Resend dashboard, verify the sending domain and create an SMTP password (API key).
2. In Supabase, go to **Authentication → Emails → SMTP Settings** and enable custom SMTP:
   - host `smtp.resend.com`
   - port `465`
   - user `resend`
   - password: the Resend API key
   - sender: an address on the verified domain
3. In Supabase, go to **Authentication → URL Configuration** and add `https://<site>/admin/reset` to the redirect URLs.
4. In the "Reset password" email template, make the link `{{ .SiteURL }}/admin/reset?token_hash={{ .TokenHash }}`.

## Recommended Supabase Auth settings
- **Leaked password protection:** turn it on under **Authentication → Policies**. It rejects passwords that appear in known data breaches.
- Two-factor sign-in (TOTP) comes in phase 6.
