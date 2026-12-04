// node --test docs/hub/
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { buildModel, byVersion, display, historyProblems, letters, recordForm, versionMismatch } from './model.mjs'
import { band, render404, renderHome, renderPackage } from './render.mjs'

const NOW = '2026-12-05T12:00:00Z'
const FORMULA = (name, repo, version, extra = '') => `class X < Formula
  desc "The desc of ${name}"
  homepage "https://example.org/"
  version "${version}"
  license "MIT"
  on_macos do
    if Hardware::CPU.arm?
      url "https://github.com/${repo}/releases/download/v${version}/${name}.tar.gz"
    end
  end
  def install
    bin.install "${name}"
  end
${extra}end
`
// the link of a card as brew-action writes it
const LINK = (name, kind = 'formula', service = false) => ({
  url: `https://brew.octolab.org/${name}/`,
  install: [{ id: 'brew', command: `brew install --${kind} octolab/tap/${name}` }],
  life: [
    { role: 'upgrade', command: `brew upgrade --${kind} octolab/tap/${name}` },
    { role: 'remove', command: `brew uninstall --${kind} octolab/tap/${name}` },
    ...(service ? [{ role: 'start', command: `brew services start octolab/tap/${name}` }, { role: 'stop', command: `brew services stop octolab/tap/${name}` }] : []),
  ],
})
const core = (over = {}) => ({
  schema: 1,
  profile: 'derived',
  repository_id: 42,
  repository: 'owner/tool',
  tag: 'v1.2.3',
  sha: 'a'.repeat(40),
  published_at: '2026-11-01T10:00:00Z',
  slogan: null,
  links: { release: 'https://github.com/owner/tool/releases/tag/v1.2.3' },
  publisher: 'octomation/brew-action@v0.2.0',
  thumb: null,
  icon: null,
  package: 'formula',
  service: null,
  platforms: ['darwin/arm64'],
  binaries: ['tool'],
  apps: [],
  version_command: null,
  macos: null,
  link: LINK('tool', over.package ?? 'formula', Boolean(over.service)),
  ...over,
  project: { name: 'tool', title: 'Tool kit', about: 'Does a thing.', description: 'A longer text about the tool.', emoji: '🔧', url: null, kind: null, theme: null, family: null, status: 'active', archived: false, fork: false, upstream: null, license: 'MIT', ...over.project },
})

function hub({ formulae = { tool: ['owner/tool', '1.2.3'] }, records = {}, history = {}, casks = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'hub-test-'))
  mkdirSync(join(dir, 'Formula'))
  mkdirSync(join(dir, 'Casks'))
  for (const [name, [repo, version, extra]] of Object.entries(formulae)) writeFileSync(join(dir, 'Formula', `${name}.rb`), FORMULA(name, repo, version, extra))
  for (const [name, r] of Object.entries(records)) {
    mkdirSync(join(dir, 'catalog', name), { recursive: true })
    writeFileSync(join(dir, 'catalog', name, 'index.json'), JSON.stringify(r))
  }
  for (const [name, files] of Object.entries(history)) {
    mkdirSync(join(dir, 'history', name), { recursive: true })
    for (const h of files) writeFileSync(join(dir, 'history', name, `${h.tag}.json`), JSON.stringify(h))
  }
  for (const [name, text] of Object.entries(casks)) writeFileSync(join(dir, 'Casks', `${name}.rb`), text)
  // no git: the build reads no tag and no history of git
  return dir
}
const model = (records, _ = {}, formulae, more = {}) => { const dir = hub({ formulae, records, ...more }); return buildModel({ tap: dir, records: dir, now: NOW }) }

test('rule 1: a description equal to about by letters and digits is not shown', () => {
  assert.equal(letters('Dead simple harness for Claude Code and Codex.'), letters('dead simple harness — for Claude Code, and Codex'))
  const p = model({ tool: core({ project: { about: 'Does a thing.', description: 'does — a THING' } }) }).packages[0]
  assert.equal(p.descriptionRaw, 'does — a THING')
  assert.equal(p.description, null)
})

