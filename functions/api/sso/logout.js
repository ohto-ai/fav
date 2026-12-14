import { clearSsoAdminCookie } from '../../_sso_session.js';

export async function onRequestPost(context) {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  headers.append('Set-Cookie', clearSsoAdminCookie(context.request));
  return new Response(JSON.stringify({ success: true }), { status: 200, headers });
}
