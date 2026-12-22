#!/usr/bin/env node
// Guardrails of the catalog site, shared by cd.docs.yml and local runs.
// Zero dependencies: Node, git, and gh where GitHub is asked.
//
//   site.mjs pages <base-url>            (CI: the Pages URL matches settings.json pages and the site of hugs.json)
//   site.mjs settings                    (Pages on GitHub: source, domain and HTTPS as settings.json declares)
//   site.mjs built <dir> <manifest>      (CI: the site Hugs built agrees with its manifest and shows every package of the tap)
//   site.mjs smoke <site-url> [--retries <n>] [--manifest <file>]
//                                        (CI: the deployed site serves every file of the manifest and every package of the tap)
//   site.mjs doctor                      (on demand: settings, workflows, SHA pinning and the live site, with remediation)
//
// The site is built by Hugs (octolab/hugs) from hugs.json, the cards and the
// files of history; `build --manifest` writes the SHA-256 of every file it
// wrote, by its address on the site, which is what these checks read.

import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { scanTap, TAP } from './catalog.mjs'

const SETTINGS = '.github/settings.json'
const HUGS = 'hugs.json'

function tryGit(...args) {
  try { return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }) } catch { return null }
}

const root = () => tryGit('rev-parse', '--show-toplevel')?.trim() ?? process.cwd()

function gh(...args) {
  try {
    return execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  } catch (e) {
    throw new Error((e.stderr || e.message || '').trim())
  }
}

export function settings(dir = root()) {
  const file = join(dir, SETTINGS)
  const cfg = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  return { pages: cfg.pages || null, actions: cfg.actions || {} }
}

// The site of the showcase, as hugs.json gives it to Hugs: the origin the
// build bakes into every page.
export function showcaseSite(dir = root()) {
  const file = join(dir, HUGS)
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).site ?? null : null
}

// owner/name from GITHUB_REPOSITORY or the origin remote.
export function repoSlug() {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY
  const m = tryGit('remote', 'get-url', 'origin')?.trim().match(/github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?$/)
  return m ? m[1] : null
}

// The URL the site must be built for: the custom domain, or the default one.
export function expectedSite(pages, slug) {
  if (pages?.cname) return `https://${pages.cname}/`
  if (!slug) return null
  const [owner, name] = slug.toLowerCase().split('/')
  return name === `${owner}.github.io` ? `https://${name}/` : `https://${owner}.github.io/${name}/`
}

