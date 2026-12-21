window.__ModuleLoader__.load({
	id: "dsh-user-approval-reject",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let _deepseek_ai_dsh_client_ui_primitives_client = require("@deepseek-ai/dsh-client-ui-primitives/client");
		let react_jsx_runtime = require("react/jsx-runtime");
		//#region src/shared.ts
		/** 列出可广告的 onReject 值，给设置 UI / 命令校验用。 */
		const ON_REJECT_VALUES = ["stop", "continue"];
		/** 外壳 bundle 包名；`plugins.row.config` key 的前缀。 */
		const REJECT_POLICY_BUNDLE_NAME = "dsh-user-approval";
		/** settings 命名空间 / profile patch 行 id / configForms entry id；三者共用。 */
		const REJECT_POLICY_SETTINGS_NAMESPACE = "reject-policy";
		/**
		* `plugins.row.config` 注册 key：`<外壳包名>#<行 id>`（行 id 即 patch 声明的
		* `id: reject-policy`）。Plugins 页据此给该行渲染 Configure 控件。
		*/
		const REJECT_POLICY_ROW_CONFIG_KEY = `${REJECT_POLICY_BUNDLE_NAME}#${REJECT_POLICY_SETTINGS_NAMESPACE}`;
		//#endregion
		//#region \0dsh-css:/home/hive/projects/dsh-plugin_dev/dsh-user-approval/.agents/worktrees/merge-reject-policy/packages/dsh-user-approval-reject/src/client/RejectPolicyCard.module.css.mjs
		const css$1 = "._8x-CUq_summary{color:var(--dsw-alias-label-tertiary);margin:0;font-size:13px;line-height:1.5}._8x-CUq_readOnly{color:var(--dsw-alias-label-tertiary);margin:12px 0 0;font-size:12px;line-height:1.5}._8x-CUq_field{flex-direction:column;gap:6px;padding:12px 0;display:flex}._8x-CUq_fieldHead{align-items:center;gap:12px;display:flex}._8x-CUq_label{min-width:0;color:var(--dsw-alias-label-primary);flex:1;font-size:13px;font-weight:500;line-height:1.5}._8x-CUq_hint{color:var(--dsw-alias-label-tertiary);margin:0;font-size:12px;line-height:1.5}._8x-CUq_dropdownTrigger{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-3);min-width:160px;max-width:220px;height:32px;color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer;text-align:left;border-radius:8px;justify-content:space-between;align-items:center;gap:8px;padding:0 12px;font-size:13px;line-height:1.5;display:inline-flex}._8x-CUq_dropdownTrigger:hover:not(:disabled){border-color:var(--dsw-alias-border-l3)}._8x-CUq_dropdownTrigger:disabled{cursor:default;opacity:.4}._8x-CUq_dropdownChevron{color:var(--dsw-alias-label-tertiary);flex:none}._8x-CUq_footer{border-top:1px solid var(--dsw-alias-border-l2);justify-content:flex-end;align-items:center;gap:8px;padding:12px 0 4px;display:flex}._8x-CUq_discard,._8x-CUq_save{appearance:none;font:inherit;cursor:pointer;border:1px solid #0000;border-radius:8px;padding:5px 14px;font-size:13px;line-height:1.5}._8x-CUq_discard{border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);background:0 0}._8x-CUq_discard:hover:not(:disabled){color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-label-dimmed)}._8x-CUq_save{background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-layer-3)}._8x-CUq_discard:disabled,._8x-CUq_save:disabled{opacity:.4;cursor:default}._8x-CUq_discard:focus-visible,._8x-CUq_save:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}";
		const tagId$1 = "dsh-user-approval-reject/RejectPolicyCard.module.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId$1) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "dsh-user-approval-reject";
			tag.dataset.pluginCss = tagId$1;
			tag.textContent = css$1;
			document.head.appendChild(tag);
		}
		var RejectPolicyCard_module_css_default = {
			"discard": "_8x-CUq_discard",
			"dropdownChevron": "_8x-CUq_dropdownChevron",
			"dropdownTrigger": "_8x-CUq_dropdownTrigger",
			"field": "_8x-CUq_field",
			"fieldHead": "_8x-CUq_fieldHead",
			"footer": "_8x-CUq_footer",
			"hint": "_8x-CUq_hint",
			"label": "_8x-CUq_label",
			"readOnly": "_8x-CUq_readOnly",
			"save": "_8x-CUq_save",
			"summary": "_8x-CUq_summary"
		};
		//#endregion
		//#region src/client/RejectPolicyCard.tsx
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
		/**
		* Render the reject-policy configuration page.
		* @param props - the plugin view asked for, or the form with its snapshot and write actions.
		* @returns the one-liner, the form, or nothing while the namespace is not served.
		*/
		function RejectPolicyCard(props) {
			const { t, view } = props;
			if (view === "summary") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: RejectPolicyCard_module_css_default.summary,
				children: t("description")
			});
			const form = props.form;
			const snapshot = form?.state;
			if (form === void 0 || snapshot === void 0 || snapshot.status !== "ready") return null;
			const baseValue = snapshot.base?.onReject ?? "stop";
			const savedValue = snapshot.value?.onReject ?? baseValue;
			const [staged, setStaged] = (0, react.useState)(void 0);
			const [menuOpen, setMenuOpen] = (0, react.useState)(false);
			const [saving, setSaving] = (0, react.useState)(false);
			const [failed, setFailed] = (0, react.useState)(false);
			const anchorRef = (0, react.useRef)(null);
			const draftValue = staged ?? savedValue;
			const dirty = staged !== void 0 && staged !== savedValue;
			const writable = snapshot.writable;
			const onPick = (id) => {
				setMenuOpen(false);
				if (id === "stop" || id === "continue") setStaged(id);
			};
			const onSave = async () => {
				if (!dirty || !writable || staged === void 0) return;
				setSaving(true);
				setFailed(false);
				let landed = false;
				try {
					if (staged === baseValue) landed = await form.mutate([{
						op: "unset",
						path: ["onReject"]
					}]);
					else landed = await form.mutate([{
						op: "set",
						path: ["onReject"],
						value: staged
					}]);
				} catch (_writeFailure) {
					landed = false;
				}
				setSaving(false);
				setFailed(!landed);
				if (landed) setStaged(void 0);
			};
			const onDiscard = () => {
				if (!dirty) return;
				setStaged(void 0);
				setFailed(false);
			};
			const labelFor = (value) => t(value === "stop" ? "option.stop" : "option.continue");
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: RejectPolicyCard_module_css_default.page,
				children: [
					!writable ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: RejectPolicyCard_module_css_default.readOnly,
						role: "status",
						children: t("readOnly")
					}) : null,
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: RejectPolicyCard_module_css_default.field,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: RejectPolicyCard_module_css_default.fieldHead,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: RejectPolicyCard_module_css_default.label,
								children: t("field.onReject")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Menu, {
								open: menuOpen,
								anchor: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
									ref: anchorRef,
									type: "button",
									className: `${RejectPolicyCard_module_css_default.dropdownTrigger} ${menuOpen ? RejectPolicyCard_module_css_default.dropdownOpen : ""}`,
									onClick: () => {
										setMenuOpen(!menuOpen);
									},
									disabled: !writable,
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: labelFor(draftValue) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconChevronDownOutlineRegular, {
										size: 14,
										className: RejectPolicyCard_module_css_default.dropdownChevron
									})]
								}),
								items: ON_REJECT_VALUES.map((value) => ({
									id: value,
									label: labelFor(value)
								})),
								selectedId: draftValue,
								onSelect: onPick,
								onClose: () => {
									setMenuOpen(false);
								},
								side: "bottom",
								align: "start"
							})]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: RejectPolicyCard_module_css_default.hint,
							children: t("field.onReject.hint")
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: RejectPolicyCard_module_css_default.footer,
						children: [
							failed ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								className: RejectPolicyCard_module_css_default.readOnly,
								role: "status",
								children: t("saveFailed")
							}) : null,
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: RejectPolicyCard_module_css_default.discard,
								disabled: !dirty || saving,
								onClick: onDiscard,
								children: t("discard")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: RejectPolicyCard_module_css_default.save,
								disabled: !dirty || !writable || saving,
								onClick: () => {
									onSave();
								},
								children: t(saving ? "saving" : "save")
							})
						]
					})
				]
			});
		}
		//#endregion
		//#region \0dsh-css:/home/hive/projects/dsh-plugin_dev/dsh-user-approval/.agents/worktrees/merge-reject-policy/packages/dsh-user-approval-reject/src/client/RejectPolicyDock.module.css.mjs
		const css = ".LS8PIW_trigger{border-radius:var(--dsw-radius-sm);min-width:0;max-width:220px;height:28px;color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer;background:0 0;border:none;outline:none;align-items:center;gap:4px;padding:0 8px;font-size:13px;font-weight:500;line-height:20px;display:inline-flex}@media (hover:hover){.LS8PIW_trigger:hover:not([aria-disabled=true]){background:var(--dsw-alias-interactive-bg-hover)}}.LS8PIW_trigger:focus-visible{box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}.LS8PIW_trigger[aria-disabled=true]{opacity:.5;cursor:not-allowed}.LS8PIW_pending{opacity:.6}.LS8PIW_glyph{color:var(--dsw-alias-label-tertiary);flex:none;display:inline-flex}.LS8PIW_label{text-overflow:ellipsis;white-space:nowrap;min-width:0;overflow:hidden}.LS8PIW_mode{color:var(--dsw-alias-label-primary);flex:none}.LS8PIW_mode[data-mode=continue]{color:var(--dsw-alias-label-tertiary)}@container (width<=460px){.LS8PIW_trigger:has(.LS8PIW_glyph) .LS8PIW_label{display:none}}.LS8PIW_error{text-overflow:ellipsis;white-space:nowrap;max-width:140px;color:var(--dsw-alias-state-error-primary);flex:none;font-size:12px;line-height:20px;overflow:hidden}.LS8PIW_srOnly{clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0;width:1px;height:1px;margin:-1px;padding:0;position:absolute;overflow:hidden}";
		const tagId = "dsh-user-approval-reject/RejectPolicyDock.module.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "dsh-user-approval-reject";
			tag.dataset.pluginCss = tagId;
			tag.textContent = css;
			document.head.appendChild(tag);
		}
		var RejectPolicyDock_module_css_default = {
			"error": "LS8PIW_error",
			"glyph": "LS8PIW_glyph",
			"label": "LS8PIW_label",
			"mode": "LS8PIW_mode",
			"pending": "LS8PIW_pending",
			"srOnly": "LS8PIW_srOnly",
			"trigger": "LS8PIW_trigger"
		};
		//#endregion
		//#region src/client/RejectPolicyDock.tsx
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
		/**
		* Render the composer tool-row mode chip, or nothing while the namespace is
		* not served yet.
		* @param props - the shared settings form plus the locale seat.
		* @returns the switch chip, or null before the first mirror section.
		*/
		function RejectPolicyDock({ form, t }) {
			const subscribe = (0, react.useCallback)((onChange) => form.subscribe(onChange), [form]);
			const getSnapshot = (0, react.useCallback)(() => form.getSnapshot(), [form]);
			const snapshot = (0, react.useSyncExternalStore)(subscribe, getSnapshot);
			const [pending, setPending] = (0, react.useState)(false);
			/** Optimistic target while the write round-trip is in flight. */
			const [optimistic, setOptimistic] = (0, react.useState)(null);
			const [failed, setFailed] = (0, react.useState)(false);
			/** Last mode whose write landed — drives the screen-reader announcement. */
			const [landed, setLanded] = (0, react.useState)(null);
			if (snapshot.status !== "ready") return null;
			const baseValue = snapshot.base?.onReject ?? "stop";
			const persisted = snapshot.value?.onReject ?? baseValue;
			const value = optimistic ?? persisted;
			const writable = snapshot.writable;
			const onToggle = async () => {
				if (pending || !writable) return;
				setPending(true);
				setFailed(false);
				const target = value === "stop" ? "continue" : "stop";
				setOptimistic(target);
				let landedNow = false;
				try {
					landedNow = target === baseValue ? await form.unset("onReject") : await form.set("onReject", target);
				} catch (_writeFailure) {
					landedNow = false;
				}
				setPending(false);
				setOptimistic(null);
				if (landedNow) setLanded(target);
				setFailed(!landedNow);
			};
			const stop = value === "stop";
			const tooltip = !writable ? t("readOnly") : t(stop ? "dock.hint.stop" : "dock.hint.continue");
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Tooltip, {
					portal: true,
					label: tooltip,
					side: "top",
					delayMs: 500,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						role: "switch",
						"aria-checked": stop,
						className: `${RejectPolicyDock_module_css_default.trigger} ${pending ? RejectPolicyDock_module_css_default.pending : ""}`,
						"aria-disabled": !writable,
						"aria-busy": pending,
						"aria-label": t("dock.title"),
						onClick: () => {
							onToggle();
						},
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: RejectPolicyDock_module_css_default.glyph,
								"aria-hidden": true,
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconShieldOutlineRegular, { size: 14 })
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: RejectPolicyDock_module_css_default.label,
								children: t("dock.title")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: RejectPolicyDock_module_css_default.mode,
								"data-mode": value,
								children: t(stop ? "dock.mode.stop" : "dock.mode.continue")
							})
						]
					})
				}),
				landed !== null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: RejectPolicyDock_module_css_default.srOnly,
					role: "status",
					children: `${t("dock.title")}: ${t(landed === "stop" ? "dock.mode.stop" : "dock.mode.continue")}`
				}) : null,
				failed ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					className: RejectPolicyDock_module_css_default.error,
					role: "alert",
					children: t("dock.saveFailed")
				}) : null
			] });
		}
		//#endregion
		//#region src/client/locales.ts
		const en = {
			"title": "Reject Policy",
			"description": "Controls how the plugin rewrites the rejection feedback and whether rejecting a tool call also stops the current agent turn.",
			"readOnly": "The settings document is read-only in this deployment; changes here would have no effect.",
			"field.onReject": "Turn-stop on rejection",
			"field.onReject.hint": "When set to stop, a rejected tool call ends the current agent turn (no further LLM call). When set to continue, the model only sees the rewritten rejection message and can continue iterating.",
			"option.stop": "Stop (end turn)",
			"option.continue": "Continue",
			"discard": "Discard",
			"save": "Save",
			"saving": "Saving",
			"saveFailed": "Save did not land; your changes are still staged.",
			"dock.title": "Reject policy",
			"dock.mode.stop": "Stop",
			"dock.mode.continue": "Continue",
			"dock.hint.stop": "A rejected tool call ends the current agent turn. Click to let the agent continue instead — applies immediately.",
			"dock.hint.continue": "The agent continues after a rejected tool call. Click to end the turn on the next rejection instead — applies immediately.",
			"dock.saveFailed": "Switch did not land; try again."
		};
		const zh = {
			"title": "拒绝策略",
			"description": "控制插件如何改写拒绝反馈，以及用户拒绝 tool 调用时是否一并停止当前 agent turn。",
			"readOnly": "当前部署的 settings 文档为只读；此处修改不会生效。",
			"field.onReject": "拒绝时停止 turn",
			"field.onReject.hint": "设为即停后，被拒的 tool 调用会直接结束当前 agent turn（不再发起新一轮 LLM 调用）。设为继续时，模型仅看到改写后的拒绝消息，可继续迭代。",
			"option.stop": "即停（结束本轮）",
			"option.continue": "继续",
			"discard": "放弃",
			"save": "保存",
			"saving": "保存中",
			"saveFailed": "保存未生效；改动暂存中。",
			"dock.title": "拒绝策略",
			"dock.mode.stop": "即停",
			"dock.mode.continue": "继续",
			"dock.hint.stop": "被拒的 tool 调用会直接结束当前 agent turn。点击改为继续迭代（立即生效）。",
			"dock.hint.continue": "被拒后 agent 会继续迭代。点击改为「下次拒绝即停 turn」（立即生效）。",
			"dock.saveFailed": "切换未生效，请重试。"
		};
		//#endregion
		//#region src/client/index.ts
		/** Dictionary namespace owned by these surfaces. */
		const NS = "reject-policy";
		/** Required services: slot registry, locale registry, settings forms. */
		const inject = [
			"slots",
			"locale",
			"configForms"
		];
		/**
		* Client plugin body: register the row configuration page and the
		* composer-dock mode switch.
		* @param ctx - client root context.
		*/
		function apply(ctx) {
			ctx.effect(() => ctx.locale.register(NS, {
				zh,
				en
			}), "reject-policy: card dictionary");
			ctx.effect(() => ctx.configForms.whileServed([REJECT_POLICY_SETTINGS_NAMESPACE], () => ctx.slots.inject("plugins.row.config", () => ctx.slots.register({
				name: "plugins.row.config",
				key: REJECT_POLICY_ROW_CONFIG_KEY,
				locale: NS
			}, RejectPolicyCard))), "reject-policy: plugins row config page");
			ctx.effect(() => ctx.configForms.whileServed([REJECT_POLICY_SETTINGS_NAMESPACE], () => ctx.slots.inject("conversation.input.left", () => ctx.slots.register({
				name: "conversation.input.left",
				id: "reject-policy",
				order: 20,
				locale: NS,
				inject: () => ({ form: ctx.configForms.get(REJECT_POLICY_SETTINGS_NAMESPACE) })
			}, RejectPolicyDock))), "reject-policy: composer mode chip");
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});

//# sourceMappingURL=client.js.map