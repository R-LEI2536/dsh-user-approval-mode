/**
 * RejectPolicyCard — the `plugins.row.config` page for the reject component.
 *
 * Rendered inside the Plugins page's row detail view (opened from the
 * Configure control on the `reject-policy` row of the `dsh-reject-policy`
 * bundle). The page owns the title, crumb, icon, and description chrome and
 * drops staged edits when the page is left; this card draws only the form:
 * one dropdown (Stop / Continue) staged locally, written on Save.
 *
 * Values come from the page-supplied `form` (`ConfigPageForm`): `form.state`
 * is the live snapshot of the `reject-policy` namespace on the shared
 * settings describe mirror, and `form.mutate` writes the plugin entry's
 * volatile Config into the profile patch. When the staged edit equals the
 * composition `base`, the card clears the user layer (`op: 'unset'`) instead
 * of writing a redundant override.
 *
 * `view === 'summary'` renders the one-liner the page uses as the row's
 * description fallback when the bundle supplies no description.
 */
import { type ReactElement } from 'react';
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client';
/** Full component props: Plugins page runtime seat + locale copy. */
export type RejectPolicyCardProps = PropsRuntime<'plugins.row.config'> & PropsLocale<'reject-policy'> & InjectFace<Record<string, never>>;
/**
 * Render the reject-policy configuration page.
 * @param props - the plugin view asked for, or the form with its snapshot and write actions.
 * @returns the one-liner, the form, or nothing while the namespace is not served.
 */
export declare function RejectPolicyCard(props: RejectPolicyCardProps): ReactElement | null;
//# sourceMappingURL=RejectPolicyCard.d.ts.map