/** Passwords and passkeys, the browser's side. Used by the login page and by Settings. */
const un64 = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const b64 = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function send(path, body) {
  let response;
  try {
    response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MH': '1' }, body: JSON.stringify(body || {}), cache: 'no-store' });
  } catch { throw new Error('No internet right now. Please check your connection and try again.'); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: response.status, data });
  return data;
}

/** Turns the password into a key. The password itself never leaves this device. */
export async function passwordKey(password, { salt, rounds }) {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: rounds }, base, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const hasPasskeys = Boolean(window.PublicKeyCredential && navigator.credentials);
const stopped = (error) => new Error(error.name === 'InvalidStateError' ? 'This device already has a passkey here.' : 'The passkey was not used. You can try again.');
const list = (keys = []) => keys.map((k) => ({ ...k, id: un64(k.id) }));

/** Asks the phone or computer for its fingerprint, face or screen lock, and returns the answer for the server. */
export async function usePasskey(options) {
  const found = await navigator.credentials.get({ publicKey: { ...options, challenge: un64(options.challenge), allowCredentials: list(options.allowCredentials) } }).catch((error) => { throw stopped(error); });
  const r = found.response;
  return {
    id: found.id, rawId: b64(found.rawId), type: found.type, clientExtensionResults: found.getClientExtensionResults(), authenticatorAttachment: found.authenticatorAttachment || undefined,
    response: { authenticatorData: b64(r.authenticatorData), clientDataJSON: b64(r.clientDataJSON), signature: b64(r.signature), userHandle: r.userHandle ? b64(r.userHandle) : undefined },
  };
}
export async function makePasskey(options) {
  const made = await navigator.credentials.create({ publicKey: { ...options, challenge: un64(options.challenge), user: { ...options.user, id: un64(options.user.id) }, excludeCredentials: list(options.excludeCredentials) } }).catch((error) => { throw stopped(error); });
  const r = made.response;
  return {
    id: made.id, rawId: b64(made.rawId), type: made.type, clientExtensionResults: made.getClientExtensionResults(), authenticatorAttachment: made.authenticatorAttachment || undefined,
    response: { attestationObject: b64(r.attestationObject), clientDataJSON: b64(r.clientDataJSON), transports: r.getTransports?.() || [] },
  };
}
