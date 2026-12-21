/**
 * RejectPolicyDock — the persistent `mode` switch chip in the composer's
 * tool row.
 *
 * Registered into `conversation.input.left` (the row that also carries the
 * permission chip, the plan seat, and the third-party approval-mode chip,
 * order 20 so it trails the approval chip). The row shows the live `mode`
 * at a glance and toggles it in place: no page navigation and no staged
 * Save, because `mode` is a per-task runtime rule, not install
 * configuration — burying it behind Plugins → Configure → Save makes the
 * toggle effectively unreachable mid-conversation.
 *
 * Reads and writes ride the SAME shared settings form the Plugins-page card
 * edits (`ctx.configForms.get(REJECT_POLICY_SETTINGS_NAMESPACE)` in the
 * registering `src/client/index.ts`), so the chip and the card can never
 * disagree: both re-render from the one describe mirror, and both write
 * through the one Host write queue. Reverting to the composition base
 * clears the user override (`unset`) instead of writing a redundant one —
 * the same rule the card applies on Save.
 *
 * Renders nothing while the namespace is not served or the mirror has not
 * accepted a section yet (`status !== 'ready'`). A read-only settings
 * provider (`writable === false`; the shipped one always reports writable)
 * keeps the switch visibly inert — the chip dims via `aria-disabled` and
 * the tooltip explains through the shared `readOnly` copy. The button never
 * takes a real `disabled` attribute: disabled buttons fire no hover/focus
 * events, which would make that explanation unreachable.
 */
import { type ReactElement } from 'react';
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client';
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { RejectPolicySettings } from '../shared';
/** Props injected by the registering plugin (see `src/client/index.ts`). */
export interface RejectPolicyDockInjected {
    /** Shared form over the `reject-policy` namespace (provider-owned, stable). */
    form: ConfigForm<RejectPolicySettings>;
}
/** Full component props: slot owner share + injected form + locale copy. */
export type RejectPolicyDockProps = PropsRuntime<'conversation.input.left'> & InjectFace<RejectPolicyDockInjected> & PropsLocale<'reject-policy'>;
/**
 * Render the composer tool-row mode chip, or nothing while the namespace is
 * not served yet.
 * @param props - the shared settings form plus the locale seat.
 * @returns the switch chip, or null before the first mirror section.
 */
export declare function RejectPolicyDock({ form, t }: RejectPolicyDockProps): ReactElement | null;
//# sourceMappingURL=RejectPolicyDock.d.ts.map