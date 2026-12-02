// — Passkeys (WebAuthn: Face ID, Touch ID, a phone's fingerprint, Windows Hello) —
// Registration with 'none' attestation and login, verified with WebCrypto alone. Keys: ES256
// (every Apple, Android and most Windows authenticators) and RS256 (some Windows Hello).

function cborDecode(bytes) {
  let pos = 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  function size(ai) {
    let v;
    if (ai < 24) return ai;
    if (ai === 24) {
      v = view.getUint8(pos);
      pos += 1;
      return v;
    }
    if (ai === 25) {
      v = view.getUint16(pos);
      pos += 2;
      return v;
    }
    if (ai === 26) {
      v = view.getUint32(pos);
      pos += 4;
      return v;
    }
    if (ai === 27) {
      v = view.getUint32(pos) * 4294967296 + view.getUint32(pos + 4);
      pos += 8;
      return v;
    }
    throw new Error('cbor: indefinite length');
  }
  function item() {
    const b = view.getUint8(pos++);
    const mt = b >> 5;
    const ai = b & 31;
    if (mt === 7) {
      if (ai === 20) return false;
      if (ai === 21) return true;
      if (ai === 22 || ai === 23) return null;
      throw new Error('cbor: unsupported simple value');
    }
    const n = size(ai);
    if (mt === 0) return n;
    if (mt === 1) return -1 - n;
    if (mt === 2) {
      const v = bytes.slice(pos, pos + n);
      pos += n;
      return v;
    }
    if (mt === 3) {
      const t = dec.decode(bytes.subarray(pos, pos + n));
      pos += n;
      return t;
    }
    if (mt === 4) {
      const a = [];
      for (let i = 0; i < n; i++) a.push(item());
      return a;
    }
    if (mt === 5) {
      const m = new Map();
      for (let i = 0; i < n; i++) {
        const k = item();
        m.set(k, item());
      }
      return m;
    }
    if (mt === 6) return item();
    throw new Error('cbor: unsupported type');
  }
  return { value: item(), end: pos };
}

// authenticatorData: rpIdHash (32) | flags (1) | signCount (4) | [aaguid (16) | idLen (2) | id | COSE key]
function parseAuthData(ad) {
  if (!ad || ad.length < 37) throw new Error('authenticator data too short');
  const dv = new DataView(ad.buffer, ad.byteOffset, ad.byteLength);
  const out = { rpIdHash: ad.slice(0, 32), flags: ad[32], counter: dv.getUint32(33) };
  if (out.flags & 0x40) {
    const idLen = dv.getUint16(53);
    out.credId = ad.slice(55, 55 + idLen);
    out.cose = cborDecode(ad.subarray(55 + idLen)).value;
  }
  return out;
}

function coseToJwk(m) {
  if (!(m instanceof Map)) throw new Error('bad key');
  const kty = m.get(1);
  const alg = m.get(3);
  if (kty === 2 && alg === -7 && m.get(-1) === 1) {
    return { alg: -7, jwk: { kty: 'EC', crv: 'P-256', x: toB64u(m.get(-2)), y: toB64u(m.get(-3)), ext: true } };
  }
  if (kty === 3 && alg === -257) {
    return { alg: -257, jwk: { kty: 'RSA', n: toB64u(m.get(-1)), e: toB64u(m.get(-2)), alg: 'RS256', ext: true } };
  }
  throw new Error('unsupported passkey type');
}

async function importPasskey(alg, jwk) {
  if (alg === -7) return crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  if (alg === -257) return crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  throw new Error('unsupported passkey type');
}

// An ES256 WebAuthn signature is DER (SEQUENCE of two INTEGERs); WebCrypto wants r || s.
function derToRaw(der) {
  let p = 2;
  if (der[1] & 0x80) p = 2 + (der[1] & 0x7f);
  function part() {
    if (der[p++] !== 2) throw new Error('bad signature');
    const l = der[p++];
    let v = der.subarray(p, p + l);
    p += l;
    while (v.length > 32 && v[0] === 0) v = v.subarray(1);
    const o = new Uint8Array(32);
    o.set(v, 32 - v.length);
    return o;
  }
  const r = part();
  const s = part();
  return concatBytes(r, s);
}

async function verifyPasskey(alg, jwk, sig, data) {
  const k = await importPasskey(alg, jwk);
  if (alg === -7) return crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, derToRaw(sig), data);
  return crypto.subtle.verify('RSASSA-PKCS1-v1_5', k, sig, data);
}

// clientDataJSON must name the ceremony, carry our challenge and come from this site.
function checkClientData(bytes, type, challenge, origin) {
  let c;
  try {
    c = JSON.parse(dec.decode(bytes));
  } catch (e) {
    return 'bad client data';
  }
  if (c.type !== type) return 'wrong ceremony';
  if (c.challenge !== challenge) return 'challenge mismatch';
  if (c.origin !== origin) return 'wrong origin';
  return '';
}

// User presence (0x01) and user verification (0x04: Face ID, fingerprint or device PIN).
async function checkAuthData(ad, rpId) {
  if (!sameBytes(ad.rpIdHash, await sha256(rpId))) return 'wrong site';
  if (!(ad.flags & 0x01)) return 'no user presence';
  if (!(ad.flags & 0x04)) return 'no user verification';
  return '';
}
