/**
 * Locales for the reject-policy client surfaces.
 *
 * One namespace (`reject-policy`) covering two surfaces: the Plugins-page
 * configuration card (`field.*` / option / save copy) and the composer-dock
 * switch (`dock.*`). zh + en shipped; extend by adding the same key to
 * both `en` and `zh`.
 */
export type RejectPolicyKey = keyof typeof en;
export declare const en: {
    readonly title: "Reject Policy";
    readonly description: "Controls how the plugin rewrites the rejection feedback and whether rejecting a tool call also stops the current agent turn.";
    readonly readOnly: "The settings document is read-only in this deployment; changes here would have no effect.";
    readonly 'field.onReject': "Turn-stop on rejection";
    readonly 'field.onReject.hint': "When set to stop, a rejected tool call ends the current agent turn (no further LLM call). When set to continue, the model only sees the rewritten rejection message and can continue iterating.";
    readonly 'option.stop': "Stop (end turn)";
    readonly 'option.continue': "Continue";
    readonly discard: "Discard";
    readonly save: "Save";
    readonly saving: "Saving";
    readonly saveFailed: "Save did not land; your changes are still staged.";
    readonly 'dock.title': "Reject policy";
    readonly 'dock.mode.stop': "Stop";
    readonly 'dock.mode.continue': "Continue";
    readonly 'dock.hint.stop': "A rejected tool call ends the current agent turn. Click to let the agent continue instead — applies immediately.";
    readonly 'dock.hint.continue': "The agent continues after a rejected tool call. Click to end the turn on the next rejection instead — applies immediately.";
    readonly 'dock.saveFailed': "Switch did not land; try again.";
};
export declare const zh: {
    readonly title: "拒绝策略";
    readonly description: "控制插件如何改写拒绝反馈，以及用户拒绝 tool 调用时是否一并停止当前 agent turn。";
    readonly readOnly: "当前部署的 settings 文档为只读；此处修改不会生效。";
    readonly 'field.onReject': "拒绝时停止 turn";
    readonly 'field.onReject.hint': "设为即停后，被拒的 tool 调用会直接结束当前 agent turn（不再发起新一轮 LLM 调用）。设为继续时，模型仅看到改写后的拒绝消息，可继续迭代。";
    readonly 'option.stop': "即停（结束本轮）";
    readonly 'option.continue': "继续";
    readonly discard: "放弃";
    readonly save: "保存";
    readonly saving: "保存中";
    readonly saveFailed: "保存未生效；改动暂存中。";
    readonly 'dock.title': "拒绝策略";
    readonly 'dock.mode.stop': "即停";
    readonly 'dock.mode.continue': "继续";
    readonly 'dock.hint.stop': "被拒的 tool 调用会直接结束当前 agent turn。点击改为继续迭代（立即生效）。";
    readonly 'dock.hint.continue': "被拒后 agent 会继续迭代。点击改为「下次拒绝即停 turn」（立即生效）。";
    readonly 'dock.saveFailed': "切换未生效，请重试。";
};
//# sourceMappingURL=locales.d.ts.map