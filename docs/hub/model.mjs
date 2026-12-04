// The model of the hub catalog: one view per package of the tap, built from
//
//   - the records of the hub, catalog/<name>/index.json, written by brew-action
//     (`publish` in the workflow of the publisher; `describe` once, locally,
//     when the hub is filled first);
//   - the files of history, history/<name>/<tag>.json, one per version,
//     written by the same commands;
//   - the package files of the hub: Formula/*.rb and Casks/*.rb.
//
// The neighbours come only from the field `neighbors` of the record: what the
// publisher passed when it published. No index of another hub, no
// index of the chronology, no tag and no history of git is read here.
//
// The values of a card are shown as they are and never derived here: the
// core, the facts of its package file (platforms, binaries, apps, the
// version command, the lowest macOS) and every command of its `link`, which
// brew-action writes by its rule of addresses. This file does not call the
// API of GitHub and reads a package file only for what a card does not carry:
// the version the tap installs, the fact of a service, the sign of
// revocation, and the facts of a package that has no card yet. A fallback
// display for a null value is allowed and is marked `fallback` in the view;
// a package without a card has no command.
//
// Zero dependencies: Node only.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { macosName, scanTap } from '../catalog.mjs'

export const SITE = 'https://brew.octolab.org/'

// --- small helpers ---------------------------------------------------------

