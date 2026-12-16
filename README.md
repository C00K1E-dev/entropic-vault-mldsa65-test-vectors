# Entropic Vault: ML-DSA-65 test vectors and results

Test vectors for checking an ML-DSA-65 (FIPS 204, empty context) verifier, such as the precompile proposed in EIP-8355, and the results of running them on December 15 and 16, 2026. They come from the work on the SmartSentinels quantum-safe account and Entropic Vault, proposed for Celo: https://forum.celo.org/t/14432

Unaudited research, testnet only.

## Vectors

`mldsa65-empty-context.json` has 283 cases: 89 valid and 194 invalid.

| Source | Cases |
|---|---|
| Wycheproof, ML-DSA-65 verify | 203 |
| NIST ACVP-Server, ML-DSA sigVer (an invalid case) | 1 |
| Our own edge cases: malformed and unordered hints, out-of-range values, wrong lengths, altered keys, signatures made with a context string | 79 |

Each case has `id`, `publicKey` (standard FIPS 204 key), `message`, `signature` and `valid` (the expected answer). Some cases use wrong lengths on purpose. The 12 valid signatures among our own cases were made with the noble library. Some inputs are repeated, so there are 276 different inputs.

Only one NIST case fits, because the others use a context string, pre-hashing or the internal interface, which the precompile proposals do not support.

### Signatures made with a context string

Our first test account signed with a FIPS 204 context string by mistake. The precompile proposals support only the empty context, so every verifier must reject such a signature. These cases catch that bug if it returns. Each rejected case has a valid twin: the same key and message, signed with the empty context.

| Rejected case | Context used to sign | Valid twin |
|---|---|---|
| `edge-signed-with-fips204-context` | `entropic-vault/pq-account/v1`, the original bug | `edge-context-pair-empty` |
| `edge-context-v1-label` | `entropic-vault/pq-account/v1` | `edge-valid` |
| `edge-context-domain-label` | `entropic-vault/pq-account/v2:` | `edge-valid` |
| `edge-context-one-zero-byte` | one zero byte | `edge-valid` |
| `edge-context-255-bytes` | 255 bytes, the longest allowed | `edge-valid` |
| `edge-context-domain-moved-out-of-message` | our message prefix, signed as a context instead | `edge-valid` |

As a control, the ZKNox verifier and noble accept each of these signatures when they are given its context, so only the context is wrong.

### Expanded keys

`mldsa65-expanded-keys.json` has 6 cases for the wallet. The ZKNox verifier takes an expanded key (38,112 bytes) and cannot tell whose key it is. Before deploying one, a wallet must re-derive it from the standard public key and compare. Each case has `publicKey`, `expandedKey` and `matches`. Two match. Two contain a valid expanded key that belongs to a different key, and two have one changed bit.

For EIP-8355 (commit 54e1f09), call the precompile with `publicKey || signature || message`. Expect 1 for valid and 0 for invalid.

## How to run

With Node.js 20.19 or newer:

```
git clone https://github.com/C00K1E-dev/entropic-vault-mldsa65-test-vectors
cd entropic-vault-mldsa65-test-vectors
npm install
npm run check
```

This checks all 283 cases against the public noble library. Expected output:

```
283 cases checked, 283 correct, 0 wrong
```

To check the expanded keys, with a separate implementation of the key expansion:

```
npm run check:keys
```

To run the same cases against the live ML-DSA-65 precompile on Radius mainnet, which follows draft EIP-8355 (no wallet and no transaction needed, about 90 seconds):

```
npm run check:radius
```

For another chain, set `RPC_URL` and `PRECOMPILE`. To test any other verifier, replace the body of `verify()` in `check.mjs` with a call to it.

These scripts do not rerun the ZKNox comparison or the 10,000 random and mutated cases. Those ran in our contract project, which is not public yet, so for them this page only gives a summary.

## Results

All 283 cases gave the expected answer on each of these:

| Verifier | Cases | Wrong answers |
|---|---|---|
| ZKNox Solidity verifier (ETHDILITHIUM, branch mldsa65-calldata, commit ccdc874) | 283 | 0 |
| noble library (@noble/post-quantum 0.7.1) | 283 | 0 |
| Live precompile on Radius mainnet (`0x955A26C0040dCE3bab432D7BA987aEE9db98a4DA`), December 16, 2026 | 283 | 0 |

The raw Radius answers are in `results-radius-mainnet.json`.

ZKNox and noble were also compared on 10,000 random and mutated cases (956 valid, 9,044 invalid), with 0 disagreements. These are generated signatures, most of them broken on purpose, to check that the verifiers also agree on unexpected input. They were not run on Radius.

## Gas

Measured on a local fork of Celo Sepolia, sending 0.001 CELO to an address that already holds some. The token transfer goes through CELO's ERC-20 contract.

| | Solidity verifier | Draft EIP-8355 price |
|---|---|---|
| CELO transfer | 1,391,298 | 172,519 |
| ERC-20 token transfer | 1,404,164 | 175,586 |
| validateUserOp (CELO transfer) | 1,266,319 | 47,432 |
| ML-DSA-65 check (CELO transfer) | 1,192,961 | 14,482 |
| Storing the public key, once | 8,664,451 | 506,433 |

On Celo Sepolia itself, with the Solidity verifier, Pimlico's public bundler included a [CELO transfer](https://celo-sepolia.blockscout.com/tx/0x87916e49b98adeeb266ac13e31495f37c79daf364c5d7c5d5530673ce2da891e) at 1,398,725 gas and a [token transfer](https://celo-sepolia.blockscout.com/tx/0x249a5c4c476facf6bb99bfb3324eba48955b74c2671428d66944122b7f8e53ac) at 1,402,007 gas, after the verification gas limit was set by hand (see below). It rejected account creation without giving a reason. It refused an operation with a wrong ML-DSA signature.

### Gas limits used

| | Verification gas limit | Call gas limit | Pre-verification gas |
|---|---|---|---|
| CELO transfer, Pimlico, included | 1,500,000 | 100,000 | 116,803 |
| Token transfer, Pimlico, included | 1,500,000 | 100,000 | 117,678 |

Pimlico's own estimate of the verification gas was 41,810 for both transfers (101,136 for the first transfer of a new account). `validateUserOp` really needs about 1,266,000. Estimates use a placeholder signature, and the account stops early on a wrong ECDSA signature, so the ML-DSA-65 check is never counted.

Our own bundler requires at least 1,500,000 for an existing account and 7,000,000 for an operation that also creates one. It accepts up to 10,000,000. It is tested locally only and not deployed yet. These limits are for the Solidity verifier and will drop with a precompile.

## Limits

- Celo has no ML-DSA precompile yet. The gas figures at the EIP-8355 price use a test contract that charges the draft price and does not check the signature. The EIP says its prices are provisional.
- The ZKNox verifier received keys expanded off-chain by our own code, so that comparison covers the verifier together with our expansion code. A public key of the wrong length cannot be expanded, so in those few cases the ZKNox verifier was tested with an unusable key.
- The ZKNox verifier takes an expanded key computed off-chain. The verifier accepts a specially crafted expansion with a signature made without the owner's ML-DSA key, so a wallet must recompute the expansion itself before anyone funds an account. A precompile that takes the standard key does not have this gap.

## Credits

- Wycheproof vectors: https://github.com/C2SP/wycheproof, Apache License 2.0 (see `LICENSE-wycheproof.txt`). Converted to the format above.
- NIST vectors: https://github.com/usnistgov/ACVP-Server. Converted to the format above.
