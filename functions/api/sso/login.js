import { beginSsoLogin, ssoConfigured } from '../../_sso.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!ssoConfigured(env)) {
    return Response.redirect(new URL('/?sso_error=sso_not_configured', request.url), 302);
  }
  const returnTo = new URL(request.url).searchParams.get('return_to') || '/';
  return beginSsoLogin(env, request, returnTo, '/');
}
