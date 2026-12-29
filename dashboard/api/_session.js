/**
 * Who is signed in, for an endpoint that must know (api/valuation-inputs.js).
 * Vercel does not route files whose name starts with "_", so this is not an endpoint.
 *
 * dashboard/middleware.js signs people in and seals their e-mail in the ed_session
 * cookie; this reads that cookie by the same rules (its unseal, isAllowed and
 * readConfig). The middleware is an ES module and the functions here are CommonJS,
 * so this is a copy: tests/test_valuation_inputs_api.py seals cookies with the
 * middleware's own code and checks that both accept and refuse the same ones.
 */

const crypto = require('crypto');

const SESSION_COOKIE = 'ed_session';
const MAX_COOKIE = 4096;

function cookieValue(header, name) {
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

function isAllowed(email, domain) {
  if (typeof email !== 'string') return false;
  const at = email.lastIndexOf('@');
  return at > 0 && email.indexOf('@') === at && !/\s/.test(email) && email.slice(at + 1) === domain;
}

/**
 * The signed-in person's e-mail, or null: no cookie, forged, of another kind, expired,
 * another domain, or sign-in not switched on (nobody is known then, so nobody may write).
 */
function signedInEmail(req, env = process.env, nowS = Math.floor(Date.now() / 1000)) {
  const secret = String(env.AUTH_SESSION_SECRET || '');
  if (env.AUTH_REQUIRED !== '1' || secret.length < 32) return null;
  const token = cookieValue(req.headers && req.headers.cookie, SESSION_COOKIE);
  if (!token || token.length > MAX_COOKIE) return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts.every(p => /^[A-Za-z0-9_-]+$/.test(p))) return null;
  const want = crypto.createHmac('sha256', secret).update(parts[0]).digest();
  const got = Buffer.from(parts[1], 'base64url');
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return null;
  let s;
  try { s = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')); } catch (e) { return null; }
  if (!s || typeof s !== 'object' || s.p !== 's' || typeof s.exp !== 'number' || !(s.exp > nowS)) return null;
  const domain = String(env.AUTH_ALLOWED_DOMAIN || 'tuskinvest.com').trim().toLowerCase();
  return isAllowed(s.email, domain) ? s.email : null;
}

module.exports = { signedInEmail };
