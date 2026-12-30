/**
 * Unit tests for the smart-mode single-sleep matcher.
 *
 * The matcher is an intentionally tiny, fail-closed text check: only a whole
 * command that is the literal word `sleep` plus an unrestricted argument tail,
 * with no shell metacharacters anywhere (even in quotes), matches. Everything
 * else falls back to the normal smart pipeline.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { isSingleSleepCommand } from '../src/smart-sleep-deny.ts'
import { Config } from '../src/index.ts'

const MATCHING = [
  'sleep',
  'sleep 5',
  'sleep 0.5',
  'sleep "2"',
  ' sleep 5 ',
  '  sleep  ',
  '\tsleep\t5\n',
]

const NON_MATCHING: (string | undefined)[] = [
  undefined,
  '',
  '   ',
  'sleepy',
  '/bin/sleep',
  'sudo sleep',
  'bash -c "sleep 5"',
  'sleep 5 && echo done',
  'sleep 5; echo done',
  'sleep 5 | cat',
  'sleep 5 &',
  'sleep 5 > out',
  'sleep $(echo 5)',
  'sleep `echo 5`',
  'sleep (5)',
  'sleep {5}',
  'sleep 5 \\',
  'sleep\n5',
  'sleep\r5',
  'sleep\u00005',
  'sleep 5\u0000',
  'echo sleep',
  'grep sleep README.md',
  'sleep "5; rm"',
]

test('isSingleSleepCommand: accepts only one standalone sleep command', () => {
  for (const command of MATCHING) {
    assert.equal(isSingleSleepCommand(command), true, `expected a match: ${JSON.stringify(command)}`)
  }
})

test('isSingleSleepCommand: rejects shells, wrappers, chains and metacharacters', () => {
  for (const command of NON_MATCHING) {
    assert.equal(isSingleSleepCommand(command), false, `expected no match: ${JSON.stringify(command)}`)
  }
})

test('smartDenySleep: the schema default is true and the field is volatile', () => {
  const resolved = Config({}) as unknown as { smartDenySleep: { get(): boolean } }
  assert.equal(resolved.smartDenySleep.get(), true)
  const disabled = Config({ smartDenySleep: false }) as unknown as { smartDenySleep: { get(): boolean } }
  assert.equal(disabled.smartDenySleep.get(), false)
})