const slash = (url) => url.replace(/\/*$/, '/')

// The build bakes the origin of hugs.json in; a domain changed in Settings
// but not in settings.json and hugs.json (or the reverse) must stop the
// build, not ship it.
export function pagesCheck(baseUrl, pages = settings().pages, slug = repoSlug(), site = showcaseSite()) {
  const expected = expectedSite(pages, slug)
  if (!baseUrl) return ['no Pages base URL; is actions/configure-pages set up?']
  if (!expected) return ['cannot resolve the repository; set GITHUB_REPOSITORY or the origin remote']
  const errors = []
  if (slash(baseUrl) !== expected) {
    errors.push(`Pages serves ${slash(baseUrl)}, ${SETTINGS} expects ${expected}; ` +
      'update pages.cname there or Settings → Pages → Custom domain so they agree')
  }
  if (!site || slash(site) !== expected) errors.push(`${HUGS} gives the site ${site ?? 'none'}, ${SETTINGS} expects ${expected}; the build would bake the wrong origin in, make them agree`)
  return errors
}

// The Pages configuration on GitHub against settings.json: the source, the
// custom domain and Enforce HTTPS. `actual` is the answer of GET /repos/{slug}/pages.
export function settingsCheck(actual, want, slug) {
  const errors = []
  const where = `https://github.com/${slug}/settings/pages`
  if (!want) return errors
  if (actual.build_type !== (want.build_type || 'workflow')) errors.push(`Pages builds from ${actual.build_type}; set Settings → Pages → Source: GitHub Actions (${where})`)
  if ((actual.cname || null) !== (want.cname || null)) errors.push(`Pages domain is ${actual.cname || 'default'}, ${SETTINGS} says ${want.cname || 'default'}; align them (${where}), then rebuild: gh workflow run cd.docs.yml`)
  if (want.https_enforced !== undefined && Boolean(actual.https_enforced) !== want.https_enforced) {
    errors.push(`Pages HTTPS enforcement is ${actual.https_enforced ? 'on' : 'off'}, ${SETTINGS} wants ${want.https_enforced ? 'on' : 'off'}; ` +
      `toggle Enforce HTTPS (${where}) or: gh api -X PUT repos/${slug}/pages -F https_enforced=${want.https_enforced}`)
  }
  return errors
}

function readPages(slug) {
  return JSON.parse(gh('api', `repos/${slug}/pages`))
}

async function probe(url, init = {}) {
  try {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000), ...init })
    return { status: res.status, type: res.headers.get('content-type') || '', location: res.headers.get('location'), text: init.method === 'HEAD' ? '' : await res.text() }
  } catch (e) {
    return { status: 0, type: '', location: null, text: '', error: e.cause?.code || e.message }
  }
}

// New template cards reserve the primary action for creating a project.
// Read the actual command from the same-site record, never a URL supplied by the card.
const templates = (index) => (index?.items ?? []).filter((entry) =>
  entry.kind === 'template' && index.$schema && /^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/.test(entry.name)
  && entry.record === `catalog/${entry.name}/index.json`)

function installs(index, entry, records) {
  if (!index.$schema || entry.kind !== 'template') return entry.install ?? []
  const doc = records.get(entry.name)
  if (entry.install?.length !== 0 || doc?.name !== entry.name || doc.channel !== 'brew' || doc.version !== entry.version
    || doc.plan?.primary?.kind !== 'create-project' || doc.plan.ways?.length !== 0 || doc.plan.secondary?.kind !== 'install-demo') return []
  return doc.plan.secondary.ways.map((way) => ({ command: way.install }))
}

// What the site must show: every package file of the tap in the index of
// the site (index.json, the twin of the page Hugs writes), with its page,
// an install command of its own and the version of its file. A site built
// before the last release fails here.
export function catalogErrors(index, items, site, records = new Map()) {
  const errors = []
  const listed = new Map((index?.items ?? []).map((entry) => [entry.name, entry]))
  for (const item of items) {
    const entry = listed.get(item.name)
    if (!entry) {
      errors.push(`${site}: ${item.token} is not in the index of the site`)
      continue
    }
    if (!entry.page) errors.push(`${site}: ${item.token} has no page`)
    if (!installs(index, entry, records).some((way) => (way.command ?? '').split(/\s+/).includes(item.token))) errors.push(`${site}: ${item.token} has no install command`)
    const shown = entry.version?.replace(/^v/, '') ?? null
    if (item.version && shown !== item.version) {
      errors.push(`${site}: ${item.token} is shown at v${shown || '?'}, the tap has v${item.version}; the site is older than the tap, rebuild it`)
    }
  }
  return errors
}

// The packages the site must show: the package files of the tap, but a
// revoked one (disable! or deprecate! with the sign of revocation), which the
// site hides.
export const tapItems = (dir = root()) => scanTap(dir).filter((f) => !f.revoked).map((f) => ({ name: f.name, token: `${TAP}/${f.name}`, version: f.version }))

const sha256 = (data) => createHash('sha256').update(data).digest('hex')

function filesOf(dir) {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (entry.isFile()) out.push(relative(dir, join(entry.parentPath ?? entry.path, entry.name)).split(sep).join('/'))
  }
  return out.sort()
}

// The site Hugs built into `dir`, before it is deployed: the manifest names
// every file of the folder and nothing else, by its address under the
// expected origin and with its SHA-256, and the index shows every package of
// the tap at the version of its file, each with its page.
export function builtErrors(dir, manifest, items, expected) {
  const errors = []
  const origin = slash(expected)
  const want = new Map(Object.entries(manifest))
  for (const address of want.keys()) {
    if (!address.startsWith(origin)) errors.push(`manifest: ${address} is outside ${origin}`)
  }
  const have = filesOf(dir)
  for (const file of have) {
    const address = origin + file
    if (!want.has(address)) errors.push(`${file}: written, but not in the manifest`)
    else if (want.get(address) !== sha256(readFileSync(join(dir, file)))) errors.push(`${file}: its SHA-256 is not the one of the manifest`)
  }
  const written = new Set(have.map((file) => origin + file))
  for (const address of want.keys()) if (address.startsWith(origin) && !written.has(address)) errors.push(`${address}: in the manifest, but not written`)
  const indexFile = join(dir, 'index.json')
  if (!existsSync(indexFile)) return [...errors, `${dir}: no index.json`]
  const index = JSON.parse(readFileSync(indexFile, 'utf8'))
  const records = new Map()
  for (const entry of templates(index)) {
    const path = join(dir, entry.record)
    if (existsSync(path)) records.set(entry.name, JSON.parse(readFileSync(path, 'utf8')))
  }
  errors.push(...catalogErrors(index, items, origin, records))
  for (const item of items) {
    const entry = index.items?.find((e) => e.name === item.name)
    if (entry?.page && !written.has(`${origin}${entry.page}index.html`)) errors.push(`${origin}${entry.page}: the page of ${item.token} is not written`)
  }
  return errors
}

// The files of the manifest a deployment serves as they are; a dotfile and
// CNAME are left out, as upload-pages-artifact may not pack dotfiles and
// Pages takes its domain from the settings, not from CNAME.
const served = (address, origin) => {
  const path = address.slice(origin.length)
  return !path.split('/').some((part) => part.startsWith('.')) && path !== 'CNAME'
}

async function manifestErrors(site, manifest) {
  const errors = []
  const queue = Object.entries(manifest).filter(([address]) => address.startsWith(site) && served(address, site))
  if (!queue.length) return [`${site}: the manifest has no file at this address; the build was for another site`]
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [address, hash] = next
      try {
        const res = await fetch(address, { signal: AbortSignal.timeout(15000) })
        const body = Buffer.from(await res.arrayBuffer())
        if (res.status !== 200) errors.push(`${address}: HTTP ${res.status}, want the file of the build`)
        else if (sha256(body) !== hash) errors.push(`${address}: not the file of this build; the previous deployment is still served`)
      } catch (e) {
        errors.push(`${address}: ${e.cause?.code || e.message}`)
      }
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker))
  return errors.sort()
}

// The manifest of a build: a file of at least one address, so that a lost
// job output fails with a reason instead of passing.
export function readManifest(file) {
  const text = existsSync(file) ? readFileSync(file, 'utf8').trim() : ''
  if (!text) throw new Error(`${file}: the manifest of the build is empty or missing; did the build job pass it on?`)
  const manifest = JSON.parse(text)
  if (!manifest || typeof manifest !== 'object' || !Object.keys(manifest).length) throw new Error(`${file}: the manifest names no file`)
  return manifest
}

async function smokeOnce(site, { items, pages, slug, manifest }) {
  const errors = []
  const expect = (cond, msg) => { if (!cond) errors.push(msg) }
  const show = (r) => r.error || `HTTP ${r.status}`

  const home = await probe(site)
  expect(home.status === 200 && home.type.includes('text/html'), `${site}: ${show(home)}, want an HTML page`)
  if (home.status !== 200) return errors

  const twin = await probe(new URL('index.json', site).href)
  let index = null
  try { index = JSON.parse(twin.text) } catch { /* reported below */ }
  expect(twin.status === 200 && index, `${site}index.json: ${show(twin)}, want the index of the site as JSON`)
  if (index) {
    const records = new Map()
    for (const entry of templates(index)) {
      const result = await probe(new URL(entry.record, site).href)
      if (result.status === 200) {
        try { records.set(entry.name, JSON.parse(result.text)) } catch { /* missing command below */ }
      }
    }
    errors.push(...catalogErrors(index, items, site, records))
  }

  // the deployment is this build: every file it wrote, byte for byte
  if (manifest) errors.push(...await manifestErrors(site, manifest))

  // an unknown address answers with the 404.html of the build, when it has one
  const missing = await probe(new URL('smoke-missing-page/', site).href)
  const own = manifest?.[`${site}404.html`]
  expect(missing.status === 404 && (!own || sha256(missing.text) === own), `${site}smoke-missing-page/: ${show(missing)}, want 404 with the 404.html of the build`)

  // Enforce HTTPS: the plain address only redirects to the secure one.
  if (pages?.cname && pages.https_enforced) {
    const plain = `http://${pages.cname}/`
    const r = await probe(plain)
    expect([301, 308].includes(r.status) && r.location === site,
      `${plain}: ${show(r)} to ${r.location}, want a permanent redirect to ${site}; turn on Enforce HTTPS`)
  }

  // With a custom domain, the default one only redirects, keeping the path.
  const fallback = expectedSite(null, slug)
  if (fallback && fallback !== site) {
    const r = await probe(fallback)
    expect([301, 302, 308].includes(r.status) && r.location === site,
      `${fallback}: ${show(r)} to ${r.location}, want a redirect to ${site}`)
  }
  return errors
}

