# TransferChain Random — developer guide

**Version:** 1.0.0. **Purpose:** generate the requested number of bytes from the
operating system's cryptographic randomness source. The caller defines password,
IV or salt policy; this plugin is only a secure byte-generation primitive.

Installation and usage: [README](README.md).

## Source map

| File                               | Responsibility                                  |
| ---------------------------------- | ----------------------------------------------- |
| [plugin.xml](plugin.xml)           | Random service / CryptoKit.Random global        |
| [www/Random.js](www/Random.js)     | Promise and ArrayBuffer → Uint8Array conversion |
| [Android](src/android/Random.java) | length validation, SecureRandom, callback       |
| [iOS](src/ios/Random.swift)        | length validation, SecRandomCopyBytes           |

## API contract

```js
const bytes = await CryptoKit.Random.randomBytes(32)
try {
  await consumeBytes(bytes)
} finally {
  bytes.fill(0)
}
```

The example runs after deviceready. Inputs and consumer functions are supplied
by the caller; owned secret buffers are cleared when the operation finishes.
Details: [API](docs/API.md).

Call after deviceready. For direct consumers of the Cordova package, the
equivalent API is window.CryptoKit.Random.randomBytes(length).

| Field                               | Contract                                                    |
| ----------------------------------- | ----------------------------------------------------------- |
| length                              | Required integer number; 1–1,048,576 bytes                  |
| Result                              | Promise<Uint8Array>; exactly length bytes                   |
| Empty/negative/fractional/NaN value | INVALID_ARGUMENT                                            |
| Native source failure               | OPERATION_FAILED; RESOURCE_LIMIT for insufficient resources |

length is neither a bit count nor a character count. A value of 32 produces 32
bytes. Successful results are Uint8Array; no string/Base64 result is produced.

## How the operation proceeds

1. www/Random.js sends [{ length }] to the randomBytes action.
2. Android runs the work on cordova.getThreadPool(). iOS uses Cordova's
   background execution mechanism.
3. Native code allocates the output buffer after integer and bounds checks.
4. Android uses unseeded SecureRandom; iOS uses SecRandomCopyBytes.
5. Cordova completes the binary callback; JS returns Uint8Array.

The OS CSPRNG approach in the Secure Storage reference is preserved. There is no
additional file layer opening /dev/urandom directly, Math.random or timestamp
seed. Failure of the OS source never falls back to a weaker generator.

## Points to preserve during development

The upper bound limits WebView/native allocations. Before increasing it, measure
the total memory impact of many concurrent requests. A bounded individual
request does not imply a global memory quota.

Do not add a separate Base64 conversion in JS. Do not expose Cordova's internal
transport through the application API. Do not treat bytes as text; a character
encoder is not a random-byte transport mechanism.

Native work runs in the background. The caller manages concurrent requests and
the total memory budget; the plugin does not provide a JS work queue.

## Tests and change example

For a new length limit, update [bridge](tests/js/bridge.test.js) and
[native tests](tests/native/RandomTests.java) together. Platform harness
requirements: [TESTING](docs/TESTING.md).

Cases to verify: length 1 and the maximum, zero/negative/fractional values,
correct Uint8Array length and native scheduling failure. Two different outputs
alone do not prove CSPRNG security; preserve the generating OS API.