const readJSON = (path) => JSON.parse(readFileSync(path, 'utf8'))
const lower = (s) => String(s ?? '').toLowerCase()
// rule 1 of display: the simple mapping, code point by code point (no final sigma)
const lowerSimple = (s) => [...String(s ?? '')].map((c) => c.toLowerCase()).join('')
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
const HTTPS = /^https:\/\/[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]+)?([/?#][A-Za-z0-9._~:/?#@!$&()*+,;=%-]*)?$/
const REPO = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/
const SERVICE_URL = /^http:\/\/[a-z0-9]+(-[a-z0-9]+)*\.localhost:[1-9][0-9]{0,4}\/$/
// The types of schema/index.cue and schema/core.cue of the package, each with
// a check of the type first: a regular expression must never see a non-string.
const is = (re) => (x) => typeof x === 'string' && re.test(x)
const isRepo = is(REPO)
const isURL = is(HTTPS)
// #Line: not empty, no space at the edges, no two in a row, no white space but
// U+0020, no controls (RE2 \s and \S are ASCII, as in CUE)
const LINE = (x) => typeof x === 'string' && x !== '' && !/^ | $|  /.test(x) && !/[\p{Cc}\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]/u.test(x)
const TAG = is(/^[^\t\n\f\r ]+$/)
// #Time: the form of published_at and a real date and time (time.Format RFC3339)
const isTime = (x) => {
  if (!is(TIME)(x)) return false
  const [, y, mo, d, h, mi, se] = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z$/.exec(x).map(Number)
  const t = new Date(0)
  t.setUTCFullYear(y, mo - 1, d) // Date.UTC would move the years 0–99 to 1900–1999
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d && h < 24 && mi < 60 && se < 60
}
// the slogan of a neighbour's link: a line of at most 48 runes
const SLOGAN = (x) => LINE(x) && [...x].length <= 48
const ID = is(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/)
// a closed struct of CUE: only these keys
const only = (o, keys) => Object.keys(o).every((k) => keys.includes(k))

// The comparison of rule 1 of display: lower case, letters and digits only.
export const letters = (s) => lowerSimple(s).replace(/[^\p{L}\p{N}]/gu, '')

// The rules of display on a record (or a block of the core), the cases of
// fixtures/display.json: 1–3 hide the description, 4 is the state, and in 5
// and 6 "what is new" is the slogan of the
// record, else the slogan of its link to the chronology; the release note is
// only the link to the chronology; the GitHub release is the record's own
// links.release. `neighbors` is the field as the catalog accepted it.
export function display(record, neighbors = acceptNeighbors(record?.neighbors).value) {
  const p = record?.project ?? {}
  const hidden = []
  if (p.description != null && p.about != null && letters(p.description) === letters(p.about)) hidden.push({ rule: 1, reason: 'equal-to-about' })
  if (p.description != null && p.title == null && p.kind !== 'template') hidden.push({ rule: 2, reason: 'untouched-template-copy' })
  if (p.description != null && p.fork) hidden.push({ rule: 3, reason: 'fork' })
  const description = p.description != null && !hidden.length ? p.description : null
  const notes = neighbors?.changelog ?? null
  const whatsNew = record?.slogan ?? notes?.slogan ?? null
  return {
    description: { shown: description != null, value: description, hidden_by: hidden },
    state: p.archived ? 'archived' : (p.status ?? 'active'),
    whats_new: { shown: whatsNew != null, value: whatsNew, source: record?.slogan != null ? 'record' : notes?.slogan != null ? 'neighbors.changelog' : null },
    notes_link: { url: notes?.url ?? null, source: notes?.url ? 'neighbors.changelog.url' : null },
    release_link: { url: record?.links?.release ?? null },
  }
}

// --- neighbours -------------------------------------------------

// The neighbours the tap shows and what it takes from each. Any other key of `neighbors`, and
// any other field of a link, is dropped without a word.
export const NEIGHBOURS = {
  install: ['url', 'install', 'since'],
  skills: ['url', 'skills'],
  vanity: ['url', 'install'],
  changelog: ['url', 'slogan'],
}
// the facts as #Neighbors of schema/brew.cue types them
const SKILL = (x) => is(/^[a-z0-9]+(-[a-z0-9]+)*$/)(x) && [...x].length <= 64
const FACTS = {
  install: (x) => Array.isArray(x),
  since: (x) => is(/^\S+$/)(x) && [...x].length <= 100,
  skills: (x) => Array.isArray(x) && x.length > 0 && x.every(SKILL),
  slogan: SLOGAN,
}

// The rules of the receiving side: an unknown field is dropped
// silently, a bad fact alone with a warning, a link without a good url as a
// whole with a warning. A bad command of install[] is dropped alone; an
// unknown id is kept here and skipped where the page picks its commands.
export function acceptNeighbors(raw, where = 'neighbors') {
  const warnings = []
  const value = {}
  if (raw === undefined || raw === null) return { value, warnings }
  if (!isObj(raw)) return { value, warnings: [`${where}: not an object; no neighbours shown`] }
  for (const [channel, fields] of Object.entries(NEIGHBOURS)) {
    const link = raw[channel]
    if (link === undefined) continue
    if (!isObj(link) || !isURL(link.url)) { warnings.push(`${where}.${channel}: no https url; the link is dropped`); continue }
    const out = { url: link.url }
    for (const f of fields.filter((k) => k !== 'url' && k in link)) {
      if (!FACTS[f](link[f])) { warnings.push(`${where}.${channel}.${f}: invalid; dropped`); continue }
      if (f === 'install') {
        const ok = link.install.filter((c) => isObj(c) && ID(c.id) && LINE(c.command))
        if (ok.length !== link.install.length) warnings.push(`${where}.${channel}.install: ${link.install.length - ok.length} invalid command(s) dropped`)
        // #Neighbors wants at least one command: none left, no field
        if (ok.length) out.install = ok.map((c) => ({ id: c.id, command: c.command }))
        else if (!link.install.length) warnings.push(`${where}.${channel}.install: empty; dropped`)
      } else out[f] = link[f]
    }
    value[channel] = out
  }
  return { value, warnings }
}

// --- records ---------------------------------------------------------------

// The form of a record: the card of the contract, schema 1 (any profile);
// the card of schema 2 that brew-action v0.2.0 to v0.2.2 wrote, which the
// check of the tap refuses and `brew-action rewrite` moves; a record of a
// newer schema; or a file the catalog cannot read.
const OLD_PUBLISHER = /^octomation\/brew-action@v0\.2\.[0-2]$/
export function recordForm(r) {
  if (!isObj(r)) return 'invalid'
  if (r.schema === 1 && (r.profile === 'published' || r.profile === 'derived') && isObj(r.project)) return 'core'
  if (r.schema === 2 && is(OLD_PUBLISHER)(r.publisher)) return 'old'
  // a schema the pinned package does not know yet (CONTRACT.md §7, #Newer):
  // skipped, as catalog-check and describe skip it
  if (Number.isInteger(r.schema) && r.schema > 1) return 'newer'
  return 'invalid'
}

// The link of a card: its page and its commands, as brew-action writes them
// (CONTRACT.md §2). Each command is a line the page shows as it is.
// A command of id brew is brew and plain words, nothing a shell reads
// otherwise; the commands of the life are brew commands too.
const ROLES = ['upgrade', 'remove', 'start', 'stop']
const BREW = is(/^brew( [A-Za-z0-9._\/@=:+-]+)+$/)
const isBrewInstall = (x) => Array.isArray(x) && x.length === 1 && isObj(x[0]) && x[0].id === 'brew' && LINE(x[0].command) && BREW(x[0].command)
const isLink = (l) => isObj(l) && isURL(l.url)
  && isBrewInstall(l.install)
  && Array.isArray(l.life) && l.life.every((c) => isObj(c) && ROLES.includes(c.role) && LINE(c.command) && BREW(c.command))
const isList = (xs, each) => Array.isArray(xs) && xs.every(each)
const PLATFORM = is(/^[a-z0-9]+\/[a-z0-9]+$/)

// The minimal shape a record of the contract must have for the catalog to
// read it. The full check is the command of brew-action, catalog-check; this one
// keeps a broken file from breaking the page.
export function recordProblems(r) {
  const out = []
  if (!(Number.isInteger(r.repository_id) && r.repository_id > 0)) out.push('repository_id')
  if (!isRepo(r.repository)) out.push('repository')
  if (typeof r.publisher !== 'string') out.push('publisher')
  if (!isObj(r.project) || typeof r.project.name !== 'string') out.push('project.name')
  if (r.profile === 'published' && !(r.tag && r.sha && r.published_at && r.links?.release)) out.push('release fields of a published record')
  if (r.project?.url != null && !isURL(r.project.url)) out.push('project.url')
  if (r.links?.release != null && !isURL(r.links.release)) out.push('links.release')
  if ('service' in r && !(r.service === null || (isObj(r.service) && (r.service.url === null || SERVICE_URL.test(r.service.url ?? '')) && (r.service.open === null || typeof r.service.open === 'string')))) out.push('service')
  if (!isLink(r.link)) out.push('link')
  if (!(isList(r.platforms, PLATFORM) && r.platforms.length)) out.push('platforms')
  if (!isList(r.binaries, LINE)) out.push('binaries')
  if (!isList(r.apps, LINE)) out.push('apps')
  if (!(r.version_command === null || LINE(r.version_command))) out.push('version_command')
  if (!(r.macos === null || is(/^[a-z]+(_[a-z]+)*$/)(r.macos))) out.push('macos')
  return out
}

// The channel fields of a record of brew-action, by its contract: everything
// at the top level that is not a part of the core.
const CORE_KEYS = new Set(['schema', 'profile', 'repository_id', 'repository', 'tag', 'sha', 'published_at', 'slogan', 'links', 'publisher', 'project', 'thumb', 'icon', 'neighbors'])
export const channelOf = (r) => Object.fromEntries(Object.entries(r).filter(([k]) => !CORE_KEYS.has(k)))

// Every record of the hub: name → { form, record view, files next to it }.
export function loadRecords(root, warn) {
  const dir = join(root, 'catalog')
  const out = new Map()
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name, 'index.json')
    if (!existsSync(path)) continue
    let r
    try { r = readJSON(path) } catch (e) { warn(`catalog/${name}/index.json: not JSON (${e.message}); shown without a record`); continue }
    const form = recordForm(r)
    if (form === 'invalid') { warn(`catalog/${name}/index.json: unknown form of a record; shown without a record`); continue }
    if (form === 'old') { warn(`catalog/${name}/index.json: a card of schema 2, which brew-action v0.2.0 to v0.2.2 wrote; shown without a record until brew-action rewrite moves it to schema 1`); continue }
    if (form === 'newer') { warn(`catalog/${name}/index.json: schema ${r.schema} is newer than the pinned brew-action; shown by its package file until the pin moves`); continue }
    if (form === 'core') {
      const problems = recordProblems(r)
      if (problems.length) { warn(`catalog/${name}/index.json: ${problems.join(', ')} missing or invalid; shown without a record`); continue }
      if (r.project.name !== name) warn(`catalog/${name}/index.json: project.name is ${r.project.name}`)
    }
    const view = { form, ...r, links: r.links ?? { release: null }, channel: channelOf(r) }
    const has = (f) => existsSync(join(dir, name, f))
    // the media named in the record must lie next to it
    for (const f of ['thumb', 'icon']) if (view[f] && !has(view[f])) { warn(`catalog/${name}: ${view[f]} is named but missing; not shown`); view[f] = null }
    out.set(name, { ...view, dir: join(dir, name) })
  }
  return out
}

