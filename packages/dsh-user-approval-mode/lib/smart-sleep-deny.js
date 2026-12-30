/**
 * Smart-mode hard denial for a single standalone `sleep` command.
 *
 * This is deliberately a tiny, fail-closed textual check, not a shell parser:
 * it matches only a command whose whole (trimmed) text is the literal command
 * word `sleep` followed by whitespace or the end of the text, with no shell
 * metacharacters anywhere. The gate calls it before the sandbox-escalation
 * check and the danger list / five-step smart pipeline, so a standalone sleep
 * is denied outright — no approval prompt, no classifier call, no
 * session-memory read or write, and no structured rejection identity (so the
 * reject policy does not stop the turn).
 *
 * Accepted boundaries: chains, pipes, redirections, substitutions, loops,
 * wrappers (`sudo sleep`, `bash -c "sleep 5"`), absolute paths, and quoted
 * separators all return `false` here and keep the normal flow. Argument
 * contents are unrestricted; quotes are allowed. See
 * docs/adr/0006-smart-single-sleep-deny.md.
 */
/** Characters that disqualify the whole command wherever they appear, even inside quotes. */
const FORBIDDEN_CHARACTERS = new Set([
    ';', '&', '|', '<', '>', '$', '`', '(', ')', '{', '}', '\\', '\n', '\r', '\0',
]);
/**
 * Whether `command` is a single standalone sleep command.
 *
 * @param command - The shell command text extracted from the tool arguments.
 * @returns `true` only when the trimmed text starts with the literal command
 *   word `sleep` followed by whitespace or the end, and contains none of the
 *   forbidden shell metacharacters.
 */
export function isSingleSleepCommand(command) {
    if (typeof command !== 'string')
        return false;
    const trimmed = command.trim();
    if (trimmed.length === 0)
        return false;
    for (const character of trimmed) {
        if (FORBIDDEN_CHARACTERS.has(character))
            return false;
    }
    return /^sleep(?:\s|$)/.test(trimmed);
}
//# sourceMappingURL=smart-sleep-deny.js.map