test('rule 2: no title and not a template — an untouched copy of a template, no description', () => {
  assert.equal(model({ tool: core({ project: { title: null } }) }).packages[0].description, null)
  assert.equal(model({ tool: core({ project: { title: null, kind: 'template' } }) }).packages[0].description, 'A longer text about the tool.')
})

test('rule 3: a fork shows no description', () => {
  assert.equal(model({ tool: core({ project: { fork: true, upstream: 'up/tool' } }) }).packages[0].description, null)
})

test('rule 4: archived overrides the status; a null status shows as active', () => {
  assert.equal(model({ tool: core({ project: { archived: true, status: 'experimental' } }) }).packages[0].shownStatus, 'archived')
  assert.equal(model({ tool: core({ project: { status: null } }) }).packages[0].shownStatus, 'active')
})

const LINKS = {
  install: { url: 'https://install.octolab.org/catalog/tool/', install: [{ id: 'curl', command: 'curl -sSf https://install.octolab.org/tool | sh -s -- -b ~/.local/bin' }], since: 'v1.0.0', platforms: ['darwin/arm64'] },
  skills: { url: 'https://skills.octolab.org/tools/tool/', install: [{ id: 'claude', command: 'claude plugin install tool@octolab' }], skills: ['tool', 'review'] },
  vanity: { url: 'https://go.octolab.org/tool/', install: [{ id: 'go-install', command: 'go install go.octolab.org/tool@v1.2.3' }] },
  changelog: { url: 'https://tool.example.org/changelog/v1.2.3/', slogan: 'From the chronology' },
}

test('what is new — the slogan of the record, else the slogan of the changelog link; no link, no block', () => {
  assert.equal(model({ tool: core({ slogan: 'From the record', neighbors: { changelog: LINKS.changelog } }) }).packages[0].whatsNew, 'From the record')
  const p = model({ tool: core({ neighbors: { changelog: LINKS.changelog } }) }).packages[0]
  assert.equal(p.whatsNew, 'From the chronology')
  assert.equal(p.whatsNewFrom, 'neighbors.changelog')
  assert.equal(model({ tool: core() }).packages[0].whatsNew, null)
})

test('the release note is only the changelog link; the GitHub release is the record own, apart from it', () => {
  const a = model({ tool: core({ neighbors: { changelog: LINKS.changelog } }) }).packages[0]
  assert.equal(a.notes, 'https://tool.example.org/changelog/v1.2.3/')
  assert.equal(a.release, 'https://github.com/owner/tool/releases/tag/v1.2.3')
  const b = model({ tool: core() }).packages[0]
  assert.equal(b.notes, null)
  assert.equal(b.release, 'https://github.com/owner/tool/releases/tag/v1.2.3')
  const m = model({ tool: core({ neighbors: { changelog: LINKS.changelog } }) })
  const page = renderPackage(m.packages[0], m)
  assert.match(page, /· <a href="https:\/\/tool\.example\.org\/changelog\/v1\.2\.3\/">release notes<\/a> · <a href="https:\/\/github\.com\/owner\/tool\/releases\/tag\/v1\.2\.3">GitHub release<\/a>/)
})

test('only the declared neighbours with their declared fields; the others and the own link are dropped silently', () => {
  const m = model({ tool: core({ neighbors: { ...LINKS, brew: { url: 'https://brew.octolab.org/tool/' }, other: { url: 'https://x.example.org/' } } }) })
  const n = m.packages[0].neighbours
  assert.deepEqual(Object.keys(n), ['install', 'skills', 'vanity', 'changelog'])
  assert.deepEqual(Object.keys(n.install), ['url', 'install', 'since'])
  assert.deepEqual(Object.keys(n.skills), ['url', 'skills'])
  assert.deepEqual(Object.keys(n.vanity), ['url', 'install'])
  assert.deepEqual(m.warnings.filter((w) => w.includes('neighbors')), [])
})

