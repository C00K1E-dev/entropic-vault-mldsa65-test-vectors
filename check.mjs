// Checks every test case against the public noble library.
// To test another verifier, replace the body of verify() with a call to it.
import { readFileSync } from 'node:fs';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';

const bytes = (hex) => Uint8Array.from(Buffer.from(hex.slice(2), 'hex'));

function verify(publicKey, message, signature) {
  // A wrong key or signature length is an invalid signature, not an error.
  if (publicKey.length !== 1952 || signature.length !== 3309) return false;
  return ml_dsa65.verify(signature, message, publicKey);
}

const { vectors } = JSON.parse(readFileSync(new URL('./mldsa65-empty-context.json', import.meta.url), 'utf8'));
let wrong = 0;
for (const v of vectors) {
  const answer = verify(bytes(v.publicKey), bytes(v.message), bytes(v.signature));
  if (answer !== v.valid) {
    wrong++;
    console.log(`MISMATCH ${v.id}: expected ${v.valid}, got ${answer}`);
  }
}
console.log(`${vectors.length} cases checked, ${vectors.length - wrong} correct, ${wrong} wrong`);
process.exit(wrong ? 1 : 0);
