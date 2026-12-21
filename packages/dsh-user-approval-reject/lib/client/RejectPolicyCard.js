import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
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
import { useRef, useState } from 'react';
import { IconChevronDownOutlineRegular, Menu } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { ON_REJECT_VALUES } from '../shared';
import css from './RejectPolicyCard.module.css';
/**
 * Render the reject-policy configuration page.
 * @param props - the plugin view asked for, or the form with its snapshot and write actions.
 * @returns the one-liner, the form, or nothing while the namespace is not served.
 */
export function RejectPolicyCard(props) {
    const { t, view } = props;
    if (view === 'summary')
        return _jsx("p", { className: css.summary, children: t('description') });
    const form = props.form;
    const snapshot = form?.state;
    if (form === undefined || snapshot === undefined || snapshot.status !== 'ready')
        return null;
    // Layered resolution: user overrides base; absent user keys fall back to
    // base; absent base falls back to the schema default ('stop').
    // The runtime exposes `base` as `unknown`; the plugin's volatile Config
    // narrows it back to `RejectPolicySettings` here.
    const base = snapshot.base;
    const baseValue = base?.onReject ?? 'stop';
    const savedValue = snapshot.value?.onReject ?? baseValue;
    const [staged, setStaged] = useState(undefined);
    const [menuOpen, setMenuOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);
    const anchorRef = useRef(null);
    const draftValue = staged ?? savedValue;
    const dirty = staged !== undefined && staged !== savedValue;
    const writable = snapshot.writable;
    const onPick = (id) => {
        setMenuOpen(false);
        if (id === 'stop' || id === 'continue') {
            setStaged(id);
        }
    };
    const onSave = async () => {
        if (!dirty || !writable || staged === undefined)
            return;
        setSaving(true);
        setFailed(false);
        let landed = false;
        try {
            if (staged === baseValue) {
                // The staged edit matches the composition `base`: clear the user
                // override instead of writing a redundant value.
                landed = await form.mutate([{ op: 'unset', path: ['onReject'] }]);
            }
            else {
                landed = await form.mutate([{ op: 'set', path: ['onReject'], value: staged }]);
            }
        }
        catch (_writeFailure) {
            landed = false;
        }
        setSaving(false);
        setFailed(!landed);
        if (landed)
            setStaged(undefined);
    };
    const onDiscard = () => {
        if (!dirty)
            return;
        setStaged(undefined);
        setFailed(false);
    };
    const labelFor = (value) => t(value === 'stop' ? 'option.stop' : 'option.continue');
    return (_jsxs("div", { className: css.page, children: [!writable ? (_jsx("p", { className: css.readOnly, role: "status", children: t('readOnly') })) : null, _jsxs("div", { className: css.field, children: [_jsxs("div", { className: css.fieldHead, children: [_jsx("span", { className: css.label, children: t('field.onReject') }), _jsx(Menu, { open: menuOpen, anchor: (_jsxs("button", { ref: anchorRef, type: "button", className: `${css.dropdownTrigger} ${menuOpen ? css.dropdownOpen : ''}`, onClick: () => { setMenuOpen(!menuOpen); }, disabled: !writable, children: [_jsx("span", { children: labelFor(draftValue) }), _jsx(IconChevronDownOutlineRegular, { size: 14, className: css.dropdownChevron })] })), items: ON_REJECT_VALUES.map(value => ({ id: value, label: labelFor(value) })), selectedId: draftValue, onSelect: onPick, onClose: () => { setMenuOpen(false); }, side: "bottom", align: "start" })] }), _jsx("p", { className: css.hint, children: t('field.onReject.hint') })] }), _jsxs("div", { className: css.footer, children: [failed ? _jsx("p", { className: css.readOnly, role: "status", children: t('saveFailed') }) : null, _jsx("button", { type: "button", className: css.discard, disabled: !dirty || saving, onClick: onDiscard, children: t('discard') }), _jsx("button", { type: "button", className: css.save, disabled: !dirty || !writable || saving, onClick: () => { void onSave(); }, children: t(saving ? 'saving' : 'save') })] })] }));
}
//# sourceMappingURL=RejectPolicyCard.js.map