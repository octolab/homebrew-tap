#!/usr/bin/env node
// The build scenarios of the site, one command each, from the repository root,
// without the network: the build reads only the records, their neighbors and
// the files of history.
//
//   node docs/hub/scenarios.mjs today            the working tree: the first filling of brew-action, with neighbours and history
//   node docs/hub/scenarios.mjs states           as-is, mixed and target; mixed and target with neighbors and history
//   node docs/hub/scenarios.mjs describe-failed  describe refused harness: its record of generation 1 next to the new forms
//   node docs/hub/scenarios.mjs no-neighbours    target with every neighbors taken out: no block of a neighbour, the page builds
//   node docs/hub/scenarios.mjs stale            a release in the tap before its record: the record's slogan, release and neighbours wait
//   node docs/hub/scenarios.mjs revoked          a package revoked by brew-action: deprecate! "revoked…", no card and no page
//   node docs/hub/scenarios.mjs empty            a tap without packages and records
//   node docs/hub/scenarios.mjs all
//
// The sites go to docs/hub/out/<scenario>/ (ignored by git); open
// docs/hub/out/<scenario>/index.html in a browser, no server needed.
// Each scenario checks its own outcome and exits 1 on a failure.

import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from './build.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const stubs = join(here, 'stubs')
const out = (name) => join(here, 'out', name)
const NOW = '2026-12-05T12:00:00Z'
let failed = 0

