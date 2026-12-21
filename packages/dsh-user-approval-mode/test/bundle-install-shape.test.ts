/**
 * Pins the root bundle manifest shape needed by GitHub installs.
 *
 * A git-hosted root package is packed as-is: `workspace:*` dependency ranges
 * survive that pack and then fail in a consuming profile whose workspace has
 * only the profile package, while relative `file:` dependencies resolve
 * inside the root archive. The root `files` whitelist must therefore carry
 * every runtime file of both component packages into that archive.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ROOT_MANIFEST = fileURLToPath(new URL('../../../package.json', import.meta.url))

const COMPONENT_FILES: Record<string, readonly string[]> = {
  'dsh-user-approval-mode': [
    'packages/dsh-user-approval-mode/package.json',
    'packages/dsh-user-approval-mode/lib',
    'packages/dsh-user-approval-mode/locale',
    'packages/dsh-user-approval-mode/icon.svg',
    'packages/dsh-user-approval-mode/skills',
  ],
  'dsh-user-approval-reject': [
    'packages/dsh-user-approval-reject/package.json',
    'packages/dsh-user-approval-reject/lib',
    'packages/dsh-user-approval-reject/locale',
    'packages/dsh-user-approval-reject/icon.svg',
  ],
}

test('root bundle depends on components with packed file: ranges', () => {
  const manifest = JSON.parse(readFileSync(ROOT_MANIFEST, 'utf8')) as {
    name?: unknown
    files?: unknown
    dependencies?: Record<string, unknown>
  }
  assert.equal(manifest.name, 'dsh-approval-policy-bundle', 'root bundle name must stay distinct from the official @deepseek-ai/dsh-user-approval package')
  assert.ok(Array.isArray(manifest.files), 'root package.json must declare a files whitelist')
  for (const [name, files] of Object.entries(COMPONENT_FILES)) {
    assert.equal(
      manifest.dependencies?.[name],
      `file:packages/${name}`,
      `root dependency ${name} must use a relative file: range so git-hosted installs resolve it inside the archive`,
    )
    for (const file of files) {
      assert.ok(
        manifest.files.includes(file),
        `root files whitelist must include ${file} so the tarball carries ${name}`,
      )
    }
  }
})
