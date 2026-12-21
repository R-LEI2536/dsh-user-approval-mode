/**
 * Client half: two surfaces over the one `reject-policy` namespace.
 *
 * 1. The configuration page for the `reject-policy` row on the Plugins
 *    page (`plugins.row.config`, key `REJECT_POLICY_ROW_CONFIG_KEY`). The
 *    row gains a **Configure** control; the page owns title, crumb, and
 *    description chrome.
 *
 * 2. The composer mode switch (`conversation.input.left`, id
 *    `reject-policy`): a persistent chip in the composer's tool row (the
 *    row that carries the approval-mode and permission chips) showing the
 *    live `mode` and toggling it in place. The chip binds its own shared
 *    form (`ctx.configForms.get(...)`) instead of a page-supplied one, so
 *    it lives on the conversation surface, not inside the Plugins page.
 *
 * Both edits ride the shared settings describe mirror and the one Host
 * write queue, so they can never disagree. Both registrations are gated on
 * `ctx.configForms.whileServed(['reject-policy'])` so a deployment that
 * never composes this plugin shows no trace of either surface.
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis';
import { type RejectPolicyKey } from './locales';
declare module '@deepseek-ai/dsh-client-ui-slots/client' {
    interface LocaleNamespaceMap {
        /** The reject-policy card + dock copy. */
        'reject-policy': RejectPolicyKey;
    }
}
/** Required services: slot registry, locale registry, settings forms. */
export declare const inject: string[];
/**
 * Client plugin body: register the row configuration page and the
 * composer-dock mode switch.
 * @param ctx - client root context.
 */
export declare function apply(ctx: ClientContext): void;
//# sourceMappingURL=index.d.ts.map