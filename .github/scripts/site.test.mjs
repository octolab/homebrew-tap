import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { actionsReport, builtErrors, catalogErrors, expectedSite, pagesCheck, readManifest, settingsCheck, showcaseSite, workflowsReport } from './site.mjs'

const pages = { cname: 'brew.octolab.org', https_enforced: true, build_type: 'workflow' }

test('the expected site follows the custom domain, or the default one', () => {
  assert.equal(expectedSite(pages, 'octolab/homebrew-tap'), 'https://brew.octolab.org/')
  assert.equal(expectedSite(null, 'OctoLab/homebrew-tap'), 'https://octolab.github.io/homebrew-tap/')
  assert.equal(expectedSite(null, 'octolab/octolab.github.io'), 'https://octolab.github.io/')
})

test('the Pages URL must match settings.json, and the site of hugs.json too', () => {
  const site = 'https://brew.octolab.org'
  assert.deepEqual(pagesCheck('https://brew.octolab.org', pages, 'octolab/homebrew-tap', site), [])
  assert.match(pagesCheck('https://octolab.github.io/homebrew-tap/', pages, 'octolab/homebrew-tap', site)[0], /expects https:\/\/brew\.octolab\.org\//)
  assert.match(pagesCheck('', pages, 'octolab/homebrew-tap', site)[0], /no Pages base URL/)
  assert.match(pagesCheck('https://brew.octolab.org/', pages, 'octolab/homebrew-tap', 'https://tap.example.org')[0], /hugs\.json gives the site https:\/\/tap\.example\.org/)
  assert.equal(showcaseSite(join(import.meta.dirname, '../..')), site)
})

test('Pages settings: source, domain and HTTPS enforcement', () => {
  assert.deepEqual(settingsCheck({ ...pages }, pages, 'o/r'), [])
  const errors = settingsCheck({ build_type: 'legacy', cname: null, https_enforced: false }, pages, 'o/r')
  assert.equal(errors.length, 3)
  assert.match(errors[2], /HTTPS enforcement is off/)
  assert.deepEqual(settingsCheck({ build_type: 'legacy' }, null, 'o/r'), [])
})

const items = [
  { name: 'sushi', token: 'octolab/tap/sushi', version: '0.3.1' },
  { name: 'tool', token: 'octolab/tap/tool', version: '1.2.3' },
]
const entry = (name, version, kind = 'formula') => ({ name, version: `v${version}`, page: `catalog/${name}/`, install: [{ id: 'brew', command: `brew install --${kind} octolab/tap/${name}` }] })

test('the index must show each package at the version of its file, with its page and command', () => {
  assert.deepEqual(catalogErrors({ items: [entry('sushi', '0.3.1', 'cask'), entry('tool', '1.2.3')] }, items, 'https://x/'), [])
  // v1.2.30 is not v1.2.3
  const errors = catalogErrors({ items: [entry('sushi', '0.3.0', 'cask'), entry('tool', '1.2.30')] }, items, 'https://x/')
  assert.equal(errors.length, 2, errors.join('\n'))
  assert.match(errors[0], /octolab\/tap\/sushi is shown at v0\.3\.0, the tap has v0\.3\.1/)
  assert.match(errors[1], /octolab\/tap\/tool is shown at v1\.2\.30, the tap has v1\.2\.3/)
  assert.match(catalogErrors({ items: [entry('tool', '1.2.3')] }, items, 'https://x/')[0], /sushi is not in the index/)
  // the command of another package does not count: octolab/tap/toolkit is not octolab/tap/tool
  const other = { ...entry('tool', '1.2.3'), install: [{ id: 'brew', command: 'brew install --formula octolab/tap/toolkit' }], page: null }
  assert.deepEqual(catalogErrors({ items: [other] }, items.slice(1), 'https://x/'), ['https://x/: octolab/tap/tool has no page', 'https://x/: octolab/tap/tool has no install command'])
})

function built(files) {
  const dir = mkdtempSync(join(tmpdir(), 'site-'))
  const manifest = {}
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
    manifest[`https://brew.example.org/${path}`] = createHash('sha256').update(text).digest('hex')
  }
  return { dir, manifest }
}

