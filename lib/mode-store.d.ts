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
import type { Context } from '@deepseek-ai/cordis';
import type { SessionId } from '@deepseek-ai/dsh-session/types';
/** Storage domain name; must match `UNIT_NAME_RE`. */
export declare const APPROVAL_MODE_DOMAIN = "user_approval_mode";
/** Domain declaration: one table, one record per session. */
export declare const approvalModeDomain: {
    name: string;
    version: number;
    tables: {
        modes: import("@deepseek-ai/dsh-storage-domain").DomainTableSpec<SessionId, {
            mode: string;
        }>;
    };
};
/** Durable per-session mode store; reads are synchronous, writes resolve after durability. */
export interface ApprovalModeStore {
    /**
     * Current storage-readiness promise. Resolves after the current open
     * attempt has settled (success, fallback, or failure); never rejects.
     */
    readonly ready: Promise<void>;
    /**
     * Read a persisted mode string.
     * @param sessionId - owning session.
     * @returns the stored mode string, or undefined when storage is unavailable or has no record.
     */
    read(sessionId: string): string | undefined;
    /**
     * Persist one mode string. No-op when storage is unavailable.
     * @param sessionId - owning session.
     * @param mode - mode to store.
     * @returns resolution after the backend acknowledged durability.
     */
    write(sessionId: string, mode: string): Promise<void>;
    /**
     * Snapshot the session ids currently holding a stored mode.
     * @returns stored ids; empty when storage is unavailable or the snapshot fails.
     */
    keys(): Promise<readonly string[]>;
    /**
     * Delete stored modes for the given session ids. No-op when storage is
     * unavailable or `sessionIds` is empty.
     * @param sessionIds - session ids whose records should be removed.
     * @returns number of deleted records.
     */
    deleteMany(sessionIds: readonly string[]): Promise<number>;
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
export declare function createApprovalModeStore(ctx: Context): ApprovalModeStore;
//# sourceMappingURL=mode-store.d.ts.map