// Pages may serve the previous deployment for a while after deploy-pages returns.
export async function smoke(site, retries, context) {
  if (!Number.isInteger(retries) || retries < 0) return [`--retries must be a non-negative integer, got ${retries}`]
  const ctx = context ?? { items: tapItems(), pages: settings().pages, slug: repoSlug() }
  let errors = []
  for (let i = 0; i <= retries; i++) {
    errors = await smokeOnce(slash(site), ctx)
    if (!errors.length || i === retries) break
    await new Promise((r) => setTimeout(r, 15000))
  }
  return errors
}

// Every workflow is expected active; GitHub disables one after 60 days
// without activity, and a disabled workflow ignores pushes as well.
export function workflowsReport(workflows, slug) {
  const report = []
  const files = workflows.filter((w) => w.path.startsWith('.github/workflows/'))
  for (const workflow of files) {
    const file = workflow.path.split('/').at(-1)
    // a deleted file stays listed while it has runs; the next cleanup drops it
    if (workflow.state === 'deleted') continue
    if (workflow.state === 'active') report.push(['ok', `${workflow.name} is active`])
    else report.push(['fail', `${workflow.name} is ${workflow.state}; after pushing the reviewed YAML, run: gh workflow enable ${file} -R ${slug}`])
  }
  return report
}

