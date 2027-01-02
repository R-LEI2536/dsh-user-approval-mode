/**
 * Pins the plugin's shipped default tool-family lists.
 *
 * The four lists are data, not logic — but they ARE the plugin's user-visible
 * default behaviour: a deployment that never configures them runs with exactly
 * these names, and the settings page's Reset button falls back to them. A
 * silent edit here therefore changes what every unconfigured install allows,
 * so it should never happen as a side effect of another change.
 *
 * The values are read through the real `Config` schema (`Config({})` resolves
 * defaults) instead of a copy of the arrays, so the test can only pass when
 * the schema itself carries them. The four list fields are `.volatile()`, and
 * the cordis wrapper exposes the resolved default through `.get()`.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { Config } from '../src/index.ts'

type ListField = 'editTools' | 'shellTools' | 'readOnlyTools' | 'autoAllowTools'

/** Resolved (default-applied) value of one volatile list field. */
function defaultList(field: ListField): readonly string[] {
  const resolved = Config({}) as unknown as Record<ListField, { get(): readonly string[] }>
  return resolved[field].get()
}

test('defaults: the three family lists are non-empty, deduplicated and mutually exclusive', () => {
  const families = [
    defaultList('editTools'),
    defaultList('shellTools'),
    defaultList('readOnlyTools'),
  ]
  for (const list of families) {
    assert.ok(list.length > 0, 'a family default must not be empty')
    assert.equal(new Set(list).size, list.length, `duplicate entry in: ${list.join(', ')}`)
  }
  for (let i = 0; i < families.length; i++) {
    for (let j = i + 1; j < families.length; j++) {
      const overlap = families[i].filter(name => families[j].includes(name))
      assert.deepEqual(overlap, [], 'family lists must stay disjoint — overlap would change classification')
    }
  }
})

test('defaults: the auto-allow list is non-empty and deduplicated', () => {
  const list = defaultList('autoAllowTools')
  assert.ok(list.length > 0)
  assert.equal(new Set(list).size, list.length, `duplicate entry in: ${list.join(', ')}`)
})

test('defaults: common DSH tools ship as defaults (not left to each deployment)', () => {
  for (const name of ['update_goal']) {
    assert.ok(defaultList('editTools').includes(name), `editTools must default to include ${name}`)
  }
  for (const name of ['list_subagent_models', 'schedule_list', 'schedule_view', 'working_directory', 'list_agents', 'job_list', 'get_goal']) {
    assert.ok(defaultList('readOnlyTools').includes(name), `readOnlyTools must default to include ${name}`)
  }
  for (const name of ['job_output', 'skill', 'subagent', 'subagent_fork', 'present', 'wait_agent', 'send_message', 'job_kill', 'team_task_create', 'team_task_get', 'team_task_update', 'team_task_list']) {
    assert.ok(defaultList('autoAllowTools').includes(name), `autoAllowTools must default to include ${name}`)
  }
})

test('defaults: create_worktree ships in the edit family, not auto-allowed', () => {
  // The experimental worktree tool creates a new Git branch and checkout under
  // the session's existing write policy, then switches the session directory.
  // That is a local write action: request mode must still ask for it, so it
  // belongs in editTools (allowed by auto-edit and smart) and not in
  // readOnlyTools or autoAllowTools.
  assert.ok(defaultList('editTools').includes('create_worktree'), 'editTools must default to include create_worktree')
  for (const field of ['shellTools', 'readOnlyTools'] as const) {
    assert.ok(!defaultList(field).includes('create_worktree'), `create_worktree must not ship in ${field}`)
  }
  assert.ok(!defaultList('autoAllowTools').includes('create_worktree'), 'create_worktree must not ship auto-allowed')
})

test('defaults: apply_patch ships in the edit family, not auto-allowed', () => {
  // DSH 0.4 resolves `applyPatch` from `edit` (on by default), so the tool is
  // registered on a default install. Keep it in the edit family so auto-edit
  // treats it like write/edit instead of falling through to unclassified: ask.
  assert.ok(defaultList('editTools').includes('apply_patch'), 'editTools must default to include apply_patch')
  for (const field of ['shellTools', 'readOnlyTools'] as const) {
    assert.ok(!defaultList(field).includes('apply_patch'), `apply_patch must not ship in ${field}`)
  }
  assert.ok(!defaultList('autoAllowTools').includes('apply_patch'), 'apply_patch must not ship auto-allowed')
})

test('defaults: file-producing office tools ship edit, office_render ships read-only', () => {
  // office_convert and office_recalculate produce a new output file in the
  // Office kit output store (the model copies it with the shell), so they are
  // write actions and ship in the edit family. office_render returns images
  // only and writes no file, so it ships read-only.
  for (const name of ['office_convert', 'office_recalculate']) {
    assert.ok(defaultList('editTools').includes(name), `editTools must default to include ${name}`)
    assert.ok(!defaultList('readOnlyTools').includes(name), `${name} must not ship in readOnlyTools`)
  }
  assert.ok(defaultList('readOnlyTools').includes('office_render'), 'readOnlyTools must default to include office_render')
  assert.ok(!defaultList('editTools').includes('office_render'), 'office_render must not ship in editTools')
  for (const field of ['shellTools', 'autoAllowTools'] as const) {
    const overlap = defaultList(field).filter(name => name.startsWith('office_'))
    assert.deepEqual(overlap, [], `office_* tools must not appear in ${field}`)
  }
})