// --- the files of history ----------------------------------------------

// The check of a file of history of the tap, #Version of schema/brew.cue
// of brew-action (CONTRACT.md §13) as code: the common part, the field of
// the channel and the closed set of keys. The build skips a file that fails
// it; `catalog.mjs check` stops on it.
const STABLE = /^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/
const VTAG = /^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?$/
const PUBLISHER = /^octomation\/brew-action@v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/
// #Slogan: a line of at most 48 runes that does not end in one period
const VSLOGAN = (x) => SLOGAN(x) && !/(^|[^.])\.$/.test(x)
const VERSION_KEYS = ['schema', 'repository_id', 'tag', 'sha', 'published_at', 'listed_at', 'slogan', 'links', 'notes', 'profile', 'publisher', 'package', 'install']
export function historyProblems(h, tag) {
  const out = []
  if (!isObj(h)) return ['not an object']
  if (h.schema !== 1) out.push('schema')
  for (const k of Object.keys(h)) if (!VERSION_KEYS.includes(k)) out.push(`${k} (not a field of a version)`)
  if (!(Number.isInteger(h.repository_id) && h.repository_id > 0)) out.push('repository_id')
  if (!is(VTAG)(h.tag)) out.push('tag')
  else if (h.tag !== tag) out.push(`tag (the file is ${tag}.json)`)
  if ('sha' in h && !is(/^[0-9a-f]{40}$/)(h.sha)) out.push('sha')
  if ('published_at' in h && !(h.published_at === null || isTime(h.published_at))) out.push('published_at')
  if ('listed_at' in h && !isTime(h.listed_at)) out.push('listed_at')
  if ('slogan' in h && !(h.slogan === null || VSLOGAN(h.slogan))) out.push('slogan')
  if ('links' in h && !(isObj(h.links) && only(h.links, ['release']) && 'release' in h.links && (h.links.release === null || isURL(h.links.release)))) out.push('links')
  if ('notes' in h && !(isObj(h.notes) && only(h.notes, ['url', 'slogan']) && isURL(h.notes.url) && (!('slogan' in h.notes) || SLOGAN(h.notes.slogan)))) out.push('notes')
  if (!['published', 'derived'].includes(h.profile)) out.push('profile')
  if (!is(PUBLISHER)(h.publisher)) out.push('publisher')
  if (!['formula', 'cask'].includes(h.package)) out.push('package')
  // the command that installs the version while the tap holds it, else null
  if (!('install' in h)) out.push('install (required)')
  else if (!(h.install === null || isBrewInstall(h.install))) out.push('install')
  if (h.profile === 'published') {
    if (!is(STABLE)(h.tag)) out.push('tag (a published version is a stable vX.Y.Z)')
    for (const k of ['sha', 'published_at', 'slogan', 'links']) if (!(k in h)) out.push(`${k} (required when published)`)
    if (h.published_at === null) out.push('published_at (null when published)')
  }
  // no release, no slogan and no page
  if (h.published_at === null && ((h.slogan ?? null) !== null || (h.links?.release ?? null) !== null)) out.push('slogan and links.release must be null without a release')
  return out
}

