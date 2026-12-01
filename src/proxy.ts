import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { adminRedirect } from '@/server/auth/proxy-rules';

/** Refreshes the owner's session once per /admin navigation and keeps signed-out visitors out. */
export async function proxy(request: NextRequest) {
  const forwarded = new Headers(request.headers);
  forwarded.set('x-admin-path', request.nextUrl.pathname); // lets requireOwner() return here after sign-in
  let response = NextResponse.next({ request: { headers: forwarded } });

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet, headers) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request: { headers: forwarded } });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
        for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, v);
      },
    },
  });
  const { data } = await supabase.auth.getClaims();

  const target = adminRedirect(request.nextUrl.pathname, Boolean(data?.claims?.sub));
  if (target) {
    const redirect = NextResponse.redirect(new URL(target, request.url));
    for (const c of response.cookies.getAll()) redirect.cookies.set(c);
    return redirect;
  }
  return response;
}

export const config = { matcher: ['/admin/:path*'] };