// SHA pinning of actions: `actual` is the answer of
// GET /repos/{slug}/actions/permissions. It is turned on after the pinned
// workflows are on main, so a workflow pinned by a tag fails before that.
export function actionsReport(actual, want, slug) {
  if (want.sha_pinning_required === undefined) return []
  const on = Boolean(actual.sha_pinning_required)
  if (on === want.sha_pinning_required) return [['ok', `SHA pinning of actions is ${on ? 'required' : 'not required'}, as ${SETTINGS} declares`]]
  return [['fail', `SHA pinning of actions is ${on ? 'required' : 'not required'}, ${SETTINGS} wants ${want.sha_pinning_required ? 'it required' : 'it off'}; once every uses: on main is pinned by a SHA: ` +
    `gh api -X PUT repos/${slug}/actions/permissions -F enabled=true -f allowed_actions=${actual.allowed_actions || 'all'} -F sha_pinning_required=${want.sha_pinning_required}`]]
}

async function doctor() {
  const report = []
  const ok = (m) => report.push(['ok', m])
  const fail = (m) => report.push(['fail', m])
  const slug = repoSlug()
  if (!slug) return [['fail', 'cannot resolve the repository; set GITHUB_REPOSITORY or the origin remote']]
  const { pages: want, actions } = settings()

  try {
    const workflows = JSON.parse(gh('api', `repos/${slug}/actions/workflows`, '--paginate', '--slurp')).flatMap((page) => page.workflows)
    report.push(...workflowsReport(workflows, slug))
  } catch (e) {
    fail(`workflows are not readable (${e.message})`)
  }

  try {
    report.push(...actionsReport(JSON.parse(gh('api', `repos/${slug}/actions/permissions`)), actions, slug))
  } catch (e) {
    fail(`the Actions permissions are not readable (${e.message})`)
  }

  let actual = null
  try {
    actual = readPages(slug)
  } catch (e) {
    fail(`Pages is not enabled or not readable (${e.message}); check https://github.com/${slug}/settings/pages`)
  }
  if (actual) {
    const errors = settingsCheck(actual, want, slug)
    errors.forEach(fail)
    if (!errors.length) ok(`Pages publishes ${actual.html_url} from GitHub Actions${actual.https_enforced ? ', HTTPS enforced' : ''}`)
    const site = expectedSite(want, slug)
    const smokeErrors = await smoke(site, 0)
    smokeErrors.forEach((e) => fail(`site: ${e}`))
    if (!smokeErrors.length) ok(`site ${site} serves the index and the current catalog`)
  }
  return report
}

