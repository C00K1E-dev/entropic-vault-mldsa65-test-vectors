// Runs every test case against the live ML-DSA-65 precompile on Radius mainnet.
// Read-only eth_call requests: no wallet, no transaction, no cost. Needs Node.js 20 or newer and no packages.
// To test another chain's EIP-8355 precompile: RPC_URL=... PRECOMPILE=0x... node check-radius.mjs
import { readFileSync } from 'node:fs';

const RPC_URL = process.env.RPC_URL ?? 'https://rpc.radiustech.xyz';
const PRECOMPILE = process.env.PRECOMPILE ?? '0x955A26C0040dCE3bab432D7BA987aEE9db98a4DA';
const VALID = `0x${'0'.repeat(63)}1`;
const INVALID = `0x${'0'.repeat(64)}`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function call(data) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(RPC_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: PRECOMPILE, data }, 'latest'] }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = await response.json();
      return body.result ?? `error: ${body.error?.message}`;
    } catch (error) {
      if (attempt === 6) throw error;
      await sleep(attempt * 2000);
    }
  }
}

const { vectors } = JSON.parse(readFileSync(new URL('./mldsa65-empty-context.json', import.meta.url), 'utf8'));
let wrong = 0;
for (const v of vectors) {
  const output = await call(v.publicKey + v.signature.slice(2) + v.message.slice(2));
  if (output !== (v.valid ? VALID : INVALID)) {
    wrong++;
    console.log(`MISMATCH ${v.id}: expected ${v.valid ? 1 : 0}, got ${output}`);
  }
  await sleep(100);
}
console.log(`${vectors.length} cases checked on ${PRECOMPILE}, ${vectors.length - wrong} correct, ${wrong} wrong`);
process.exit(wrong ? 1 : 0);
