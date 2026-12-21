/**
 * Tests for durable approval-mode storage.
 *
 * The mode store is an optional host facility: `storageDomain` may be absent,
 * fail to open, or reject a write. These tests drive the real `apply()` and
 * the real mode-store module against a fake storage service, pinning both the
 * durable path and the in-memory fallback. The fake service keeps records in
 * a Map and mirrors the parts of the domain API the plugin uses.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, Config, setApprovalMode } from '../src/index.ts'
import type { Config as ApprovalConfig } from '../src/index.ts'
import { createApprovalModeStore } from '../src/mode-store.ts'

interface StoredMode { mode: string }
type ModeRecords = Map<string, StoredMode>

interface FakeDomainHandle {
  readonly closed: boolean
  table(name: string): {
    get(key: string): StoredMode | undefined
    put(key: string, value: StoredMode): Promise<void>
    keys(): IterableIterator<string>
    deleteMany(keys: readonly string[]): Promise<number>
  }
  close(): Promise<void>
}

interface FakeStorageOptions {
  readonly failPut?: boolean
  readonly failDelete?: boolean
  readonly failOpen?: boolean
  readonly openGate?: Promise<void>
}

class FakeDomain implements FakeDomainHandle {
  closed = false

  constructor(
    private readonly records: ModeRecords,
    private readonly options: FakeStorageOptions,
  ) {}

  table(name: string) {
    if (name !== 'modes') throw new Error(`unexpected table: ${name}`)
    return {
      get: (key: string): StoredMode | undefined => this.records.get(key),
      put: async (key: string, value: StoredMode): Promise<void> => {
        if (this.options.failPut === true) throw new Error('storage write failed')
        this.records.set(key, value)
      },
      keys: (): IterableIterator<string> => this.records.keys(),
      deleteMany: async (keys: readonly string[]): Promise<number> => {
        if (this.options.failDelete === true) throw new Error('storage delete failed')
        let deleted = 0
        for (const key of keys) {
          if (this.records.delete(key)) deleted += 1
        }
        return deleted
      },
    }
  }

  async close(): Promise<void> {
    this.closed = true
  }
}

function makeStorage(records: ModeRecords, options: FakeStorageOptions = {}) {
  const domains: FakeDomain[] = []
  return {
    domains,
    service: {
      open: async (_spec: unknown): Promise<FakeDomainHandle> => {
        if (options.openGate !== undefined) await options.openGate
        if (options.failOpen === true) throw new Error('storage open failed')
        const domain = new FakeDomain(records, options)
        domains.push(domain)
        return domain
      },
    },
  }
}

interface StoreHost {
  readonly ctx: never
  readonly effectDisposers: Array<() => unknown>
  readonly logs: string[]
}

/** Minimal context for the standalone store; only the optional storage service is present. */
function makeStoreHost(storage: unknown): StoreHost {
  const effectDisposers: Array<() => unknown> = []
  const logs: string[] = []
  const ctx = {
    get: (name: string) => name === 'storageDomain' ? storage : undefined,
    inject: (deps: string[], callback: (scope: unknown) => unknown) => {
      if (!deps.includes('storageDomain') || storage === undefined) return undefined
      const result = callback({ ...ctx, storageDomain: storage })
      return Promise.resolve(result).then(() => undefined)
    },
    effect: (callback: () => unknown) => {
      const disposer = callback()
      if (typeof disposer === 'function') effectDisposers.push(disposer as () => unknown)
    },
    logger: {
      info: (line: string) => { logs.push(line) },
      warn: (...args: unknown[]) => { logs.push(args.join(' ')) },
    },
  }
  return { ctx: ctx as never, effectDisposers, logs }
}

