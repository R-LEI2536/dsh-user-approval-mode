/**
 * Unit tests for the read-only basic-command fast-path parser.
 *
 * `matchReadOnlyCommand` is the whole safety story of this layer: it decides
 * which `pwd` / `ls` / `find` / `wc` / `grep` / `head` chains stop prompting
 * under request / auto-edit and which ones skip the smart-mode LLM call. The
 * negative table matters more than the positive one — every entry there is a
 * command that must keep asking, and the parser is deliberately biased
 * towards `undefined`.
 *
 * The new layer is independent of the read-only git layer: a mixed chain
 * such as `git status && wc -l file` must match NEITHER. The git layer owns
 * `pwd` in a chain that also contains a git link, so `git status && pwd`
 * stays in the DENIED table here. `find` is checked position by position
 * against a whitelist, so an action word consumed as a one-argument
 * predicate's operand passes while the same word as a standalone action fails.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { matchReadOnlyCommand } from '../src/read-only-commands.ts'
import { Config } from '../src/index.ts'

/** Commands that must match, with the label the decision log will carry. */
const ALLOWED: ReadonlyArray<readonly [string, string]> = [
  ['pwd', 'pwd'],
  ['pwd -P', 'pwd'],
  ['  pwd -P  ', 'pwd'],
  ['pwd\t-L', 'pwd'],
  ['ls', 'ls'],
  ['ls -la /tmp', 'ls'],
  ['ls "dir name"', 'ls'],
  ["ls 'dir name'", 'ls'],
  ['ls dir"name"', 'ls'],
  ['wc', 'wc'],
  ['wc -l README.md', 'wc'],
  ['wc -w -c -m -L README.md', 'wc'],
  ['wc -c -- README.md', 'wc'],
  ['wc --files0-from=list', 'wc'],
  ['wc -l "dir name/file"', 'wc'],
  ['grep pattern file', 'grep'],
  ['grep -n "needle" src/index.ts', 'grep'],
  ['grep -r --include="*.ts" pattern .', 'grep'],
  ['grep -- -x file', 'grep'],
  ['head file', 'head'],
  ['head -n 20 README.md', 'head'],
  ['head -c 100 "dir name/file"', 'head'],
  ['head --lines=5 file', 'head'],
  ['echo', 'echo'],
  ['echo hello world', 'echo'],
  ['echo "=== x ==="', 'echo'],
  ['find .', 'find'],
  ['find . -maxdepth 2 -type f -name "*.md"', 'find'],
  ['find . -name "-delete"', 'find'],
  ['find . -type f -name "*.ts" -print0', 'find'],
  ['find . -name x -prune -o -print', 'find'],
  ['find -H . -name "*.md"', 'find'],
  ['find -L -P . -true', 'find'],
  ['find . -newermt 2020-01-01 -type f', 'find'],
  ['find . -name x -not -empty -print', 'find'],
  ['find . ! -name x -o -name y', 'find'],
  ['find . -printf "%p"', 'find'],
  ['find -name "*.md"', 'find'],
  ['find src test -name "*.ts"', 'find'],
  ['pwd && echo "=== x ===" && ls && find . -name "*.ts"', 'pwd + echo + ls + find'],
  ['pwd && wc -l src/index.ts && echo done', 'pwd + wc + echo'],
  ['ls | head', 'ls + head'],
  ['wc -l file | head', 'wc + head'],
  ['grep -n x file | head -n 5', 'grep + head'],
  ['pwd;ls', 'pwd + ls'],
  ['pwd || ls', 'pwd + ls'],
  ['pwd | ls', 'pwd + ls'],
  ['pwd\nls', 'pwd + ls'],
]