test('the build must be its manifest and show every package with a page', () => {
  const index = JSON.stringify({ items: [entry('sushi', '0.3.1', 'cask'), entry('tool', '1.2.3')] })
  const { dir, manifest } = built({ 'index.html': '<p>', 'index.json': index, 'catalog/sushi/index.html': '<p>', 'catalog/tool/index.html': '<p>' })
  try {
    assert.deepEqual(builtErrors(dir, manifest, items, 'https://brew.example.org'), [])
    // a page of the index that is not written, a file out of the manifest, a changed file, a file never written
    rmSync(join(dir, 'catalog/tool/index.html'))
    writeFileSync(join(dir, 'extra.txt'), 'x')
    writeFileSync(join(dir, 'index.html'), '<p>changed')
    const errors = builtErrors(dir, { ...manifest, 'https://brew.example.org/gone.txt': '0' }, items, 'https://brew.example.org')
    assert.deepEqual(errors, [
      'extra.txt: written, but not in the manifest',
      'index.html: its SHA-256 is not the one of the manifest',
      'https://brew.example.org/catalog/tool/index.html: in the manifest, but not written',
      'https://brew.example.org/gone.txt: in the manifest, but not written',
      'https://brew.example.org/catalog/tool/: the page of octolab/tap/tool is not written',
    ])
    assert.match(builtErrors(dir, manifest, items, 'https://brew.other.org')[0], /is outside https:\/\/brew\.other\.org\//)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('an empty or missing manifest fails with its reason, not as JSON', () => {
  const dir = mkdtempSync(join(tmpdir(), 'manifest-'))
  try {
    writeFileSync(join(dir, 'empty.json'), '')
    writeFileSync(join(dir, 'none.json'), '{}')
    writeFileSync(join(dir, 'one.json'), '{"https://x/index.html":"0"}')
    assert.throws(() => readManifest(join(dir, 'empty.json')), /empty or missing/)
    assert.throws(() => readManifest(join(dir, 'gone.json')), /empty or missing/)
    assert.throws(() => readManifest(join(dir, 'none.json')), /names no file/)
    assert.deepEqual(readManifest(join(dir, 'one.json')), { 'https://x/index.html': '0' })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the report of the workflows wants each active', () => {
  const wf = (file, state) => ({ name: file.replace('.yml', ''), path: `.github/workflows/${file}`, state })
  assert.deepEqual(workflowsReport([wf('cd.docs.yml', 'active')], 'o/r'), [['ok', 'cd.docs is active']])
  const off = workflowsReport([wf('cd.docs.yml', 'disabled_inactivity')], 'o/r')
  assert.equal(off[0][0], 'fail')
  assert.match(off[0][1], /gh workflow enable cd\.docs\.yml -R o\/r/)
  assert.deepEqual(workflowsReport([wf('ci.gone.yml', 'deleted')], 'o/r'), [])
})

test('the report of SHA pinning compares GitHub with settings.json', () => {
  assert.deepEqual(actionsReport({ sha_pinning_required: true }, { sha_pinning_required: true }, 'o/r').map(([s]) => s), ['ok'])
  const off = actionsReport({ enabled: true, allowed_actions: 'all', sha_pinning_required: false }, { sha_pinning_required: true }, 'o/r')
  assert.equal(off[0][0], 'fail')
  assert.match(off[0][1], /gh api -X PUT repos\/o\/r\/actions\/permissions -F enabled=true -f allowed_actions=all -F sha_pinning_required=true/)
  assert.deepEqual(actionsReport({}, {}, 'o/r'), [])
})

test('the workflows of the hub pin every uses: by a commit SHA with its version', () => {
  const dir = join(import.meta.dirname, '../workflows')
  const files = [...readdirSync(dir).filter((f) => f.endsWith('.yml')).map((f) => join(dir, f)), ...['notify', 'reader'].map((name) => join(import.meta.dirname, '../actions', name, 'action.yml'))]
  const bad = files.flatMap((f) => readFileSync(f, 'utf8').split('\n').filter((l) => /^\s*(- )?uses:/.test(l) && !/uses: \.\//.test(l) && !/@[0-9a-f]{40} # v\d+\.\d+\.\d+$/.test(l)).map((l) => `${f}: ${l.trim()}`))
  assert.deepEqual(bad, [])
  assert.equal(JSON.parse(readFileSync(join(import.meta.dirname, '../settings.json'), 'utf8')).actions.sha_pinning_required, true)
})

test('template commands must come from the matching secondary plan', () => {
  const entry = { name: 'example', kind: 'template', version: 'v1.0.0', page: 'catalog/example/', record: 'catalog/example/index.json', install: [] }
  const index = { $schema: 'https://example.org/schema/catalog.v1.json', items: [entry] }
  const plan = { primary: { kind: 'create-project' }, ways: [], secondary: { kind: 'install-demo', ways: [{ install: 'brew install --formula acme/tap/example' }] } }
  const record = { name: 'example', channel: 'brew', version: entry.version, plan }
  const check = (card) => catalogErrors(index, [{ name: 'example', version: '1.0.0', token: 'acme/tap/example' }], 'site', new Map([['example', card]]))
  assert.deepEqual(check(record), [])
  assert.ok(check(undefined).length)
  assert.ok(check({ ...record, version: 'v0.1.0' }).length)
  assert.ok(check({ ...record, plan: { ...plan, ways: plan.secondary.ways } }).length)
  plan.secondary.ways[0].install = 'wrong'
  assert.ok(check(record).length)
})
