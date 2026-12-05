/* Access codes: payload.signature, both base64url. Payload = {r: role, n: nonce}. Signature = HMAC-SHA256(salt, payload).
   Client-side only: the salt is visible to anyone who reads this file. Not server security. */
(function (root) {
  'use strict';

  var SALT = 'guideline'; // set your salt here AND type the same salt in tools/gen-code.html

  function b64url(bytes) {
    var s = '';
    bytes.forEach(function (b) { s += String.fromCharCode(b); });
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64url(str) {
    var s = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(s, function (c) { return c.charCodeAt(0); });
  }
  function enc(text) { return new TextEncoder().encode(text); }
  function hmacKey(salt) {
    return crypto.subtle.importKey('raw', enc(salt), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  }

  // Creates a code for 'coach' or 'athlete'. Optional display name. Each call gives a new random nonce.
  // The name is encoded, not encrypted: anyone who decodes the payload can read it.
  async function makeCode(role, salt, name) {
    var nonce = b64url(crypto.getRandomValues(new Uint8Array(9)));
    var payload = b64url(enc(JSON.stringify({ r: role, n: nonce, u: String(name || '').trim().slice(0, 40) })));
    var sig = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(salt || SALT), enc(payload)));
    return payload + '.' + b64url(sig);
  }

  // Returns {role: 'coach'|'athlete', name: string} or null. Signature is checked before the payload is read.
  async function readCode(code, salt) {
    var parts = String(code || '').trim().split('.');
    if (parts.length !== 2) return null;
    try {
      var ok = await crypto.subtle.verify('HMAC', await hmacKey(salt || SALT), unb64url(parts[1]), enc(parts[0]));
      if (!ok) return null;
      var body = JSON.parse(new TextDecoder().decode(unb64url(parts[0])));
      if (body.r !== 'coach' && body.r !== 'athlete') return null;
      return { role: body.r, name: typeof body.u === 'string' ? body.u : '' };
    } catch (e) {
      return null;
    }
  }

  async function roleForCode(code, salt) {
    var info = await readCode(code, salt);
    return info ? info.role : null;
  }

  var api = { makeCode: makeCode, readCode: readCode, roleForCode: roleForCode };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.StrengthAccess = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