test('mode store: a write is durable and visible to a fresh store', async () => {
  const records: ModeRecords = new Map([['session-1', { mode: 'smart' }]])
  const firstStorage = makeStorage(records)
  const firstHost = makeStoreHost(firstStorage.service)
  const firstStore = createApprovalModeStore(firstHost.ctx)
  await firstStore.ready
  assert.equal(firstStore.read('session-1'), 'smart')

  await firstStore.write('session-1', 'yolo')
  assert.deepEqual(records.get('session-1'), { mode: 'yolo' })

  // A fresh store over the same records stands in for a DSH restart.
  const secondStorage = makeStorage(records)
  const secondHost = makeStoreHost(secondStorage.service)
  const secondStore = createApprovalModeStore(secondHost.ctx)
  await secondStore.ready
  assert.equal(secondStore.read('session-1'), 'yolo')

  // Plugin unload closes the handle; a different store keeps its own.
  await firstHost.effectDisposers[0]?.()
  assert.equal(firstStorage.domains[0]?.closed, true)
  assert.equal(secondStorage.domains[0]?.closed, false)
  await secondHost.effectDisposers[0]?.()
})

test('mode store: an open failure leaves the store usable without storage', async () => {
  const records: ModeRecords = new Map()
  const storage = makeStorage(records, { failOpen: true })
  const host = makeStoreHost(storage.service)
  const store = createApprovalModeStore(host.ctx)
  await store.ready
  assert.equal(store.read('session-1'), undefined)
  await store.write('session-1', 'request')
  assert.equal(records.has('session-1'), false)
  assert.ok(host.logs.some((line) => line.includes('mode storage unavailable')))
})

test('mode store: keys snapshots stored ids and deleteMany removes a batch', async () => {
  const records: ModeRecords = new Map([
    ['first', { mode: 'request' }],
    ['second', { mode: 'yolo' }],
  ])
  const storage = makeStorage(records)
  const host = makeStoreHost(storage.service)
  const store = createApprovalModeStore(host.ctx)
  await store.ready

  assert.deepEqual([...(await store.keys())].sort(), ['first', 'second'])
  assert.equal(await store.deleteMany([]), 0)
  assert.equal(await store.deleteMany(['first']), 1)
  assert.deepEqual([...records.keys()], ['second'])

  const missing = createApprovalModeStore(makeStoreHost(undefined).ctx)
  assert.deepEqual(await missing.keys(), [])
  assert.equal(await missing.deleteMany(['second']), 0)
  assert.deepEqual([...records.keys()], ['second'])
})

interface FakeSession {
  readonly id: string
  readonly header: { readonly cwd: string }
  readonly events: Array<{ type: string; data: unknown }>
  append(type: string, data: unknown): void
}

function makeSession(id: string): FakeSession {
  const events: Array<{ type: string; data: unknown }> = []
  return {
    id,
    header: { cwd: '/tmp' },
    events,
    append(type, data) { events.push({ type, data }) },
  }
}

interface Decision { readonly kind: string; readonly reason?: string }
type GateHandler = (
  exec: { name: string; arguments: unknown; agent: { session: FakeSession } },
  next: () => Promise<Decision>,
) => Promise<Decision>

interface CommandResult { readonly kind: string; readonly text?: string }
interface ApprovalCommand {
  readonly name: string
  readonly handler: (invocation: {
    readonly agent: { readonly session: FakeSession }
    readonly rawInput: string
  }) => CommandResult | Promise<CommandResult>
}

interface PluginHost {
  readonly gates: GateHandler[]
  readonly commands: ApprovalCommand[]
  readonly logs: string[]
  readonly cleanupTasks: Promise<unknown>[]
}

interface HostOptions {
  readonly sessionPersistence?: {
    list(): Promise<readonly { header: { id: string } }[]>
  }
  readonly sessions?: {
    list(): readonly { id: string }[]
  }
}

