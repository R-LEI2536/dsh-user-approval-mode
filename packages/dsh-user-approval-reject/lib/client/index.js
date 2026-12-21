// Import the constant surface from `../shared`, NOT from `../index`. The client
// bundle purity gate forbids importing anything from the host runtime tree,
// because `../index` pulls in `@deepseek-ai/schemastery` (a non-EXTERNAL runtime
// value), which the loader's module table does not answer.
import { REJECT_POLICY_ROW_CONFIG_KEY, REJECT_POLICY_SETTINGS_NAMESPACE } from '../shared';
import { RejectPolicyCard } from './RejectPolicyCard';
import { RejectPolicyDock } from './RejectPolicyDock';
import { en, zh } from './locales';
/** Dictionary namespace owned by these surfaces. */
const NS = 'reject-policy';
/** Required services: slot registry, locale registry, settings forms. */
export const inject = ['slots', 'locale', 'configForms'];
/**
 * Client plugin body: register the row configuration page and the
 * composer-dock mode switch.
 * @param ctx - client root context.
 */
export function apply(ctx) {
    ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'reject-policy: card dictionary');
    ctx.effect(() => ctx.configForms.whileServed([REJECT_POLICY_SETTINGS_NAMESPACE], () => ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
        name: 'plugins.row.config',
        key: REJECT_POLICY_ROW_CONFIG_KEY,
        locale: NS,
    }, RejectPolicyCard))), 'reject-policy: plugins row config page');
    ctx.effect(() => ctx.configForms.whileServed([REJECT_POLICY_SETTINGS_NAMESPACE], () => ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
        name: 'conversation.input.left',
        id: 'reject-policy',
        // After the third-party approval-mode chip (order 10), so the two
        // mode switches read as one trailing pair in the tool row.
        order: 20,
        locale: NS,
        inject: () => ({
            // Provider-owned shared form: the same snapshot and write queue
            // the Plugins-page card edits, so the two surfaces cannot
            // disagree. `get` caches per namespace, so this is one instance.
            form: ctx.configForms.get(REJECT_POLICY_SETTINGS_NAMESPACE),
        }),
    }, RejectPolicyDock))), 'reject-policy: composer mode chip');
}
//# sourceMappingURL=index.js.map