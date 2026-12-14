import { finishSsoLogin, ssoConfigured } from '../../_sso.js';
import { createSsoAdminCookie } from '../../_sso_session.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!ssoConfigured(env)) {
    return Response.redirect(new URL('/?sso_error=sso_not_configured', request.url), 302);
  }

  const result = await finishSsoLogin(env, request);
  if (!result.ok) {
    const headers = new Headers({
      Location: `/?sso_error=${encodeURIComponent(result.error)}`,
    });
    for (const cookie of result.setCookies) headers.append('Set-Cookie', cookie);
    return new Response(null, { status: 302, headers });
  }

  const adminCookie = await createSsoAdminCookie(
    request,
    env,
    result.user.email || result.user.sub,
    result.sessionExpiresAt,
  );
  const headers = new Headers({ Location: result.returnTo || '/' });
  headers.append('Set-Cookie', adminCookie);
  for (const cookie of result.setCookies) headers.append('Set-Cookie', cookie);
  return new Response(null, { status: 303, headers });
}