/** Minimal context for the full plugin: gate, commands, and optional storage. */
function makeHost(
  storage: unknown,
  configOverrides: ApprovalConfig = {},
  options: HostOptions = {},
): PluginHost {
  const gates: GateHandler[] = []
  const commands: ApprovalCommand[] = []
  const logs: string[] = []
  const cleanupTasks: Promise<unknown>[] = []
  const services: Record<string, unknown> = {
    commands: {
      register: (definition: ApprovalCommand) => {
        commands.push(definition)
        return () => {}
      },
    },
  }
  if (storage !== undefined) services.storageDomain = storage
  if (options.sessionPersistence !== undefined) services.sessionPersistence = options.sessionPersistence
  if (options.sessions !== undefined) services.sessions = options.sessions
  const ctx = {
    get: (name: string) => services[name],
    inject: (deps: string[], callback: (scope: unknown) => unknown) => {
      if (!deps.every((dep) => services[dep] !== undefined)) return undefined
      const provided: Record<string, unknown> = {}
      for (const dep of deps) provided[dep] = services[dep]
      const result = callback({ ...ctx, ...provided })
      const task = Promise.resolve(result).then(() => undefined)
      if (deps.includes('sessionPersistence')) cleanupTasks.push(task)
      return task
    },
    effect: (callback: () => unknown) => {
      callback()
    },
    on: (name: string, handler: GateHandler) => {
      if (name === 'tools/pre-execute') gates.push(handler)
    },
    logger: {
      info: (line: string) => { logs.push(line) },
      warn: (...args: unknown[]) => { logs.push(args.join(' ')) },
    },
    fiber: {},
  }
  apply(ctx as never, Config(configOverrides))
  return { gates, commands, logs, cleanupTasks }
}

async function decide(host: PluginHost, session: FakeSession, command: string): Promise<Decision> {
  const handler = host.gates[0]
  assert.ok(handler !== undefined, 'the gate must register tools/pre-execute')
  return handler(
    { name: 'bash', arguments: { command }, agent: { session } },
    async () => ({ kind: 'allow' }),
  )
}

async function runApprovalCommand(
  host: PluginHost,
  session: FakeSession,
  rawInput: string,
): Promise<CommandResult> {
  const definition = host.commands.find((command) => command.name === 'approval-mode')
  assert.ok(definition !== undefined, 'the plugin must register /approval-mode')
  return definition.handler({ agent: { session }, rawInput })
}