// The file of the current version against its record: the common
// fields and the field of the channel; notes are the neighbour changelog of
// the record, and no changelog means no notes. listed_at is the file's own.
export function versionMismatch(h, r) {
  const want = { repository_id: r.repository_id, tag: r.tag, sha: r.sha, published_at: r.published_at, slogan: r.slogan, 'links.release': r.links?.release ?? null, profile: r.profile, publisher: r.publisher, package: r.package }
  const got = { repository_id: h.repository_id, tag: h.tag, sha: h.sha, published_at: h.published_at, slogan: h.slogan, 'links.release': h.links ? h.links.release : undefined, profile: h.profile, publisher: h.publisher, package: h.package }
  // a derived file knows only what the past told: a field it leaves out is not a mismatch
  const diff = Object.keys(want).filter((k) => !(got[k] === undefined && h.profile === 'derived') && (got[k] ?? null) !== (want[k] ?? null))
  const cl = isObj(r.neighbors) && isObj(r.neighbors.changelog) ? r.neighbors.changelog : null
  const same = (a, b) => (a === null || b === null) ? a === b : ['url', 'slogan'].every((k) => (a[k] ?? null) === (b[k] ?? null)) && Object.keys(a).length === Object.keys(b).length
  if (!same(isObj(h.notes) ? h.notes : null, cl)) diff.push('notes')
  return diff
}

