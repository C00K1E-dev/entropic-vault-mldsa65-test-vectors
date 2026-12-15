# Entropic Vault: ML-DSA-65 test vectors and results

Test vectors for checking an ML-DSA-65 (FIPS 204, empty context) verifier, such as the precompile proposed in EIP-8355, and the results of running them on December 15, 2026. They come from the work on the SmartSentinels quantum-safe account and Entropic Vault, proposed for Celo: https://forum.celo.org/t/14432

Unaudited research, testnet only.

## Vectors

`mldsa65-empty-context.json` has 277 cases: 88 valid and 189 invalid.

| Source | Cases |
|---|---|
| Wycheproof, ML-DSA-65 verify | 203 |
| NIST ACVP-Server, ML-DSA sigVer | 1 |
| Our own edge cases: malformed and unordered hints, out-of-range values, wrong lengths, altered keys | 73 |

Each case has `id`, `publicKey` (standard FIPS 204 key), `message`, `signature` and `valid` (the expected answer). Some cases use wrong lengths on purpose.

Only one NIST case fits, because the others use a context string, pre-hashing or the internal interface, which the precompile proposals do not support.

For EIP-8355 (commit 54e1f09), call the precompile with `publicKey || signature || message`. Expect 1 for valid and 0 for invalid.

## How to run

With Node.js 20.19 or newer:

```
git clone https://github.com/C00K1E-dev/entropic-vault-mldsa65-test-vectors
cd entropic-vault-mldsa65-test-vectors
npm install
npm run check
```

This checks all 277 cases against the public noble library. Expected output:

```
277 cases checked, 277 correct, 0 wrong
```

To test another verifier, such as a precompile or a Solidity contract, replace the body of `verify()` in `check.mjs` with a call to it. It must return true for a valid signature and false for an invalid one.

This script does not rerun the ZKNox comparison or the 10,000 random cases. Those were run in our private contract project.

## Results

Three paths were compared: the ZKNox Solidity verifier (ETHDILITHIUM, branch mldsa65-calldata, commit ccdc874), the noble library, and an EIP-8355 adapter calling a stand-in for the precompile.

| Set | Cases | Disagreements |
|---|---|---|
| Known cases | 277 | 0 |
| Random and mutated cases | 10,000 (956 valid, 9,044 invalid) | 0 |

Every known case also matched its expected answer.

Random and mutated cases are generated signatures, most of them broken on purpose, to check that the verifiers also agree on unexpected input.

## Gas

Measured on a local fork of Celo Sepolia, sending CELO to an address that already holds some.

| | Solidity verifier | EIP-8355 price |
|---|---|---|
| Whole transfer | 1,403,520 | 180,642 |
| validateUserOp | 1,275,927 | 53,157 |
| ML-DSA-65 check | 1,196,844 | 14,482 |
| Storing the public key, once | 8,664,451 | 506,409 |

Public bundler (Pimlico, Celo Sepolia, Solidity verifier): two transfers included, at [1,464,101](https://celo-sepolia.blockscout.com/tx/0x47842f37b272b99fcbf684e12e335d52e1c804478e7fec27b2e59474e03c1da3) and [1,394,949](https://celo-sepolia.blockscout.com/tx/0x53363ef9321f36f52a8926aec78960a90e17462b6aa8b18bcb1d63721e14b03f) gas. Account creation was rejected without a reason. An operation with a wrong ML-DSA signature was refused.

## Limits

- No chain has the precompile yet. In the comparison, the stand-in uses noble for the cryptography, so the independent comparison is ZKNox against noble. In the gas test, the stand-in only charges the price and checks nothing.
- The ZKNox verifier takes an expanded key computed off-chain. It accepts a specially crafted expansion with a signature made without the owner's ML-DSA key, so a wallet must recompute the expansion itself before anyone funds an account. A precompile that takes the standard key does not have this gap.

## Credits

- Wycheproof vectors: https://github.com/C2SP/wycheproof, Apache License 2.0. Converted to the format above.
- NIST vectors: https://github.com/usnistgov/ACVP-Server. Converted to the format above.
