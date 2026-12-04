import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { actionsReport, catalogErrors, expectedSite, pagesCheck, settingsCheck, tapItems, workflowsReport } from './site.mjs'

const pages = { cname: 'brew.octolab.org', https_enforced: true, build_type: 'workflow' }

test('the expected site follows the custom domain, or the default one', () => {
  assert.equal(expectedSite(pages, 'octolab/homebrew-tap'), 'https://brew.octolab.org/')
  assert.equal(expectedSite(null, 'OctoLab/homebrew-tap'), 'https://octolab.github.io/homebrew-tap/')
  assert.equal(expectedSite(null, 'octolab/octolab.github.io'), 'https://octolab.github.io/')
})

test('the Pages URL must match settings.json', () => {
  assert.deepEqual(pagesCheck('https://brew.octolab.org', pages, 'octolab/homebrew-tap'), [])
  assert.match(pagesCheck('https://octolab.github.io/homebrew-tap/', pages, 'octolab/homebrew-tap')[0], /expects https:\/\/brew\.octolab\.org\//)
  assert.match(pagesCheck('', pages, 'octolab/homebrew-tap')[0], /no Pages base URL/)
})

test('Pages settings: source, domain and HTTPS enforcement', () => {
  assert.deepEqual(settingsCheck({ ...pages }, pages, 'o/r'), [])
  const errors = settingsCheck({ build_type: 'legacy', cname: null, https_enforced: false }, pages, 'o/r')
  assert.equal(errors.length, 3)
  assert.match(errors[2], /HTTPS enforcement is off/)
  assert.deepEqual(settingsCheck({ build_type: 'legacy' }, null, 'o/r'), [])
})

test('each card must show its own package at the version of its file', () => {
  const card = (token, version) => `<article class="card" id="x" data-package="${token}" data-version="${version}" data-facets=""><a>v${version}</a><code><span>$</span> brew install --formula ${token}</code></article>`
  const items = [
    { token: 'octolab/tap/sushi', version: '0.3.1' },
    { token: 'octolab/tap/sparkle', version: '0.3.1' },
    { token: 'octolab/tap/tool', version: '1.2.3' },
  ]
  // sparkle shows v0.3.1, which must not cover a stale sushi card; v1.2.30 is not v1.2.3
  const html = card('octolab/tap/sushi', '0.3.0') + card('octolab/tap/sparkle', '0.3.1') + card('octolab/tap/tool', '1.2.30')
  const errors = catalogErrors(html, items, 'https://x/')
  assert.equal(errors.length, 2, errors.join('\n'))
  assert.match(errors[0], /octolab\/tap\/sushi is shown at v0\.3\.0, the tap has v0\.3\.1/)
  assert.match(errors[1], /octolab\/tap\/tool is shown at v1\.2\.30, the tap has v1\.2\.3/)
  assert.deepEqual(catalogErrors(card('octolab/tap/tool', '1.2.3'), items.slice(2), 'https://x/'), [])
  assert.match(catalogErrors('<p>octolab/tap/tool v1.2.3</p>', items.slice(2), 'https://x/')[0], /has no card/)
})

test('the page the build writes passes the check of its own packages', () => {
  const dir = mkdtempSync(join(tmpdir(), 'site-'))
  execFileSync(process.execPath, [fileURLToPath(new URL('../../docs/hub/build.mjs', import.meta.url)), '--out', dir, '--now', '2026-12-05T12:00:00Z'])
  const items = tapItems(fileURLToPath(new URL('../..', import.meta.url)))
  assert.ok(items.length > 0)
  assert.deepEqual(catalogErrors(readFileSync(join(dir, 'index.html'), 'utf8'), items, 'https://x/'), [])
  rmSync(dir, { recursive: true, force: true })
})

test('the report of the workflows compares each with settings.json', () => {
  const wf = (file, state) => ({ name: file.replace('.yml', ''), path: `.github/workflows/${file}`, state })
  const declared = { 'ci.sparkle.yml': { state: 'disabled', reason: 'kept off' } }
  const live = workflowsReport([wf('cd.docs.yml', 'active'), wf('ci.sparkle.yml', 'disabled_manually')], declared, 'o/r')
  assert.deepEqual(live.map(([s]) => s), ['ok', 'ok'])
  const off = workflowsReport([wf('cd.docs.yml', 'disabled_inactivity')], declared, 'o/r')
  assert.equal(off[0][0], 'fail')
  assert.match(off[0][1], /gh workflow enable cd\.docs\.yml -R o\/r/)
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
  const files = [...readdirSync(dir).filter((f) => f.endsWith('.yml')).map((f) => join(dir, f)), join(import.meta.dirname, '../actions/notify/action.yml'), join(import.meta.dirname, '../actions/check/action.yml')]
  const bad = files.flatMap((f) => readFileSync(f, 'utf8').split('\n').filter((l) => /^\s*(- )?uses:/.test(l) && !/uses: \.\//.test(l) && !/@[0-9a-f]{40} # v\d+\.\d+\.\d+$/.test(l)).map((l) => `${f}: ${l.trim()}`))
  assert.deepEqual(bad, [])
  assert.equal(JSON.parse(readFileSync(join(import.meta.dirname, '../settings.json'), 'utf8')).actions.sha_pinning_required, true)
})
