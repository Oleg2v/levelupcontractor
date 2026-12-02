/**
 * Face ID / Touch ID / fingerprint sign-in (WebAuthn passkeys). The server sends options with
 * base64url strings; the browser wants ArrayBuffers, and answers with ArrayBuffers we send back
 * as base64url.
 */
import { api, type User } from './api';

const b64u = (buf: ArrayBuffer) => {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export const passkeysWork = () => typeof window.PublicKeyCredential === 'function' && !!navigator.credentials;

/** Short device label for the team list ("iPhone", "Mac", "Android phone"…). */
export function deviceName() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'Android phone' : 'Android tablet';
  if (/Macintosh/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows PC';
  return 'Computer';
}

function friendly(e: unknown): Error {
  const name = (e as DOMException)?.name;
  if (name === 'NotAllowedError' || name === 'AbortError') return new Error('Cancelled. Tap the button to try again.');
  if (name === 'InvalidStateError') return new Error('This device already has a passkey here. Use “Sign in”.');
  if (name === 'SecurityError') return new Error('Passkeys only work on the live site address.');
  return e instanceof Error ? e : new Error('Something went wrong. Try again.');
}

export async function register(token: string): Promise<User> {
  const { challengeId, publicKey: o } = await api.registerStart(token);
  let cred: PublicKeyCredential;
  try {
    cred = (await navigator.credentials.create({
      publicKey: {
        ...o,
        challenge: unb64u(o.challenge),
        user: { ...o.user, id: unb64u(o.user.id) },
        excludeCredentials: (o.excludeCredentials || []).map((c: { id: string; type: 'public-key' }) => ({ ...c, id: unb64u(c.id) })),
      },
    })) as PublicKeyCredential;
  } catch (e) {
    throw friendly(e);
  }
  const r = cred.response as AuthenticatorAttestationResponse;
  const { user } = await api.registerFinish({
    challengeId,
    device: deviceName(),
    credential: {
      id: cred.id,
      rawId: b64u(cred.rawId),
      type: cred.type,
      response: { clientDataJSON: b64u(r.clientDataJSON), attestationObject: b64u(r.attestationObject) },
    },
  });
  return user;
}

export async function signIn(): Promise<User> {
  const { challengeId, publicKey: o } = await api.loginStart();
  let cred: PublicKeyCredential;
  try {
    cred = (await navigator.credentials.get({ publicKey: { ...o, challenge: unb64u(o.challenge) } })) as PublicKeyCredential;
  } catch (e) {
    throw friendly(e);
  }
  const r = cred.response as AuthenticatorAssertionResponse;
  const { user } = await api.loginFinish({
    challengeId,
    credential: {
      id: cred.id,
      rawId: b64u(cred.rawId),
      type: cred.type,
      response: {
        clientDataJSON: b64u(r.clientDataJSON),
        authenticatorData: b64u(r.authenticatorData),
        signature: b64u(r.signature),
      },
    },
  });
  return user;
}
