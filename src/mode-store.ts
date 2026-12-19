/**
 * Durable per-session approval-mode storage.
 *
 * Modes are plugin-owned host state, not session events: writing a custom
 * event type would make the session log unreadable on hosts that do not know
 * it. The mode therefore lives in a storage domain (non-session,
 * schema-validated, durable), keyed by session id. The domain is optional:
 * when the host does not mount `storageDomain`, the plugin keeps using its
 * in-memory map and the mode resets on restart.
 *
 * @module dsh-user-approval-mode/mode-store
 */
import type { Context } from '@deepseek-ai/cordis'
import { z } from 'zod'
import {
  defineDomain,
  domainTable,
  type Domain,
  type DomainFacility,
} from '@deepseek-ai/dsh-storage-domain'
import type { SessionId } from '@deepseek-ai/dsh-session/types'

/** Storage domain name; must match `UNIT_NAME_RE`. */
export const APPROVAL_MODE_DOMAIN = 'user_approval_mode'

/**
 * One stored record: the session's last selected mode. The value is kept as
 * a plain string so a mode removed in a later release falls back to the
 * configured default at read time instead of rejecting the whole domain at
 * open. The caller validates it against its known mode list.
 */
const storedModeSchema = z.object({ mode: z.string().min(1) })

/** Domain declaration: one table, one record per session. */
export const approvalModeDomain = defineDomain({
  name: APPROVAL_MODE_DOMAIN,
  version: 1,
  tables: {
    modes: domainTable<SessionId, z.infer<typeof storedModeSchema>>(storedModeSchema),
  },
})

/** Open handle type for this domain. */
type ApprovalModeDomain = Domain<typeof approvalModeDomain>

/** Durable per-session mode store; reads are synchronous, writes resolve after durability. */
export interface ApprovalModeStore {
  /**
   * Current storage-readiness promise. Resolves after the current open
   * attempt has settled (success, fallback, or failure); never rejects.
   */
  readonly ready: Promise<void>
  /**
   * Read a persisted mode string.
   * @param sessionId - owning session.
   * @returns the stored mode string, or undefined when storage is unavailable or has no record.
   */
  read(sessionId: string): string | undefined
  /**
   * Persist one mode string. No-op when storage is unavailable.
   * @param sessionId - owning session.
   * @param mode - mode to store.
   * @returns resolution after the backend acknowledged durability.
   */
  write(sessionId: string, mode: string): Promise<void>
  /**
   * Snapshot the session ids currently holding a stored mode.
   * @returns stored ids; empty when storage is unavailable or the snapshot fails.
   */
  keys(): Promise<readonly string[]>
  /**
   * Delete stored modes for the given session ids. No-op when storage is
   * unavailable or `sessionIds` is empty.
   * @param sessionIds - session ids whose records should be removed.
   * @returns number of deleted records.
   */
  deleteMany(sessionIds: readonly string[]): Promise<number>
}

/**
 * Create the optional storage-backed mode store.
 *
 * The domain opens when `ctx.storageDomain` is available, including when it
 * appears after this plugin (the `ctx.inject` callback is the late binding).
 * Failures are logged and fall back to the in-memory map rather than failing
 * plugin startup.
 *
 * @param ctx - plugin context.
 * @returns the store; its handle closes with the plugin.
 */
export function createApprovalModeStore(ctx: Context): ApprovalModeStore {
  let domain: ApprovalModeDomain | undefined
  let disposed = false
  let generation = 0
  let ready: Promise<void> = Promise.resolve()

  const close = async (target: ApprovalModeDomain | undefined): Promise<void> => {
    if (target === undefined) return
    try {
      await target.close()
    } catch (error) {
      ctx.logger.warn(`dsh-user-approval-mode: failed to close mode storage: ${String(error)}`)
    }
  }

  const open = async (storage: DomainFacility, token: number): Promise<void> => {
    try {
      const opened = await storage.open(approvalModeDomain)
      if (disposed || token !== generation) {
        await close(opened)
        return
      }
      domain = opened
    } catch (error) {
      // Storage is an enhancement: keep the in-memory mode path working.
      ctx.logger.warn(`dsh-user-approval-mode: mode storage unavailable; modes reset on restart: ${String(error)}`)
    }
  }

  const binding = ctx.inject(['storageDomain'], async (scope) => {
    const token = ++generation
    const task = open(scope.storageDomain, token)
    ready = task
    await task
    return async () => {
      if (token !== generation) return
      generation += 1
      const current = domain
      domain = undefined
      await close(current)
    }
  })

  // If the service is already mounted, make the first read wait for the
  // callback above. If it is absent, the gate falls back to memory at once
  // and a later mount replaces `ready` when the callback runs.
  if (ctx.get('storageDomain') !== undefined) {
    ready = Promise.resolve(binding).then(() => undefined, () => undefined)
  }

  ctx.effect(() => () => {
    disposed = true
    generation += 1
    const current = domain
    domain = undefined
    return close(current)
  }, 'dsh-user-approval-mode: close mode storage')

  return {
    get ready() {
      return ready
    },
    read(sessionId) {
      if (domain === undefined) return undefined
      try {
        return domain.table('modes').get(sessionId as SessionId)?.mode
      } catch (error) {
        ctx.logger.warn(`dsh-user-approval-mode: failed to read mode storage: ${String(error)}`)
        return undefined
      }
    },
    async write(sessionId, mode) {
      await ready
      const current = domain
      if (current === undefined) return
      await current.table('modes').put(sessionId as SessionId, { mode })
    },
    async keys() {
      await ready
      const current = domain
      if (current === undefined) return []
      try {
        return [...current.table('modes').keys()]
      } catch (error) {
        ctx.logger.warn(`dsh-user-approval-mode: failed to snapshot mode storage: ${String(error)}`)
        return []
      }
    },
    async deleteMany(sessionIds) {
      if (sessionIds.length === 0) return 0
      await ready
      const current = domain
      if (current === undefined) return 0
      return current.table('modes').deleteMany(sessionIds as SessionId[])
    },
  }
}