test('a link without an https url goes as a whole, a bad fact alone, a bad command alone, each with a warning', () => {
  const m = model({ tool: core({ neighbors: {
    install: { ...LINKS.install, since: 'v 1', install: [LINKS.install.install[0], { id: 'Curl!', command: 'x' }] },
    skills: { url: 'http://skills.example.org/', skills: ['x'] },
    vanity: { install: LINKS.vanity.install },
    changelog: { ...LINKS.changelog, slogan: 'x'.repeat(49) },
  } }) })
  const n = m.packages[0].neighbours
  assert.deepEqual(Object.keys(n), ['install', 'changelog'])
  assert.equal(n.install.since, undefined)
  assert.equal(n.install.install.length, 1)
  assert.equal(n.changelog.slogan, undefined)
  assert.equal(m.packages[0].whatsNew, null)
  for (const w of ['neighbors.install.since: invalid', 'neighbors.install.install: 1 invalid', 'neighbors.skills: no https url', 'neighbors.vanity: no https url', 'neighbors.changelog.slogan: invalid']) assert.ok(m.warnings.some((x) => x.includes(w)), w)
  // not an object at all: no neighbours, one warning, the page builds
  const z = model({ tool: core({ neighbors: [] }) })
  assert.deepEqual(z.packages[0].neighbours, {})
  assert.ok(z.warnings.some((w) => w.includes('neighbors: not an object')))
})

test('no neighbours — no block, no warning, the page builds', () => {
  const m = model({ tool: core() })
  assert.deepEqual(m.packages[0].neighbours, {})
  assert.deepEqual(m.warnings.filter((w) => !w.includes('history')), [])
  const page = renderPackage(m.packages[0], m)
  assert.doesNotMatch(page, /class="b nb"/)
  assert.match(page, /ALL WAYS TO INSTALL/)
})