// Compare two tags as versions, newest first: v1.10.0 before v1.9.0; a
// prerelease before its release.
const parts = (t) => String(t).replace(/^v/, '').split(/[.+-]/).map((x) => (/^\d+$/.test(x) ? Number(x) : x))
export function byVersion(a, b) {
  const x = parts(a)
  const y = parts(b)
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i] === undefined) return -1
    if (y[i] === undefined) return 1
    if (x[i] === y[i]) continue
    if (typeof x[i] === 'number' && typeof y[i] === 'number') return y[i] - x[i]
    return String(y[i]).localeCompare(String(x[i]))
  }
  return 0
}

// The versions of every package in the hub: name → [file], newest first.
export function loadHistory(root, warn, fail = warn) {
  const dir = join(root, 'history')
  const out = new Map()
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
    const list = []
    for (const file of readdirSync(join(dir, name)).filter((f) => f.endsWith('.json'))) {
      const tag = file.slice(0, -5)
      let h
      try { h = readJSON(join(dir, name, file)) } catch (e) { fail(`history/${name}/${file}: not JSON (${e.message}); not shown`); continue }
      const problems = historyProblems(h, tag)
      if (problems.length) { fail(`history/${name}/${file}: ${problems.join(', ')} invalid; not shown`); continue }
      list.push(h)
    }
    out.set(name, list.sort((a, b) => byVersion(a.tag, b.tag)))
  }
  return out
}

// --- the view of a package -------------------------------------------------

// The platforms of a package without a card, in the form of the card's
// (Go os/arch), from what its file says: the fallback of the page only.
const GO_OS = { macOS: 'darwin', Linux: 'linux' }
const GO_ARCH = { arm64: 'arm64', x86_64: 'amd64' }
function platformsOf(f) {
  const os = (f.os?.length ? f.os : ['macOS']).map((o) => GO_OS[o]).filter(Boolean)
  const arch = (f.arch?.length ? f.arch : ['arm64', 'x86_64']).map((a) => GO_ARCH[a]).filter(Boolean)
  return os.flatMap((o) => arch.map((a) => `${o}/${a}`)).sort()
}

