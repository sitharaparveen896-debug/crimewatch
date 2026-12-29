import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign, type KeyObject } from "node:crypto";

/**
 * Web push without a library: message encryption (RFC 8291) and the VAPID
 * sender signature (RFC 8292). scripts/smoke-push.ts checks it against the
 * worked example in RFC 8291.
 */
export interface PushKeys {
  /** The browser's public key, base64url */
  p256dh: string;
  /** The browser's shared secret, base64url */
  auth: string;
}

const CURVE = "prime256v1";
const RECORD_SIZE = 4096;
const b64 = (s: string) => Buffer.from(s, "base64url");
const hkdf = (salt: Buffer, key: Buffer, info: Buffer | string, length: number) => Buffer.from(hkdfSync("sha256", key, salt, info, length));

/** `fixed` is only for checking the published example; real messages always use new random values. */
export function encryptPush(text: string, keys: PushKeys, fixed?: { salt: Buffer; privateKey: Buffer }): Buffer {
  const theirs = b64(keys.p256dh);
  const ecdh = createECDH(CURVE);
  if (fixed) ecdh.setPrivateKey(fixed.privateKey);
  else ecdh.generateKeys();
  const ours = ecdh.getPublicKey();
  const salt = fixed?.salt ?? randomBytes(16);
  const ikm = hkdf(b64(keys.auth), ecdh.computeSecret(theirs), Buffer.concat([Buffer.from("WebPush: info\0"), theirs, ours]), 32);
  const cipher = createCipheriv("aes-128-gcm", hkdf(salt, ikm, "Content-Encoding: aes128gcm\0", 16), hkdf(salt, ikm, "Content-Encoding: nonce\0", 12));
  const sealed = Buffer.concat([cipher.update(text, "utf8"), cipher.update(Buffer.from([2])), cipher.final(), cipher.getAuthTag()]);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(RECORD_SIZE);
  return Buffer.concat([salt, size, Buffer.from([ours.length]), ours, sealed]);
}

export interface VapidKey {
  publicKey: string;
  privateKey: KeyObject;
}

/** The same secret always gives the same key pair, so there is nothing extra to store. */
export function vapidKeyFrom(secret: string): VapidKey {
  const ecdh = createECDH(CURVE);
  for (let i = 0; ; i++) {
    const d = Buffer.from(hkdfSync("sha256", secret, "crimewatch", `web push sender key ${i}`, 32));
    try {
      ecdh.setPrivateKey(d);
    } catch {
      continue; // outside the curve's range: practically never happens
    }
    const pub = ecdh.getPublicKey();
    const jwk = { kty: "EC", crv: "P-256", d: d.toString("base64url"), x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33).toString("base64url") };
    return { publicKey: pub.toString("base64url"), privateKey: createPrivateKey({ key: jwk, format: "jwk" }) };
  }
}

export function vapidHeader(endpoint: string, key: VapidKey, subject: string): string {
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const body = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })}`;
  return `vapid t=${body}.${sign("sha256", Buffer.from(body), { key: key.privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url")}, k=${key.publicKey}`;
}

/** Push services of the browsers. The server only ever sends to these, whatever address a visitor submits. */
const SERVICES = [/^fcm\.googleapis\.com$/, /^([\w-]+\.)*push\.services\.mozilla\.com$/, /^([\w-]+\.)+notify\.windows\.com$/, /^([\w-]+\.)*push\.apple\.com$/];

export function isPushEndpoint(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.port && !u.username && !u.password && SERVICES.some((s) => s.test(u.hostname));
  } catch {
    return false;
  }
}

/** Checks the browser's keys, including that the public key is a real point on the curve. */
export function areValidKeys(keys: PushKeys): boolean {
  try {
    if (b64(keys.auth).length !== 16 || b64(keys.p256dh).length !== 65) return false;
    const ecdh = createECDH(CURVE);
    ecdh.generateKeys();
    ecdh.computeSecret(b64(keys.p256dh));
    return true;
  } catch {
    return false;
  }
}
