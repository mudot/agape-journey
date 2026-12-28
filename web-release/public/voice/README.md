# Tiny-Voca PT-BR — local browser distribution

Original Tiny-Voca PT-BR: SemFence (Gustavo Toledo), https://github.com/SemFence/tiny-voca-ptbr.
Model and phonemizer runtime fetched from the official static demo at
https://huggingface.co/spaces/semfence/tiny-voca-ptbr-demo/tree/a456470df5589478e3fb3f1973457771f4c056bd.
The model weights are CC BY 4.0 (SemFence / Gustavo Toledo), https://huggingface.co/semfence/tiny-voca-ptbr.
Code is Apache-2.0; see LICENSE and NOTICE. Tiny-Voca original (Muhammed Nazeem) is Apache-2.0.
Dizione PT-BR JS uses a modified MFA lexicon, CC BY 4.0; see assets/dizione/NOTICE and assets/dizione/data/LICENSE.mfa-dictionary.md.
ONNX Runtime Web 1.22.0 (Microsoft, MIT) is bundled in ort/; see ort/LICENSE and ort/ThirdPartyNotices.txt.

Ágape modifications: same-origin pinned static assets, queued inference and cancellable utterance streaming in a browser worker. Model text and narration never go to a speech API.
- Original ONNX is unchanged (SHA-256 `0ac1ffc83e508973513182ed79d4626556e35bcffcccd99ee066dde6d2c77e5b`). The 17,670,307-byte transport package rearranges each 256 KiB block into four byte planes and compresses it with gzip; `model-pack.mjs` restores the exact 21,370,200 bytes using streaming decompression. Browsers without DecompressionStream use the original ONNX.
- The mobile/low-memory route uses the official ONNX Runtime Web 1.22.0 WASM-only build (11,210,254-byte WASM instead of 21,872,216-byte JSEP). Capable desktop browsers use WebGPU with WASM fallback. Runtime, dictionary and weights load in parallel. The first actual utterance starts inference, with no throwaway speech warm-up.
- Cache Storage retains model, phonemizer data and runtime. A previous v26 cached raw model still works. The reader prewarms only for returning audio listeners with heavy assets already cached, subject to memory, visibility and data-saving checks. No speculative model download for new readers. Browser cache eviction is possible.
- Three utterances maximum in flight, two scheduled against the native audio clock. A tiny in-memory first-utterance replay cache is not stored on disk; idle worker releases memory. No inference cost or telemetry. Hosting data transfer remains subject to plan limits.
- `node scripts/tests/tiny-voca.mjs` checks exact restoration, rejects a truncated package, runs both voices on the WASM-only and JSEP WASM runtimes, and validates audio duration and numeric signal.