const html = (dir, page = 'index.html') => readFileSync(join(dir, page), 'utf8')
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`)
  if (!ok) failed++
}
const report = (name, model) => {
  const forms = model.packages.reduce((a, p) => ((a[p.profile ?? p.form ?? 'none'] = (a[p.profile ?? p.form ?? 'none'] ?? 0) + 1), a), {})
  const nb = model.packages.reduce((a, p) => a + Object.keys(p.neighbours).length, 0)
  const vs = model.packages.reduce((a, p) => a + p.versions.length, 0)
  console.log(`== ${name}: ${model.packages.length} packages (${Object.entries(forms).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}); neighbours ${nb}; versions ${vs}${model.revoked.length ? `; revoked ${model.revoked.join(', ')}` : ''} -> ${out(name)}/index.html`)
  for (const w of model.warnings) console.log(`   WARN ${w}`)
}
const nbLinks = (dir, page = 'index.html') => (html(dir, page).match(/class="b nb"/g) ?? []).length
// the urls of the neighbours as the records of a state hold them
const recordURLs = (dir) => new Set(readdirSync(join(dir, 'catalog')).flatMap((n) => { try { return Object.values(JSON.parse(readFileSync(join(dir, 'catalog', n, 'index.json'), 'utf8')).neighbors ?? {}).map((l) => l.url) } catch { return [] } }))

// A copy of the tap without git: its package files and the records and
// history of a state.
function tapCopy(state) {
  const dir = mkdtempSync(join(tmpdir(), 'hub-tap-'))
  for (const d of ['Formula', 'Casks']) cpSync(join(root, d), join(dir, d), { recursive: true })
  for (const d of ['catalog', 'history']) if (existsSync(join(stubs, state, d))) cpSync(join(stubs, state, d), join(dir, d), { recursive: true })
  return dir
}

const SCENARIOS = {
  today() {
    const m = build({ tap: root, out: out('today'), now: NOW })
    report('today', m)
    check('today: every package has a derived record of brew-action', m.packages.length === 11 && m.packages.every((p) => p.form === 'core' && p.profile === 'derived'))
    // the working tree is the first filling of brew-action (describe with the
    // links files of the neighbours): the same neighbours as the stubs
    // of target, which take them from the same files
    const stub = build({ tap: root, records: join(stubs, 'target'), out: out('today-stub'), now: NOW })
    check('today: the neighbours of every package are those of the target stubs', m.packages.every((p, i) => JSON.stringify(p.neighbours) === JSON.stringify(stub.packages[i].neighbours)))
    check('today: every package has its versions, the version of its record among them', m.packages.every((p) => p.versions.some((h) => h.tag === p.tag)))
    rmSync(out('today-stub'), { recursive: true, force: true })
    check('today: no warnings', !m.warnings.length, m.warnings.join('; '))
    check('today: nobody waits for a description', !html(out('today')).includes('id="new"'))
  },
  states() {
    for (const state of ['as-is', 'mixed', 'target']) {
      const m = build({ tap: root, records: join(stubs, state), out: out(state), now: NOW })
      report(state, m)
      const page = html(out(state))
      check(`${state}: every package has a record`, m.packages.every((p) => p.form))
      // as-is: describe wrote the records, the history came later
      const ws = state === 'as-is' ? m.warnings.filter((w) => !/no history\//.test(w)) : m.warnings
      check(`${state}: no warnings${state === 'as-is' ? ' but missing history' : ''}`, !ws.length, ws.join('; '))
      check(`${state}: a page per package`, m.packages.every((p) => html(out(state), `${p.name}/index.html`).includes('ALL WAYS TO INSTALL')))
      if (state === 'mixed') check('mixed: only the new forms, indexit and maintainer published', m.packages.every((p) => p.form === 'core') && m.packages.filter((p) => p.profile === 'published').map((p) => p.name).join() === 'indexit,maintainer')
      if (state === 'target') check('target: products grouped by theme', /id="theme-(agents|knowledge|dev-workflow|productivity)"/.test(page))
      if (state === 'as-is') check('as-is: no neighbours and no versions before link --hub and the history', m.packages.every((p) => !Object.keys(p.neighbours).length && !p.versions.length))
      else {
        check(`${state}: every package has its versions, the version of its record among them`, m.packages.every((p) => p.versions.some((h) => h.tag === p.tag)))
        check(`${state}: a page per package lists its versions`, m.packages.every((p) => html(out(state), `${p.name}/index.html`).includes('VERSIONS IN THE TAP')))
        const hrefs = m.packages.flatMap((p) => [...html(out(state), `${p.name}/index.html`).matchAll(/class="b nb" href="([^"]+)"/g)].map((x) => x[1]))
        check(`${state}: every link to a neighbour is a url of the neighbors of its records`, hrefs.length > 0 && hrefs.every((h) => recordURLs(join(stubs, state)).has(h)), `${hrefs.length} links`)
        const mt = m.packages.find((p) => p.name === 'maintainer')
        check(`${state}: maintainer shows install, skills and vanity from its record`, Object.keys(mt.neighbours).join() === 'install,skills,vanity')
      }
    }
  },
  'describe-failed'() {
    const m = build({ tap: root, records: join(stubs, 'describe-failed'), out: out('describe-failed'), now: NOW })
    report('describe-failed', m)
    const h = m.packages.find((p) => p.name === 'harness')
    check('describe-failed: harness keeps its record of generation 1, the others are new forms', h.form === 'gen1' && m.packages.filter((p) => p.name !== 'harness').every((p) => p.form === 'core'))
    check('describe-failed: the page of harness builds from the old form', html(out('describe-failed'), 'harness/index.html').includes('record of generation 1'))
    check('describe-failed: harness shows the repository of its record, no versions and no neighbours', h.repository === 'lifeosm/harness' && h.tag === null && !h.versions.length && !Object.keys(h.neighbours).length)
    check('describe-failed: no warnings about records', !m.warnings.some((w) => w.startsWith('catalog/')))
  },
  'no-neighbours'() {
    const tap = tapCopy('target')
    for (const name of readdirSync(join(tap, 'catalog'))) {
      const f = join(tap, 'catalog', name, 'index.json')
      const { neighbors, ...r } = JSON.parse(readFileSync(f, 'utf8'))
      writeFileSync(f, JSON.stringify(r))
    }
    const m = build({ tap, out: out('no-neighbours'), now: NOW })
    report('no-neighbours', m)
    check('no-neighbours: the page builds with every package', m.packages.length === 11 && html(out('no-neighbours')).includes('id="products"'))
    check('no-neighbours: no badge of a neighbour, on the home page and on any page', nbLinks(out('no-neighbours')) === 0 && m.packages.every((p) => nbLinks(out('no-neighbours'), `${p.name}/index.html`) === 0))
    check('no-neighbours: no warning — no link is no error', !m.warnings.length, m.warnings.join('; '))
    check('no-neighbours: no release notes without a changelog link', !html(out('no-neighbours')).includes('/changelog/'))
    rmSync(tap, { recursive: true, force: true })
  },
  stale() {
    // pulse releases a new version into the tap before its record moves
    const tap = tapCopy('target')
    const formula = join(tap, 'Formula/pulse.rb')
    const text = readFileSync(formula, 'utf8')
    const v = /^\s*version "([^"]+)"/m.exec(text)[1]
    const next = v.replace(/\d+$/, (d) => String(Number(d) + 1))
    writeFileSync(formula, text.replaceAll(v, next))
    const m = build({ tap, out: out('stale'), now: NOW })
    report('stale', m)
    const p = m.packages.find((x) => x.name === 'pulse')
    const page = html(out('stale'), 'pulse/index.html')
    check(`stale: pulse shows v${next} of its file, marked as the record of ${p.tag}`, !p.current && page.includes(`v${next} (record of ${p.tag})`))
    check('stale: no slogan, no release and no neighbours next to another version', p.whatsNew === null && p.release === null && !Object.keys(p.neighbours).length && nbLinks(out('stale'), 'pulse/index.html') === 0)
    check('stale: a warning names it, the build goes on', m.warnings.some((w) => w.startsWith('pulse: the record is for')))
    rmSync(tap, { recursive: true, force: true })
  },
  revoked() {
    // brew-action's revoke: the record and the history go, the file stays with the sign
    const tap = tapCopy('target')
    const formula = join(tap, 'Formula/reminders.rb')
    writeFileSync(formula, readFileSync(formula, 'utf8').replace(/^( {2}desc .*)$/m, '$1\n  deprecate! date: "2026-12-06", because: "revoked: a scenario of the catalog"'))
    rmSync(join(tap, 'catalog/reminders'), { recursive: true })
    rmSync(join(tap, 'history/reminders'), { recursive: true })
    const m = build({ tap, out: out('revoked'), now: NOW })
    report('revoked', m)
    check('revoked: reminders has no card and no page', m.revoked.join() === 'reminders' && !html(out('revoked')).includes('octolab/tap/reminders') && !existsSync(join(out('revoked'), 'reminders')))
    check('revoked: the other ten build, without warnings', m.packages.length === 10 && !m.warnings.length, m.warnings.join('; '))
    // a record left behind is a warning, the package stays hidden
    cpSync(join(stubs, 'target/catalog/reminders'), join(tap, 'catalog/reminders'), { recursive: true })
    const left = build({ tap, out: out('revoked-left'), now: NOW })
    check('revoked: a record left behind is a warning of the build and an error of the check; still no card', left.warnings.some((w) => w.startsWith('reminders: the package is revoked, but catalog/reminders/')) && !html(out('revoked-left')).includes('octolab/tap/reminders'))
    rmSync(out('revoked-left'), { recursive: true, force: true })
    rmSync(tap, { recursive: true, force: true })
  },
  empty() {
    const tap = mkdtempSync(join(tmpdir(), 'hub-empty-'))
    mkdirSync(join(tap, 'Formula'))
    mkdirSync(join(tap, 'Casks'))
    execFileSync('git', ['init', '-q'], { cwd: tap })
    const m = build({ tap, out: out('empty'), now: NOW })
    report('empty', m)
    check('empty: the page says there are no packages', html(out('empty')).includes('No packages yet'))
    check('empty: no /index.json is published', !existsSync(join(out('empty'), 'index.json')))
    rmSync(tap, { recursive: true, force: true })
  },
}

const name = process.argv[2] ?? 'all'
const list = name === 'all' ? Object.keys(SCENARIOS) : [name]
for (const n of list) {
  if (!SCENARIOS[n]) { console.error(`unknown scenario ${n}; one of: ${Object.keys(SCENARIOS).join(', ')}, all`); process.exit(2) }
  SCENARIOS[n]()
}
console.log(failed ? `FAIL ${failed} check(s)` : `OK ${list.join(', ')}`)
process.exit(failed ? 1 : 0)
