// Wallet-side check: does an expanded key belong to the standard public key?
// Re-derives the expanded key (ZKNox layout, 38,112 bytes) from the 1,952-byte FIPS 204 key and compares every byte.
// A verifier contract that takes an expanded key cannot tell whose key it is, so a wallet must do this before deploying it.
import { readFileSync } from 'node:fs';
import { shake128, shake256 } from '@noble/hashes/sha3.js';

const Q = 8380417;
const [K, L, N] = [6, 5, 256];
const bytes = (hex) => Uint8Array.from(Buffer.from(hex.slice(2), 'hex'));
const mul = (a, b) => (a * b) % Q; // Q * Q < 2^53, so this is exact
const pow = (a, e) => { let r = 1; for (; e; e >>= 1, a = mul(a, a)) if (e & 1) r = mul(r, a); return r; };
const bitrev8 = (n) => { let r = 0; for (let i = 0; i < 8; i++) r |= ((n >> i) & 1) << (7 - i); return r; };
const ZETAS = Array.from({ length: N }, (_, k) => pow(1753, bitrev8(k)));

// FIPS 204 Algorithm 30: one polynomial of the matrix A, row i, column j
function matrixPoly(rho, i, j) {
  const xof = shake128.create().update(Uint8Array.from([...rho, j, i]));
  const out = [];
  while (out.length < N) {
    const [a, b, c] = xof.xof(3);
    const t = a | (b << 8) | ((c & 0x7f) << 16);
    if (t < Q) out.push(t);
  }
  return out;
}

// FIPS 204 Algorithm 41
function ntt(poly) {
  const w = [...poly];
  let m = 0;
  for (let len = 128; len >= 1; len >>= 1) {
    for (let start = 0; start < N; start += 2 * len) {
      const z = ZETAS[++m];
      for (let j = start; j < start + len; j++) {
        const t = mul(z, w[j + len]);
        w[j + len] = (w[j] - t + Q) % Q;
        w[j] = (w[j] + t) % Q;
      }
    }
  }
  return w;
}

export function expand(publicKey) {
  if (publicKey.length !== 1952) throw new Error('a standard ML-DSA-65 public key has 1,952 bytes');
  const rho = publicKey.slice(0, 32);
  const out = new Uint8Array(36 * 33 * 32 + 96);
  const view = new DataView(out.buffer);
  let at = 0;
  // each polynomial: a length word (32), then 32 words of eight 32-bit coefficients, the first in the lowest bits
  const put = (poly) => {
    view.setUint32(at + 28, 32);
    poly.forEach((c, n) => view.setUint32(at + 32 * (1 + (n >> 3)) + 28 - 4 * (n & 7), c));
    at += 33 * 32;
  };
  for (let i = 0; i < K; i++) for (let j = 0; j < L; j++) put(matrixPoly(rho, i, j));
  for (let i = 0; i < K; i++) {
    const t1 = Array.from({ length: N }, (_, c) => {
      const bit = 10 * c;
      const p = 32 + 320 * i + (bit >> 3);
      return ((publicKey[p] | (publicKey[p + 1] << 8)) >> (bit & 7)) & 0x3ff;
    });
    put(ntt(t1.map((x) => mul(x, 8192))));
  }
  view.setUint32(at + 28, 64);
  out.set(shake256(publicKey, { dkLen: 64 }), at + 32);
  return out;
}

export function belongsTo(publicKey, expandedKey) {
  const own = expand(publicKey);
  return own.length === expandedKey.length && own.every((b, i) => b === expandedKey[i]);
}

const { cases } = JSON.parse(readFileSync(new URL('./mldsa65-expanded-keys.json', import.meta.url), 'utf8'));
let wrong = 0;
for (const c of cases) {
  const answer = belongsTo(bytes(c.publicKey), bytes(c.expandedKey));
  if (answer !== c.matches) {
    wrong++;
    console.log(`MISMATCH ${c.id}: expected ${c.matches}, got ${answer}`);
  }
}
console.log(`${cases.length} expanded keys checked, ${cases.length - wrong} correct, ${wrong} wrong`);
process.exit(wrong ? 1 : 0);