const day = (t) => (t ? t.slice(0, 10) : null)
const stageOf = (v) => (/-/.test(v ?? '') ? 'prerelease' : /^0\./.test(v ?? '') ? '0.x' : '≥1.0')
// the statuses the catalog knows how to place; any other value is shown as it is
export const KNOWN_STATUS = ['active', 'experimental', 'legacy']

export function buildModel({ tap, records: recordsRoot = tap, now = new Date().toISOString(), site = SITE }) {
  const warnings = []
  const warn = (w) => warnings.push(w)
  // what the check of the hub must refuse; the build shows it as a warning
  const errors = []
  const fail = (e) => { errors.push(e); warnings.push(e) }
  const records = loadRecords(recordsRoot, warn)
  const history = loadHistory(recordsRoot, warn, fail)
  const today = Date.parse(now)
  const files = scanTap(tap)
  // a revoked package is not shown; its record and history should be gone with it
  const revoked = files.filter((f) => f.revoked).map((f) => f.name)
  for (const name of revoked) {
    for (const d of ['catalog', 'history']) if (existsSync(join(recordsRoot, d, name))) fail(`${name}: the package is revoked, but ${d}/${name}/ is still there; not shown`)
  }
  const packages = files.filter((f) => !f.revoked).map((f) => {
    const rec = records.get(f.name) ?? null
    const core = rec?.project ? rec : null
    const p = core?.project ?? {}
    // the core comes only from the record; without one it is null
    const repository = core?.repository ?? null
    const id = core?.repository_id ?? null
    const tag = core?.tag ?? null
    // the repository the artifact downloads from: a fact of the hub's own
    // file, used only to show a link
    const shownRepository = repository ?? f.repository ?? null
    if (core?.tag && f.version && core.tag.replace(/^v/, '') !== f.version) warn(`${f.name}: the record is for ${core.tag}, the ${f.kind} is ${f.version}${core.profile === 'derived' ? ' (stale derived record)' : ''}; its slogan, release and neighbours are not shown`)
    if (core?.repository && f.repository && lower(core.repository) !== lower(f.repository)) warn(`${f.name}: the record names ${core.repository}, the ${f.kind} downloads from ${f.repository}`)
    // the record speaks of the version the tap installs; otherwise its
    // slogan, links.release and neighbors stay off the page
    const current = !tag || !f.version || tag.replace(/^v/, '') === f.version
    // the versions: the files of history of this package
    const versions = (history.get(f.name) ?? []).filter((h) => {
      if (id && h.repository_id !== id) { fail(`history/${f.name}/${h.tag}.json: repository_id ${h.repository_id}, the record has ${id}; not shown`); return false }
      return true
    })
    const mine = tag ? versions.find((h) => h.tag === tag) ?? null : null
    if (core?.form === 'core' && tag && !mine) warn(`${f.name}: no history/${f.name}/${tag}.json for the version of the record`)
    if (core?.form === 'core' && mine) {
      const diff = versionMismatch(mine, core)
      if (diff.length) fail(`history/${f.name}/${tag}.json: ${diff.join(', ')} differ from the record`)
    }
    if (!core && versions.length) warn(`history/${f.name}/: files of history without a record`)
    // listed_at: when the version of the record appeared in the hub, from its file of history
    const listedAt = mine?.listed_at ?? null
    const lastDay = day(listedAt) ?? day(core?.published_at) ?? null
    const ch = core?.channel ?? {}
    // the fields of the channel (CONTRACT.md §2 of brew-action): package and service
    if (core && ch.package && ch.package !== f.kind) warn(`${f.name}: the record says ${ch.package}, the file is a ${f.kind}`)
    if (core && 'service' in ch && Boolean(ch.service) !== Boolean(f.service)) warn(`${f.name}: the record and the ${f.kind} disagree on the service block`)
    const hasService = core && 'service' in ch ? Boolean(ch.service) : Boolean(f.service)
    const service = hasService ? { url: ch.service?.url ?? null, open: ch.service?.open ?? null } : null
    // the commands: the card's own, as they are; a package without a card has none
    const life = Object.fromEntries((core?.link?.life ?? []).map((c) => [c.role, c.command]))
    // the facts: the card's, read by brew-action from the package file; the
    // file's own only for a package without a card (fallback.facts)
    const facts = core
      ? { platforms: core.platforms, binaries: core.binaries, apps: core.apps, versionCommand: core.version_command, minimum: macosName(core.macos) }
      : { platforms: platformsOf(f), binaries: f.binaries, apps: f.apps ?? [], versionCommand: f.check, minimum: f.minimum ?? null }
    const fork = Boolean(p.fork)
    const archived = Boolean(p.archived)
    const kind = p.kind ?? null
    // the neighbours: only the field of the record, only for the current version
    const accepted = core ? acceptNeighbors(core.neighbors, `catalog/${f.name}/index.json: neighbors`) : { value: {}, warnings: [] }
    accepted.warnings.forEach(warn)
    const neighbours = current ? accepted.value : {}
    // the rules of display; a stale record shows
    // neither its slogan nor its release
    const shownRules = display(current ? core : core && { ...core, slogan: null, links: { release: null } }, neighbours)
    const whenListed = (h) => h.listed_at ?? h.published_at ?? null
    return {
      name: f.name,
      package: f.kind,
      channelPackage: ch.package ?? f.kind,
      file: f,
      form: rec?.form ?? null,
      profile: core?.profile ?? null,
      publisher: core?.publisher ?? null,
      repository,
      repository_id: id,
      tag,
      version: f.version,
      stage: stageOf(f.version),
      published_at: core?.published_at ?? null,
      listed_at: listedAt,
      date: lastDay,
      versions,
      pubs90: versions.filter((h) => whenListed(h) && (today - Date.parse(whenListed(h))) / 864e5 <= 90).length,
      // the core as it came (null when there is no record)
      title: p.title ?? null,
      about: p.about ?? null,
      descriptionRaw: p.description ?? null,
      description: shownRules.description.value,
      emoji: p.emoji ?? null,
      url: p.url ?? null,
      kind,
      theme: p.theme ?? null,
      family: p.family ?? null,
      status: p.status ?? null,
      shownStatus: shownRules.state,
      fork,
      archived,
      upstream: p.upstream ?? null,
      license: p.license ?? null,
      thumb: core?.thumb ? join(rec.dir, core.thumb) : null,
      icon: core?.icon ? join(rec.dir, core.icon) : null,
      whatsNew: shownRules.whats_new.value,
      whatsNewFrom: shownRules.whats_new.source,
      notes: shownRules.notes_link.url,
      release: shownRules.release_link.url,
      display: shownRules,
      current,
      service,
      neighbours,
      // fallback display: what the page shows in place of a null
      fallback: {
        title: p.title == null,
        about: p.about == null,
        kind: kind == null,
        license: p.license == null,
        facts: !core,
      },
      shown: {
        title: p.title ?? f.appName ?? f.name,
        about: p.about ?? f.desc ?? null,
        kindBadge: kind ?? (f.service ? 'service' : f.kind === 'cask' ? 'app' : null),
        license: p.license ?? f.license ?? null,
        repository: shownRepository,
      },
      install: core?.link?.install?.[0]?.command ?? null,
      life,
      facts,
      card: core?.link?.url ?? `${site}${f.name}/`,
    }
  })
  for (const name of records.keys()) if (!files.some((f) => f.name === name)) warn(`catalog/${name}: a record without a package file; not shown`)
  for (const name of history.keys()) if (!files.some((f) => f.name === name)) warn(`history/${name}/: files of history without a package file; not shown`)
  return { packages, revoked, warnings, errors, now, site }
}
