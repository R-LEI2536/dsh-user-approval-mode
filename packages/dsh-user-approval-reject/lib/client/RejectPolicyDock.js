import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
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
import { useCallback, useState, useSyncExternalStore } from 'react';
import { IconShieldOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './RejectPolicyDock.module.css';
/**
 * Render the composer tool-row mode chip, or nothing while the namespace is
 * not served yet.
 * @param props - the shared settings form plus the locale seat.
 * @returns the switch chip, or null before the first mirror section.
 */
export function RejectPolicyDock({ form, t }) {
    // `ConfigForm`'s `subscribe` / `getSnapshot` are prototype methods reading
    // `this` (the form's snapshot store) — pass stable bound callbacks, never
    // the bare method references, or React's bare call crashes on mount.
    const subscribe = useCallback((onChange) => form.subscribe(onChange), [form]);
    const getSnapshot = useCallback(() => form.getSnapshot(), [form]);
    const snapshot = useSyncExternalStore(subscribe, getSnapshot);
    const [pending, setPending] = useState(false);
    /** Optimistic target while the write round-trip is in flight. */
    const [optimistic, setOptimistic] = useState(null);
    const [failed, setFailed] = useState(false);
    /** Last mode whose write landed — drives the screen-reader announcement. */
    const [landed, setLanded] = useState(null);
    if (snapshot.status !== 'ready')
        return null;
    // Layered resolution, identical to the Plugins-page card: absent user keys
    // fall back to the composition `base`; absent base falls back to the
    // schema default ('stop'). The runtime exposes `base` as `unknown`; the
    // plugin's volatile Config narrows it back here.
    const base = snapshot.base;
    const baseValue = base?.onReject ?? 'stop';
    const persisted = snapshot.value?.onReject ?? baseValue;
    // The optimistic target shows during the mutate round-trip; the describe
    // mirror's value takes over as soon as it accepts the write.
    const value = optimistic ?? persisted;
    const writable = snapshot.writable;
    const onToggle = async () => {
        if (pending || !writable)
            return;
        setPending(true);
        setFailed(false);
        const target = value === 'stop' ? 'continue' : 'stop';
        setOptimistic(target);
        let landedNow = false;
        try {
            landedNow = target === baseValue
                // Reverting to the composition base clears the user override
                // instead of writing a redundant one — the same rule the card
                // applies on Save.
                ? await form.unset('onReject')
                : await form.set('onReject', target);
        }
        catch (_writeFailure) {
            landedNow = false;
        }
        setPending(false);
        setOptimistic(null);
        if (landedNow)
            setLanded(target);
        setFailed(!landedNow);
    };
    const stop = value === 'stop';
    const tooltip = !writable
        ? t('readOnly')
        : t(stop ? 'dock.hint.stop' : 'dock.hint.continue');
    return (_jsxs(_Fragment, { children: [_jsx(Tooltip, { portal: true, label: tooltip, side: "top", delayMs: 500, children: _jsxs("button", { type: "button", role: "switch", "aria-checked": stop, className: `${css.trigger} ${pending ? css.pending : ''}`, "aria-disabled": !writable, "aria-busy": pending, "aria-label": t('dock.title'), onClick: () => { void onToggle(); }, children: [_jsx("span", { className: css.glyph, "aria-hidden": true, children: _jsx(IconShieldOutlineRegular, { size: 14 }) }), _jsx("span", { className: css.label, children: t('dock.title') }), _jsx("span", { className: css.mode, "data-mode": value, children: t(stop ? 'dock.mode.stop' : 'dock.mode.continue') })] }) }), landed !== null ? (_jsx("span", { className: css.srOnly, role: "status", children: `${t('dock.title')}: ${t(landed === 'stop' ? 'dock.mode.stop' : 'dock.mode.continue')}` })) : null, failed ? _jsx("span", { className: css.error, role: "alert", children: t('dock.saveFailed') }) : null] }));
}
//# sourceMappingURL=RejectPolicyDock.js.map