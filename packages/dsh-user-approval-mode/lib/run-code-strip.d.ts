/**
 * The run_code evidence splitter: separate gated `tools.*` sub-calls from
 * the rest of a program before the smart classifier sees it.
 *
 * A `run_code` program mixes two kinds of code:
 *
 * - `tools.*` sub-calls, each of which re-enters the approval gate at
 *   execution time under its real tool name with its real argument values
 *   (ADR 0004) — the classifier reviewing the program is NOT their
 *   reviewer, and sub-call content distracts it into re-judging calls that
 *   have their own gate;
 * - everything else — imports, direct calls, data assembly — the direct
 *   effects only this classifier can judge.
 *
 * This module splits the program along that line: the classifier's
 * `command` carries only the direct code, with each stripped sub-call
 * replaced by a `[gated sub-call]` marker so the surrounding program shape
 * and data flow stay readable (`const r = [gated sub-call]` keeps `r` a
 * visible origin, unlike deleting the statement).
 *
 * The split is trustworthy only when every syntactic `tools.x(...)` call
 * really dispatches to the ambient sub-call binding. A program that could
 * divert it — a binding named `tools` (gate shadow rule), a bare `eval` /
 * `Function` reference, a dynamic `import()`, any member-target
 * assignment / update / delete (covers `globalThis.tools = …` and
 * `__proto__` writes), or the object-reflection hijack surfaces
 * (`Object.assign`, `Object.defineProperty`, `Reflect.set`, …) — is NOT
 * split: the classifier sees the raw program. Every abort fails safe:
 * not splitting only means the classifier sees more, never less.
 *
 * The splitter recognizes, it does not guess; it is a noise reducer, not
 * a security boundary — the hard boundary under PTC remains the sandbox
 * (ADR 0004). It never runs in request / auto-edit, whose top-level ask
 * shows the user the real program, and it never alters the danger-list
 * match text, the session-memory key, or the `[code: …]` preview: those
 * all keep the original source.
 */
/** What the splitter concluded about one program. */
export interface RunCodeStripResult {
    /** The text to hand the classifier: the split program, or the original
     *  program when the splitter aborted (or found nothing to strip). */
    readonly text: string;
    /** How many outermost sub-calls were replaced by markers. */
    readonly stripped: number;
    /** Why the program was NOT split; `undefined` when the split ran. */
    readonly aborted: RunCodeStripAbort | undefined;
}
/** Conservative abort reasons. Each means "the split could be unsound, so
 * the classifier gets the raw program instead". */
export type RunCodeStripAbort = 'unparseable' | 'shadow' | 'eval' | 'dynamic-import' | 'member-write' | 'hijack-call' | 'internal-error';
/** The marker replacing each stripped sub-call. */
export declare const GATED_SUBCALL_MARKER = "[gated sub-call]";
/**
 * Split one `run_code` program: replace every plain `tools.x(…)` (or
 * `await tools.x(…)`) sub-call with `[gated sub-call]`, keeping the rest
 * of the source byte-identical.
 *
 * Deterministic and total: any doubt aborts to the original text, so a
 * call site can use `text` unconditionally.
 */
export declare function stripGatedSubcalls(program: string): RunCodeStripResult;
//# sourceMappingURL=run-code-strip.d.ts.map