async function main(mode, rest) {
  const opts = { _: [] }
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--retries') opts.retries = rest[++i]
    else if (rest[i] === '--manifest') {
      opts.manifest = rest[++i]
      if (!opts.manifest) throw new Error('--manifest names a file')
    }
    else opts._.push(rest[i])
  }
  switch (mode) {
    case 'pages': {
      const errors = pagesCheck(opts._[0])
      errors.forEach((e) => console.error(`pages: ${e}`))
      process.exit(errors.length ? 1 : 0)
    }
    case 'settings': {
      const slug = repoSlug()
      const errors = settingsCheck(readPages(slug), settings().pages, slug)
      errors.forEach((e) => console.error(`settings: ${e}`))
      if (!errors.length) console.log(`settings: Pages of ${slug} match ${SETTINGS}`)
      process.exit(errors.length ? 1 : 0)
    }
    case 'built': {
      const [dir, file] = opts._
      if (!dir || !file) throw new Error('usage: site.mjs built <dir> <manifest>')
      // the origin the build must have: the one settings.json gives Pages,
      // which hugs.json must agree with, on every event, pull requests too
      const site = showcaseSite()
      const expected = expectedSite(settings().pages, repoSlug())
      if (!site) throw new Error(`no site in ${HUGS}`)
      if (!expected) throw new Error('cannot resolve the repository; set GITHUB_REPOSITORY or the origin remote')
      const errors = slash(site) === expected ? builtErrors(dir, readManifest(file), tapItems(), expected) : [`${HUGS} gives the site ${site}, ${SETTINGS} expects ${expected}; make them agree`]
      errors.forEach((e) => console.error(`built: ${e}`))
      if (!errors.length) console.log(`built: ${dir} is the build of the manifest and shows the ${tapItems().length} packages of the tap`)
      process.exit(errors.length ? 1 : 0)
    }
    case 'smoke': {
      const manifest = opts.manifest ? readManifest(opts.manifest) : null
      const errors = await smoke(opts._[0], Number(opts.retries ?? 20), { items: tapItems(), pages: settings().pages, slug: repoSlug(), manifest })
      errors.forEach((e) => console.error(`smoke: ${e}`))
      process.exit(errors.length ? 1 : 0)
    }
    case 'doctor': {
      const report = await doctor()
      for (const [status, msg] of report) console.log(`${status.padEnd(6)} ${msg}`)
      process.exit(report.some(([s]) => s === 'fail') ? 1 : 0)
    }
    default:
      console.error('usage: site.mjs pages|settings|built|smoke|doctor ...')
      process.exit(2)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main(process.argv[2], process.argv.slice(3))
  } catch (e) {
    console.error(`site: ${e.message}`)
    process.exit(1)
  }
}
