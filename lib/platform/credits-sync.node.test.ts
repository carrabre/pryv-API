import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import test from 'node:test'
import {publishCreditsBalance, subscribeCreditsBalance} from './credits-sync'

test('credits balance sync notifies only the matching wallet address', () => {
  const target = new EventTarget()
  const originalWindow = (globalThis as {window?: unknown}).window
  ;(globalThis as {window?: unknown}).window = target
  try {
    const seenA: Array<number | null> = []
    const seenB: Array<number | null> = []
    const offA = subscribeCreditsBalance('0xAbCd000000000000000000000000000000000001', (b) =>
      seenA.push(b),
    )
    const offB = subscribeCreditsBalance('0xAbCd000000000000000000000000000000000002', (b) =>
      seenB.push(b),
    )

    publishCreditsBalance('0xabcd000000000000000000000000000000000001', 10_000_000)
    assert.deepEqual(seenA, [10_000_000])
    assert.deepEqual(seenB, [])

    offA()
    publishCreditsBalance('0xabcd000000000000000000000000000000000001', 5_000_000)
    assert.deepEqual(seenA, [10_000_000])

    offB()
  } finally {
    if (originalWindow === undefined) {
      Reflect.deleteProperty(globalThis, 'window')
    } else {
      ;(globalThis as {window?: unknown}).window = originalWindow
    }
  }
})

test('api-keys client clears any shown plaintext key and ignores stale account responses on switch', () => {
  const source = readFileSync(resolve('app/(platform)/api-keys/api-keys-client.tsx'), 'utf8')
  const resetEffect = source.slice(
    source.indexOf('activeAddressRef.current = account?.address'),
    source.indexOf('[account?.address, canUseApi]'),
  )
  assert.match(resetEffect, /setNewKey\(null\)/)
  assert.match(resetEffect, /setAcknowledged\(false\)/)
  assert.match(source, /activeAddressRef\.current !== targetAddress/)
})