test('defaults: the retired reMe tool no longer ships in any list', () => {
  // reMe is offline (the name has 0 hits in the 0.2.2-rc.3 host tree) and was
  // an inert entry for several releases. The removal is deliberate — pin it so
  // the name cannot silently return.
  for (const field of ['editTools', 'shellTools', 'readOnlyTools', 'autoAllowTools'] as const) {
    assert.ok(!defaultList(field).includes('reme_search'), `reme_search must not ship in ${field}`)
  }
})

test('defaults: all 17 dsh-mnemon tools ship auto-allowed', () => {
  // dsh-mnemon (a dshmarket plugin, not an official @deepseek-ai package) is a
  // deliberate compatibility default: memory-enabled sessions never prompt for
  // their tools. Hosts without the plugin are unaffected — a list entry for an
  // unregistered tool name is inert.
  const MNEMON_TOOLS = [
    'mnemon_document_create', 'mnemon_document_manage', 'mnemon_document_search',
    'mnemon_forget', 'mnemon_link', 'mnemon_memory_bodies', 'mnemon_memory_body_create',
    'mnemon_memory_body_merge', 'mnemon_memory_body_update', 'mnemon_recall',
    'mnemon_related', 'mnemon_remember', 'mnemon_runtime_memory', 'mnemon_status',
    'mnemon_subagent_result', 'mnemon_view_action', 'mnemon_view_route',
  ]
  assert.equal(MNEMON_TOOLS.length, 17)
  const list = defaultList('autoAllowTools')
  for (const name of MNEMON_TOOLS) {
    assert.ok(list.includes(name), `autoAllowTools must default to include ${name}`)
  }
  for (const family of ['editTools', 'shellTools', 'readOnlyTools'] as const) {
    const overlap = defaultList(family).filter(name => name.startsWith('mnemon_'))
    assert.deepEqual(overlap, [], `mnemon_* tools must not appear in ${family}`)
  }
})

test('defaults: all five timeline tools ship auto-allowed', () => {
  // The Timeline plugin (the experimental timeline package in DSH) replaces
  // Todo with five planning tools. They only touch session-local plan state,
  // never files or the shell, so a deployment should not prompt for them at
  // every checkpoint. Hosts without the plugin are unaffected: an unregistered
  // name never matches.
  const TIMELINE_TOOLS = [
    'timeline_tree', 'timeline_tasks', 'timeline_pull', 'timeline_read', 'timeline_reply',
  ]
  const list = defaultList('autoAllowTools')
  for (const name of TIMELINE_TOOLS) {
    assert.ok(list.includes(name), `autoAllowTools must default to include ${name}`)
  }
  for (const family of ['editTools', 'shellTools', 'readOnlyTools'] as const) {
    const overlap = defaultList(family).filter(name => name.startsWith('timeline_'))
    assert.deepEqual(overlap, [], `timeline_* tools must not appear in ${family}`)
  }
})

test('defaults: run_code ships auto-allowed as the PTC transport', () => {
  // PTC agent-preset sessions expose only `run_code` to the model, and its
  // program's `tools.*` sub-calls re-enter the same `tools/pre-execute`
  // waterfall under their real names. Auto-allowing the transport is therefore
  // what keeps request/auto-edit/smart from prompting once per program while
  // still classifying every real action. Removing the name from the configured
  // list (settings page or cordis base) restores the per-program prompt.
  assert.ok(defaultList('autoAllowTools').includes('run_code'), 'autoAllowTools must default to include run_code')
  for (const family of ['editTools', 'shellTools', 'readOnlyTools'] as const) {
    assert.ok(!defaultList(family).includes('run_code'), `run_code is a transport, not a ${family} member`)
  }
})

test('defaults: the previously shipped names are all still covered', () => {
  for (const name of ['write', 'edit', 'str_replace_editor']) {
    assert.ok(defaultList('editTools').includes(name), `dropped editTools default: ${name}`)
  }
  for (const name of ['bash', 'pwsh', 'tool:bash', 'tool:pwsh']) {
    assert.ok(defaultList('shellTools').includes(name), `dropped shellTools default: ${name}`)
  }
  for (const name of ['read', 'glob', 'grep', 'read_image', 'list_directory', 'todo_write']) {
    assert.ok(defaultList('readOnlyTools').includes(name), `dropped readOnlyTools default: ${name}`)
  }
  for (const name of ['ask_user_question', 'exit_plan_mode']) {
    assert.ok(defaultList('autoAllowTools').includes(name), `dropped autoAllowTools default: ${name}`)
  }
})
