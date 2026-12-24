import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { it as test } from 'mocha'
import vm from 'node:vm'

function bridge(_slug, name, exec) {
  const filename = new URL(`../../www/${name}.js`, import.meta.url),
    module = { exports: {} }

  vm.runInNewContext(readFileSync(filename, 'utf8'), {
    module,
    ArrayBuffer,
    Uint8Array,
    require(id) {
      assert.equal(id, 'cordova/exec')
      return exec
    }
  })
  return module.exports
}

test('randomBytes forwards numeric length and returns a byte array', async () => {
  const native = new Uint8Array([0, 127, 128, 255]),
    random = bridge(
      'random',
      'Random',
      (success, _reject, service, action, args) => {
        assert.equal(service, 'Random')
        assert.equal(action, 'randomBytes')
        assert.equal(args[0].length, 4)
        success(native.buffer)
      }
    ),
    result = await random.randomBytes(4)

  assert.ok(result instanceof Uint8Array)
  assert.deepEqual(result, native)
})

test('native validation and provider errors reject without a fallback', async () => {
  for (const length of [0, -1, 1.5, 1048577, '16', undefined]) {
    const error = { name: 'ArgumentError', code: 'INVALID_ARGUMENT' }

    let calls = 0

    const random = bridge(
      'random',
      'Random',
      (_success, reject, _service, _action, args) => {
        calls++
        // Native owns the bounds; the bridge must not repair a bad length.
        assert.equal(args[0].length, length)
        reject(error)
      }
    )

    await assert.rejects(random.randomBytes(length), (actual) => {
      assert.equal(actual, error)
      return true
    })
    assert.equal(calls, 1)
  }
})

test('overlapping requests keep their own bytes', async () => {
  const pending = [],
    random = bridge('random', 'Random', (success) => pending.push(success)),
    first = random.randomBytes(2),
    second = random.randomBytes(2)

  pending[1](new Uint8Array([3, 4]).buffer)
  pending[0](new Uint8Array([1, 2]).buffer)
  assert.deepEqual([...(await first)], [1, 2])
  assert.deepEqual([...(await second)], [3, 4])
})

test('randomBytes rejects native output of a wrong type or length', async () => {
  const short = new Uint8Array(15).fill(7)

  for (const output of [
    undefined,
    null,
    16,
    'text',
    new Uint8Array(16),
    new ArrayBuffer(0),
    new ArrayBuffer(17),
    short.buffer
  ]) {
    const random = bridge('random', 'Random', (success) => success(output))

    await assert.rejects(random.randomBytes(16), {
      name: 'OperationError',
      code: 'INVALID_RESULT'
    })
  }

  assert.ok(short.every((value) => value === 0))
})