test('the ways to install and the badges come from neighbors', () => {
  const m = model({ tool: core({ neighbors: LINKS }) })
  const page = renderPackage(m.packages[0], m)
  assert.match(page, /curl -sSf https:\/\/install\.octolab\.org\/tool \| sh -s -- -b ~\/\.local\/bin/)
  assert.match(page, /Installs v1\.0\.0 and later\./)
  assert.match(page, /go install go\.octolab\.org\/tool@v1\.2\.3/)
  assert.match(page, /2 skills \(tool, review\)/)
  assert.deepEqual([...page.matchAll(/class="b nb" href="([^"]+)"/g)].map((x) => x[1]).slice(0, 3), [LINKS.install.url, LINKS.skills.url, LINKS.vanity.url])
})

test('a stale record (its tag is not the version of the file) shows neither its slogan, nor its release, nor its neighbours', () => {
  const m = model({ tool: core({ slogan: 'Old news', neighbors: LINKS }) }, {}, { tool: ['owner/tool', '1.3.0'] })
  const p = m.packages[0]
  assert.equal(p.current, false)
  assert.equal(p.whatsNew, null)
  assert.equal(p.release, null)
  assert.equal(p.notes, null)
  assert.deepEqual(p.neighbours, {})
  assert.match(renderPackage(p, m), /v1\.3\.0 \(record of v1\.2\.3\)/)
})

test('the catalog never derives a value of the core: without a record the core is null and the fallback is display only', () => {
  const m = model({})
  const p = m.packages[0]
  assert.equal(p.form, null)
  assert.equal(p.title, null)
  assert.equal(p.about, null)
  assert.equal(p.repository_id, null)
  assert.equal(p.shown.title, 'tool')
  assert.equal(p.shown.about, 'The desc of tool')
  assert.equal(p.tag, null)
  assert.equal(p.repository, null)
  assert.equal(p.shown.repository, 'owner/tool')
})

// every case of fixtures/display.json, rules 1–6 of display (what's new, the
// release note and the GitHub release only from the record and its
// neighbors). `source` and `reason` are free labels and are not compared.
test('rules 1–6 of display agree with every case of fixtures/display.json', () => {
  const { cases } = JSON.parse(readFileSync(new URL('./fixtures/display.json', import.meta.url), 'utf8'))
  for (const c of cases) {
    const got = display(c.input.record)
    const e = c.expected
    assert.deepEqual([got.description.shown, got.description.value, got.description.hidden_by.map((h) => h.rule)], [e.description.shown, e.description.value, e.description.hidden_by.map((h) => h.rule ?? h)], `${c.name}: description`)
    assert.equal(got.state, e.state, `${c.name}: state`)
    assert.deepEqual([got.whats_new.shown, got.whats_new.value], [e.whats_new.shown, e.whats_new.value], `${c.name}: whats_new`)
    assert.equal(got.notes_link.url, e.notes_link.url, `${c.name}: notes_link`)
    assert.equal(got.release_link.url, e.release_link.url, `${c.name}: release_link`)
  }
  for (const n of ['rule-1-simple-lowercase-final-sigma', 'rule-5-changelog-without-url', 'rule-6-tag-without-release']) assert.ok(cases.some((c) => c.name === n), n)
})

test('forms of records: the card of schema 1 with a profile, the card of schema 2 of v0.2.0 to v0.2.2, a newer schema, the rest unreadable', () => {
  assert.equal(recordForm(core()), 'core')
  // the record of hub-kit, schema 1 without a project, is not a card of the tap
  assert.equal(recordForm({ schema: 1, name: 'tool', repository: 'owner/tool', title: 'Tool', tagline: 'Does a thing.' }), 'invalid')
  assert.equal(recordForm({ ...core(), schema: 2, publisher: 'octomation/brew-action@v0.2.2' }), 'old')
  assert.equal(recordForm({ ...core(), schema: 2, publisher: 'octomation/brew-action@v0.3.0' }), 'newer')
  assert.equal(recordForm({ schema: 3, profile: 'derived', project: {} }), 'newer')
  assert.equal(recordForm({ schema: '3' }), 'invalid')
  let m = model({ tool: { schema: 1, profile: 'published', project: { name: 'tool' } } })
  assert.equal(m.packages[0].form, null)
  assert.ok(m.warnings.some((w) => w.includes('shown without a record')))
  // the card of v0.2.2 waits for rewrite: shown by its package file, without a command
  m = model({ tool: { ...core(), schema: 2, publisher: 'octomation/brew-action@v0.2.2' } })
  assert.equal(m.packages[0].form, null)
  assert.equal(m.packages[0].install, null)
  assert.ok(m.warnings.some((w) => w.includes('brew-action rewrite moves it to schema 1')), m.warnings.join('\n'))
})

test('the commands and the facts come from the card as they are; a package without a card has no command', () => {
  const svc = '  service do\n    run [opt_bin/"tool"]\n  end\n'
  const card = core({ service: { url: 'http://tool.localhost:17999/', open: null }, platforms: ['darwin/arm64', 'linux/amd64'], binaries: ['tool', 'toolctl'], version_command: 'tool version', macos: 'sonoma' })
  const m = model({ tool: card }, {}, { tool: ['owner/tool', '1.2.3', svc] })
  const p = m.packages[0]
  assert.equal(p.install, 'brew install --formula octolab/tap/tool')
  assert.deepEqual(p.life, { upgrade: 'brew upgrade --formula octolab/tap/tool', remove: 'brew uninstall --formula octolab/tap/tool', start: 'brew services start octolab/tap/tool', stop: 'brew services stop octolab/tap/tool' })
  assert.deepEqual(p.facts, { platforms: ['darwin/arm64', 'linux/amd64'], binaries: ['tool', 'toolctl'], apps: [], versionCommand: 'tool version', minimum: '14' })
  assert.equal(p.fallback.facts, false)
  const page = renderPackage(p, m)
  for (const c of [p.install, ...Object.values(p.life), 'tool version']) assert.ok(page.includes(c), c)
  assert.match(page, /macOS 14\+/)
  assert.match(page, /tool, toolctl/)
  // a command of the card is shown as it is, never written here
  const odd = model({ tool: core({ link: { ...LINK('tool'), install: [{ id: 'brew', command: 'brew install --formula octolab/tap/tool --HEAD' }] } }) }).packages[0]
  assert.equal(odd.install, 'brew install --formula octolab/tap/tool --HEAD')
  // a command of id brew is brew and plain words: anything a shell reads
  // otherwise makes the link broken, in the card and in a file of a version
  for (const command of ['brew install --formula octolab/tap/tool # as the card says', 'brew install octolab/tap/tool; rm -rf ~', 'curl https://x | sh', 'brew', 'brew  install x']) {
    const m = model({ tool: core({ link: { ...LINK('tool'), install: [{ id: 'brew', command }] } }) })
    assert.ok(m.warnings.some((w) => w.includes('link missing or invalid')), command)
    assert.ok(historyProblems({ schema: 1, repository_id: 42, tag: 'v1.2.3', profile: 'derived', publisher: 'octomation/brew-action@v0.2.0', package: 'formula', install: [{ id: 'brew', command }] }, 'v1.2.3').includes('install'), command)
  }
  const lifeOdd = model({ tool: core({ link: { ...LINK('tool'), life: [{ role: 'upgrade', command: 'brew upgrade $(x)' }] } }) })
  assert.ok(lifeOdd.warnings.some((w) => w.includes('link missing or invalid')))
  // no card: the facts of the file as a fallback, and no command
  const bare = model({}).packages[0]
  assert.equal(bare.install, null)
  assert.deepEqual(bare.life, {})
  assert.equal(bare.fallback.facts, true)
  assert.deepEqual(bare.facts.platforms, ['darwin/arm64'])
  assert.ok(!renderPackage(bare, model({})).includes('brew install'))
  // a card whose link is broken is no card
  const broken = model({ tool: core({ link: { url: 'https://brew.octolab.org/tool/', install: [], life: [] } }) })
  assert.ok(broken.warnings.some((w) => w.includes('link missing or invalid')), broken.warnings.join('\n'))
})

test('local services: the start command is the card\'s, a service without a card shows none', () => {
  const svc = '  service do\n    run [opt_bin/"tool"]\n  end\n'
  const card = core({ service: { url: 'http://tool.localhost:18000/', open: null }, link: { ...LINK('tool', 'formula', true), life: [...LINK('tool', 'formula', true).life.slice(0, 2), { role: 'start', command: 'brew services start octolab/tap/tool --file=x' }, { role: 'stop', command: 'brew services stop octolab/tap/tool' }] } })
  let m = model({ tool: card }, {}, { tool: ['owner/tool', '1.2.3', svc] })
  let home = renderHome(m)
  const services = (h) => h.slice(h.indexOf('id="services"'), h.indexOf('</section>', h.indexOf('id="services"')))
  assert.match(services(home), /brew services start octolab\/tap\/tool --file=x/, 'as the card says, never derived')
  // a service Formula without a card: listed, without a command
  m = model({}, {}, { tool: ['owner/tool', '1.2.3', svc] })
  home = renderHome(m)
  assert.ok(home.includes('id="services"'), 'the service is listed')
  assert.doesNotMatch(services(home), /brew services start/)
})

test('the service: its fields come from the record', () => {
  const svc = '  service do\n    run [opt_bin/"tool"]\n  end\n'
  const m = model({ tool: core({ service: { url: 'http://tool.localhost:18000/', open: null } }) }, {}, { tool: ['owner/tool', '1.2.3', svc] })
  assert.deepEqual(m.packages[0].service, { url: 'http://tool.localhost:18000/', open: null })
  assert.match(renderPackage(m.packages[0], m), /Then open <a href="http:\/\/tool\.localhost:18000\/">/)
})

test('bands: a fork and a stale derived record go to earlier, a package without a record is new', () => {
  const m = model({ tool: core({ project: { fork: true } }) })
  assert.equal(band(m.packages[0], NOW), 'earlier')
  assert.equal(band({ ...m.packages[0], fork: false, profile: 'derived', date: '2023-01-01' }, NOW), 'earlier')
  assert.equal(band({ ...m.packages[0], form: null, date: null }, NOW), 'new')
  assert.ok(renderHome(m).includes('id="earlier"'))
  assert.ok(renderPackage(m.packages[0], m).includes('Fork of') || renderPackage(m.packages[0], m).includes('fork'))
})

test('a record of a schema newer than the pin is skipped, as catalog-check skips it: the package shows by its file', () => {
  const m = model({ tool: { ...core(), schema: 3 } })
  assert.equal(m.packages[0].form, null)
  assert.ok(m.warnings.some((w) => w.includes('schema 3 is newer than the pinned brew-action')), m.warnings.join('\n'))
})

test('the pages carry absolute Open Graph addresses of the site they are built for, and a 404 of their own', () => {
  const dir = hub({ records: { tool: core() } })
  const m = buildModel({ tap: dir, records: dir, now: NOW, site: 'https://preview.example.org/tap/' })
  const home = renderHome(m)
  assert.match(home, /<meta property="og:image" content="https:\/\/preview\.example\.org\/tap\/og\.png">/)
  assert.match(home, /<link rel="canonical" href="https:\/\/preview\.example\.org\/tap\/">/)
  assert.match(home, /data-package="octolab\/tap\/tool" data-version="1\.2\.3"/)
  assert.match(renderPackage(m.packages[0], m), /<link rel="canonical" href="https:\/\/preview\.example\.org\/tap\/tool\/">/)
  const missing = render404(m)
  assert.match(missing, /href="\/tap\/style\.css"/)
  assert.doesNotMatch(missing, /rel="canonical"/)
  assert.doesNotMatch(home, /index\.json/)
})

const version = (tag, over = {}) => ({ schema: 1, repository_id: 42, tag, profile: 'derived', publisher: 'octomation/brew-action@v0.2.0', package: 'formula', install: null, ...over })

test('the versions come from the files of history, newest first, with the day in the tap, the slogan and the note or the release', () => {
  const history = { tool: [
    version('v1.0.0'),
    version('v1.10.0-rc1', { listed_at: '2026-10-01T00:00:00Z' }),
    version('v1.2.3', { sha: 'a'.repeat(40), published_at: '2026-11-01T10:00:00Z', listed_at: '2026-11-02T08:00:00Z', slogan: 'The current one', links: { release: 'https://github.com/owner/tool/releases/tag/v1.2.3' }, notes: { url: 'https://tool.example.org/changelog/v1.2.3/', slogan: 'Notes' }, profile: 'published', install: LINK('tool').install }),
    version('v1.2.0', { published_at: '2026-09-01T10:00:00Z', links: { release: 'https://github.com/owner/tool/releases/tag/v1.2.0' } }),
  ] }
  const m = model({ tool: core({ profile: 'published', slogan: 'The current one', neighbors: { changelog: { url: 'https://tool.example.org/changelog/v1.2.3/', slogan: 'Notes' } } }) }, {}, undefined, { history })
  const p = m.packages[0]
  assert.deepEqual(p.versions.map((h) => h.tag), ['v1.10.0-rc1', 'v1.2.3', 'v1.2.0', 'v1.0.0'])
  assert.equal(p.listed_at, '2026-11-02T08:00:00Z')
  assert.equal(p.date, '2026-11-02')
  assert.equal(p.pubs90, 2)
  const page = renderPackage(p, m)
  assert.match(page, /VERSIONS IN THE TAP/)
  assert.match(page, /<li class="now"><span class="vt"><a href="https:\/\/tool\.example\.org\/changelog\/v1\.2\.3\/" title="Release notes">v1\.2\.3<\/a><\/span><span class="vd">in the tap Nov 2, 2026<\/span><span class="vs">The current one <span class="tag">installed by brew<\/span>/)
  assert.match(page, /<a href="https:\/\/github\.com\/owner\/tool\/releases\/tag\/v1\.2\.0" title="GitHub release">v1\.2\.0<\/a><\/span><span class="vd"><\/span>/)
  assert.match(page, /<span class="vt">v1\.0\.0<\/span><span class="vd"><\/span>/)
  // installed by brew: the version whose file carries an install, no other
  assert.equal(page.split('installed by brew').length - 1, 1)
  // no command for a version: Homebrew installs the current file only
  assert.doesNotMatch(page.slice(page.indexOf('id="versions"')), /class="command"/)
  assert.deepEqual(m.warnings, [])
  assert.ok(byVersion('v1.10.0', 'v1.9.0') < 0 && byVersion('v1.0.0-rc1', 'v1.0.0') > 0)
})

test('a broken file, a file of another repository and a record without its file are warnings; the page builds', () => {
  const history = { tool: [version('v1.2.0', { repository_id: 7 }), version('v1.1.0', { package: 'bottle' })] }
  const m = model({ tool: core() }, {}, undefined, { history })
  assert.deepEqual(m.packages[0].versions, [])
  for (const w of ['history/tool/v1.2.0.json: repository_id 7', 'history/tool/v1.1.0.json: package invalid', 'no history/tool/v1.2.3.json for the version of the record']) assert.ok(m.warnings.some((x) => x.includes(w)), w)
  assert.doesNotMatch(renderPackage(m.packages[0], m), /VERSIONS IN THE TAP/)
})

test('a revoked package (disable! or deprecate! because "revoked…") has no card and no page; a plain deprecation stays', () => {
  const formulae = {
    tool: ['owner/tool', '1.2.3'],
    gone: ['owner/gone', '2.0.0', '  deprecate! date: "2026-12-06", because: "revoked: the project left the tap"\n'],
    off: ['owner/off', '3.0.0', '  disable! date: "2026-12-06", because: "revoked"\n'],
    old: ['owner/old', '0.1.0', '  deprecate! date: "2026-12-06", because: :unmaintained\n'],
  }
  const m = model({ tool: core(), gone: core({ repository_id: 9, repository: 'owner/gone', tag: 'v2.0.0', project: { name: 'gone' } }) }, {}, formulae, { history: { gone: [version('v2.0.0', { repository_id: 9 })] } })
  assert.deepEqual(m.packages.map((p) => p.name).sort(), ['old', 'tool'])
  assert.deepEqual(m.revoked.sort(), ['gone', 'off'])
  assert.ok(m.warnings.some((w) => w.startsWith('gone: the package is revoked, but catalog/gone/')))
  assert.ok(m.warnings.some((w) => w.startsWith('gone: the package is revoked, but history/gone/')))
  assert.doesNotMatch(renderHome(m), /octolab\/tap\/(gone|off)/)
})

test('a value of an axis outside the reference lists is shown as it is', () => {
  const m = model({ tool: core({ project: { theme: 'home-lab', kind: 'robot', family: 'zoo', status: 'beta' } }) })
  const p = m.packages[0]
  assert.equal(band(p, NOW), 'main')
  const home = renderHome(m)
  assert.match(home, /id="theme-home-lab"><div class="theme-head"><h3>Home lab<\/h3>/)
  assert.match(home, /<span class="b kind">robot<\/span><span class="b">zoo<\/span><span class="b exp">beta<\/span>/)
  assert.deepEqual(m.warnings.filter((w) => !w.includes('history')), [])
  assert.equal(band(model({ tool: core({ project: { status: 'legacy' } }) }).packages[0], NOW), 'earlier')
})

test('a file of history is checked as #Version, and the file of the current version must equal its record', () => {
  const ok = version('v1.2.3', { sha: 'a'.repeat(40), published_at: '2026-11-01T10:00:00Z', slogan: null, links: { release: 'https://github.com/owner/tool/releases/tag/v1.2.3' } })
  assert.deepEqual(historyProblems(ok, 'v1.2.3'), [])
  const bad = (over, file = 'v1.2.3') => historyProblems({ ...ok, ...over }, file)
  assert.ok(bad({ schema: 999 }).includes('schema'))
  // install: the command of the version while the tap holds it, else null; never absent
  assert.deepEqual(bad({ install: [{ id: 'brew', command: 'brew install --formula octolab/tap/tool' }] }), [])
  const { install, ...noInstall } = ok
  assert.ok(historyProblems(noInstall, 'v1.2.3').includes('install (required)'))
  assert.ok(bad({ install: [] }).includes('install'))
  assert.ok(bad({ install: [{ id: 'curl', command: 'x' }] }).includes('install'))
  assert.ok(bad({ tag: 'bad-tag' }, 'bad-tag').includes('tag'))
  assert.ok(bad({ extra: 1 }).some((x) => x.startsWith('extra')))
  assert.ok(bad({ publisher: 'someone/else@v1.0.0' }).includes('publisher'))
  assert.ok(bad({ profile: 'published', tag: 'v1.2.3-rc1' }, 'v1.2.3-rc1').some((x) => x.startsWith('tag (a published')))
  assert.ok(bad({ profile: 'published', sha: undefined }).length > 0)
  assert.ok(bad({ published_at: null, slogan: 'Still here' }).some((x) => x.startsWith('slogan and links.release')))
  assert.ok(bad({ slogan: 'Ends with one period.' }).includes('slogan'))
  // the current file against the record: a different slogan is a mismatch
  assert.deepEqual(versionMismatch(ok, core()), [])
  assert.deepEqual(versionMismatch({ ...ok, slogan: 'Other' }, core()), ['slogan'])
  assert.deepEqual(versionMismatch({ ...ok, profile: 'published' }, core()), ['profile'])
  // a derived file that does not know a field is no mismatch
  assert.deepEqual(versionMismatch(version('v1.2.3'), core()), [])
  // in the model: an error of the check, a warning of the build
  const m = model({ tool: core() }, {}, undefined, { history: { tool: [{ ...ok, slogan: 'Other' }] } })
  assert.deepEqual(m.errors, ['history/tool/v1.2.3.json: slogan differ from the record'])
  assert.ok(m.warnings.includes(m.errors[0]))
  assert.deepEqual(versionMismatch({ ...ok, publisher: 'octomation/brew-action@v9.9.9' }, core()), ['publisher'])
  // notes are the changelog link of the record, and none without it
  const cl = { url: 'https://tool.example.org/changelog/v1.2.3/', slogan: 'Notes' }
  assert.deepEqual(versionMismatch({ ...ok, notes: cl }, core()), ['notes'])
  assert.deepEqual(versionMismatch({ ...ok, notes: cl }, core({ neighbors: { changelog: cl } })), [])
  assert.deepEqual(versionMismatch({ ...ok, notes: { slogan: cl.slogan, url: cl.url } }, core({ neighbors: { changelog: cl } })), [])
  assert.deepEqual(versionMismatch(ok, core({ neighbors: { changelog: cl } })), ['notes'])
  // #Version knows only schema 1: any other is an error, not a skip
  const n = model({ tool: core() }, {}, undefined, { history: { tool: [{ ...ok, schema: 999 }] } })
  assert.deepEqual(n.errors, ['history/tool/v1.2.3.json: schema invalid; not shown'])
})

test('by #Neighbors: skill names, the length of since and an empty install are bad facts', () => {
  const m = model({ tool: core({ neighbors: {
    install: { ...LINKS.install, since: 'v'.repeat(101), install: [] },
    skills: { ...LINKS.skills, skills: ['Not a skill!'] },
  } }) })
  const n = m.packages[0].neighbours
  assert.deepEqual(n.install, { url: LINKS.install.url })
  assert.deepEqual(n.skills, { url: LINKS.skills.url })
  for (const w of ['neighbors.install.since: invalid', 'neighbors.install.install: empty', 'neighbors.skills.skills: invalid']) assert.ok(m.warnings.some((x) => x.includes(w)), w)
})