async function waitFor(condition: () => boolean, description: string): Promise<void> {
  const deadline = Date.now() + 1000
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${description}`)
    await new Promise((resolve) => setTimeout(resolve, 1))
  }
}

test('gate: a stored mode applies to a session this process has not switched', async () => {
  const records: ModeRecords = new Map([['stored-request', { mode: 'request' }]])
  const host = makeHost(makeStorage(records).service)
  const decision = await decide(host, makeSession('stored-request'), 'git push origin main')
  assert.equal(decision.kind, 'ask')
  assert.match(decision.reason ?? '', /Mode: request/)
})

test('gate: an unknown stored mode and a missing record fall back to the default', async () => {
  const records: ModeRecords = new Map([['unknown-mode', { mode: 'bogus' }]])
  const host = makeHost(makeStorage(records).service, { default: 'request' })
  assert.equal((await decide(host, makeSession('unknown-mode'), 'git push origin main')).kind, 'ask')
  assert.equal((await decide(host, makeSession('missing-record'), 'git push origin main')).kind, 'ask')
})

test('gate: waits for mode storage to open before deciding', async () => {
  const records: ModeRecords = new Map([['delayed', { mode: 'request' }]])
  let releaseOpen: (() => void) | undefined
  const openGate = new Promise<void>((resolve) => { releaseOpen = resolve })
  const host = makeHost(makeStorage(records, { openGate }).service)
  const session = makeSession('delayed')
  const decisionPromise = decide(host, session, 'git push origin main')
  let settled = false
  void decisionPromise.then(() => { settled = true })
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.equal(settled, false, 'the gate must wait for the mode store to open')
  releaseOpen?.()
  assert.equal((await decisionPromise).kind, 'ask')
})

test('command: a switch persists and a fresh plugin instance restores it', async () => {
  const records: ModeRecords = new Map()
  const first = makeHost(makeStorage(records).service)
  const firstSession = makeSession('persist-1')
  const switched = await runApprovalCommand(first, firstSession, 'request')
  assert.deepEqual(switched, { kind: 'success', text: 'approval mode switched to request' })
  assert.deepEqual(records.get('persist-1'), { mode: 'request' })

  // New plugin instance, new Session object, same stored record.
  const second = makeHost(makeStorage(records).service)
  const restoredSession = makeSession('persist-1')
  const current = await runApprovalCommand(second, restoredSession, '')
  assert.equal(current.kind, 'success')
  assert.match(current.text ?? '', /current approval mode: request/)
  assert.equal((await decide(second, restoredSession, 'git push origin main')).kind, 'ask')
})

test('command: a write failure reports an error and leaves the live mode unchanged', async () => {
  const records: ModeRecords = new Map()
  const host = makeHost(makeStorage(records, { failPut: true }).service)
  const session = makeSession('write-fail')
  setApprovalMode(session as never, 'request')

  const result = await runApprovalCommand(host, session, 'smart')
  assert.equal(result.kind, 'error')
  assert.match(result.text ?? '', /failed to switch approval mode to smart/)
  assert.equal(records.get('write-fail'), undefined)
  assert.equal(session.events.length, 0, 'a failed write must not change the sandbox')

  const current = await runApprovalCommand(host, session, '')
  assert.match(current.text ?? '', /current approval mode: request/)
})

test('command: without storage the mode still switches in memory', async () => {
  const host = makeHost(undefined)
  const session = makeSession('no-storage')
  const result = await runApprovalCommand(host, session, 'request')
  assert.equal(result.kind, 'success')
  assert.equal((await decide(host, session, 'git push origin main')).kind, 'ask')
})

test('command: an open failure falls back to the in-memory mode', async () => {
  const host = makeHost(makeStorage(new Map(), { failOpen: true }).service)
  const session = makeSession('open-fail')
  const result = await runApprovalCommand(host, session, 'request')
  assert.equal(result.kind, 'success')
  assert.equal((await decide(host, session, 'git push origin main')).kind, 'ask')
  assert.ok(host.logs.some((line) => line.includes('mode storage unavailable')))
})

test('cleanup: deletes only records absent from persisted and live sessions', async () => {
  const records: ModeRecords = new Map([
    ['stale', { mode: 'request' }],
    ['persisted', { mode: 'request' }],
    ['live', { mode: 'request' }],
    ['both', { mode: 'request' }],
    ['archived', { mode: 'request' }],
  ])
  const host = makeHost(makeStorage(records).service, {}, {
    sessionPersistence: {
      list: async () => [
        { header: { id: 'persisted' } },
        { header: { id: 'both' } },
        { header: { id: 'archived' } },
      ],
    },
    sessions: {
      list: () => [{ id: 'live' }, { id: 'both' }],
    },
  })

  assert.equal(host.cleanupTasks.length, 1)
  await Promise.all(host.cleanupTasks)
  assert.deepEqual([...records.keys()].sort(), ['archived', 'both', 'live', 'persisted'])
})

test('cleanup: empty persisted and live lists delete every stored record', async () => {
  const records: ModeRecords = new Map([
    ['first', { mode: 'request' }],
    ['second', { mode: 'yolo' }],
  ])
  const host = makeHost(makeStorage(records).service, {}, {
    sessionPersistence: { list: async () => [] },
    sessions: { list: () => [] },
  })

  await Promise.all(host.cleanupTasks)
  assert.equal(records.size, 0)
})

test('cleanup: an empty mode store does not query sessions', async () => {
  const records: ModeRecords = new Map()
  let listCalls = 0
  const host = makeHost(makeStorage(records).service, {}, {
    sessionPersistence: {
      list: async () => {
        listCalls += 1
        return []
      },
    },
    sessions: { list: () => [] },
  })

  await Promise.all(host.cleanupTasks)
  assert.equal(listCalls, 0)
})

test('cleanup: a failed persisted-session listing leaves every record', async () => {
  const records: ModeRecords = new Map([['stale', { mode: 'request' }]])
  const host = makeHost(makeStorage(records).service, {}, {
    sessionPersistence: {
      list: async () => {
        throw new Error('list failed')
      },
    },
    sessions: { list: () => [] },
  })

  await Promise.all(host.cleanupTasks)
  assert.equal(records.get('stale')?.mode, 'request')
  assert.ok(host.logs.some((line) => line.includes('failed to list sessions')))
})

test('cleanup: a delete failure is logged and leaves records intact', async () => {
  const records: ModeRecords = new Map([['stale', { mode: 'request' }]])
  const host = makeHost(makeStorage(records, { failDelete: true }).service, {}, {
    sessionPersistence: { list: async () => [] },
    sessions: { list: () => [] },
  })

  await Promise.all(host.cleanupTasks)
  assert.equal(records.get('stale')?.mode, 'request')
  assert.ok(host.logs.some((line) => line.includes('failed to prune stale mode records')))
})

test('cleanup: waits for mode storage to open before listing or deleting', async () => {
  const records: ModeRecords = new Map([['stale', { mode: 'request' }]])
  let releaseOpen: (() => void) | undefined
  const openGate = new Promise<void>((resolve) => { releaseOpen = resolve })
  let listCalls = 0
  const host = makeHost(makeStorage(records, { openGate }).service, {}, {
    sessionPersistence: {
      list: async () => {
        listCalls += 1
        return []
      },
    },
    sessions: { list: () => [] },
  })

  let settled = false
  void host.cleanupTasks[0]?.then(() => { settled = true })
  await new Promise((resolve) => setTimeout(resolve, 10))
  assert.equal(settled, false)
  assert.equal(listCalls, 0)
  assert.equal(records.has('stale'), true)

  releaseOpen?.()
  await Promise.all(host.cleanupTasks)
  assert.equal(listCalls, 1)
  assert.equal(records.has('stale'), false)
})

test('cleanup: a failed domain open skips listing and leaves records untouched', async () => {
  const records: ModeRecords = new Map([['stale', { mode: 'request' }]])
  let listCalls = 0
  const host = makeHost(makeStorage(records, { failOpen: true }).service, {}, {
    sessionPersistence: {
      list: async () => {
        listCalls += 1
        return []
      },
    },
    sessions: { list: () => [] },
  })

  await Promise.all(host.cleanupTasks)
  assert.equal(listCalls, 0)
  assert.equal(records.has('stale'), true)
})

test('cleanup: missing sessionPersistence skips cleanup and deletes nothing', async () => {
  const records: ModeRecords = new Map([['stale', { mode: 'request' }]])
  const host = makeHost(makeStorage(records).service, {}, {
    sessions: { list: () => [] },
  })

  assert.equal(host.cleanupTasks.length, 0)
  assert.equal(records.has('stale'), true)
})

test('cleanup: without storageDomain the plugin still switches modes in memory', async () => {
  const host = makeHost(undefined, {}, {
    sessionPersistence: { list: async () => [] },
    sessions: { list: () => [] },
  })

  assert.equal(host.cleanupTasks.length, 0)
  const session = makeSession('no-storage-cleanup')
  assert.equal((await runApprovalCommand(host, session, 'request')).kind, 'success')
})

test('cleanup: records written after the snapshot are not deleted', async () => {
  const records: ModeRecords = new Map([['stale', { mode: 'request' }]])
  const host = makeHost(makeStorage(records).service, {}, {
    sessionPersistence: {
      list: async () => {
        records.set('created-during-listing', { mode: 'request' })
        return []
      },
    },
    sessions: { list: () => [] },
  })

  await Promise.all(host.cleanupTasks)
  assert.equal(records.has('stale'), false)
  assert.equal(records.get('created-during-listing')?.mode, 'request')
})

test('cleanup: a pending session listing does not block the gate', async () => {
  const records: ModeRecords = new Map([['stale', { mode: 'request' }]])
  let releaseList: (() => void) | undefined
  const listGate = new Promise<void>((resolve) => { releaseList = resolve })
  let listCalls = 0
  const host = makeHost(makeStorage(records).service, { default: 'request' }, {
    sessionPersistence: {
      list: async () => {
        listCalls += 1
        await listGate
        return []
      },
    },
    sessions: { list: () => [] },
  })

  await waitFor(() => listCalls === 1, 'persisted-session listing to start')
  const decision = await decide(host, makeSession('live'), 'git push origin main')
  assert.equal(decision.kind, 'ask')

  releaseList?.()
  await Promise.all(host.cleanupTasks)
  assert.equal(records.has('stale'), false)
})