/** Commands that must NOT match — the parser stays out and the gate asks. */
const DENIED: readonly string[] = [
  // Not a usable command string at all.
  '', '   ',

  // Empty segments / trailing or leading separators.
  'pwd &&', '&& pwd', 'pwd ; ; ls', 'pwd &&   && ls', 'pwd &',
  'ls;', ';ls', 'ls && ', 'ls && && pwd',

  // Not one of the literal command words (prefixes, paths, quotes, wrappers).
  'cat /etc/passwd',
  'sed -n 1p file',
  'printf x',
  'cd / && ls',
  'sudo ls',
  '/bin/ls',
  '"ls" -la',
  "'ls' -la",
  'ec"ho" x',
  'ls"x" -la',
  'lsfoo',
  'sudo wc',
  '/usr/bin/wc',
  '"wc" -l',
  'wcfoo',
  'env ls',
  'sh -c "ls"',
  'FOO=1 ls',
  'sudo grep x file',
  '/bin/grep x file',
  '"grep" x file',
  'grepfoo x',
  'sudo head -1 file',
  '/usr/bin/head -1 file',
  '"head" -1 file',
  'headfoo',

  // Shell syntax refused for the whole text.
  'ls > out',
  'ls >> out',
  'ls < in',
  'ls 2>&1',
  'pwd > out',
  'wc -l < file',
  'wc -l file > out',
  'grep x file > out',
  'head -1 file > out',
  'ls $(pwd)',
  'ls `pwd`',
  'ls (a)',
  'ls {a,b}',
  'ls a\\ b',
  'ls a\rb',
  'ls a\u0000b',
  'find . \\( -name x \\)',
  'find . -printf "%p\\n"',
  'find . -exec ls {} \\;',

  // Chains with a non-basic link, including mixed git/basic chains. `pwd`
  // stays denied here when a git link is present; the git layer owns it.
  'ls | cat',
  'wc -l file | cat',
  'grep x file | cat',
  'head -1 file | cat',
  'git log | head',
  'ls & rm -rf /',
  'pwd; rm -rf /',
  'pwd && rm -rf /',
  'pwd && git status',
  'git status && pwd',
  'git status && wc -l file',
  'git status',

  // Quote handling.
  'ls "dir',
  "ls 'dir",
  'wc -l "file',
  'grep "x',
  'head -n 5 "file',
  'echo "x',
  'pwd "x',
  'find . -name "*.md',
  'find . -name "a;b"',
  'find . -name "a&b"',
  'find . -name "a|b"',
  'find . -name "a\nb"',
  'ls "a;b"',

  // find: write / execute actions and global options not in the whitelist.
  'find . -delete',
  'find . -exec ls {} +',
  'find . -execdir ls {} +',
  'find . -ok ls {} ;',
  'find . -okdir ls {} ;',
  'find . -fprint out',
  'find . -fprint0 out',
  'find . -fprintf out x',
  'find . -fls out',
  'find . -D tree',
  'find . -O3',
  'find . -files0-from list',
  'find . -name x -delete',
  'find . -name x -exec ls {} ;',
  'find . -name x -execdir ls {} +',
  'find . -name x -ok ls {} ;',
  'find . -name x -okdir ls {} ;',
  'find . -name x -fprint out',
  'find . -name x -fprint0 out',
  'find . -name x -fprintf out %p',
  'find . -name x -fls out',
  'find . -name x -D tree',
  'find . -name x -O3',
  'find . -name x -files0-from list',

  // find: quoted action words still act when not consumed by an operand.
  'find . "-delete"',

  // find: missing arguments, unknown predicates and abbreviations.
  'find',
  'find -H',
  'find . -name',
  'find . -type',
  'find . -maxdepth',
  'find . -newermt',
  'find . -foo',
  'find . -nam x',
  'find . -maxdep 2',
  'find . -newerzz 2020',
]

test('matchReadOnlyCommand: matches the read-only forms with a log label', () => {
  for (const [command, label] of ALLOWED) {
    assert.equal(matchReadOnlyCommand(command), label, `expected a match: ${JSON.stringify(command)}`)
  }
})

test('matchReadOnlyCommand: refuses everything else', () => {
  for (const command of DENIED) {
    assert.equal(matchReadOnlyCommand(command), undefined, `expected no match: ${JSON.stringify(command)}`)
  }
})

test('matchReadOnlyCommand: returns undefined for a missing command', () => {
  assert.equal(matchReadOnlyCommand(undefined), undefined)
})

test('readOnlyCommands: the schema default is true and the field is volatile', () => {
  // The field is `.volatile()` (a user-editable settings switch), so the
  // resolved value comes through `.get()`. A plain field has no `.get()`.
  const resolved = Config({}) as unknown as { readOnlyCommands: { get(): boolean } }
  assert.equal(resolved.readOnlyCommands.get(), true)
})
