#!/usr/bin/env node
// The build of the site of the tap: the hub catalog, from
//
//   - the records catalog/<name>/index.json and the files of history
//     history/<name>/<tag>.json, written by brew-action;
//   - the package files Formula/*.rb and Casks/*.rb.
//
//   node docs/hub/build.mjs --out <dir> [--site <url>] [--tap <dir>] [--records <dir>] [--now <RFC3339>]
//
// --site     the public origin the site is built for (default SITE_URL, else
//            https://brew.octolab.org/): canonical and Open Graph
// --tap      the hub: Formula/ and Casks/ (default: the repository)
// --records  the directory that holds catalog/ and history/ (default: --tap)
//
// Offline: the neighbours come only from the field neighbors of each record
//, so the build reads no other hub, calls no API and reads no history
// of git. Writes <out>/index.html, <out>/<name>/index.html with the media of
// the record, <out>/404.html, <out>/style.css and the icon and the social
// preview of the site; prints the warnings of the build. A revoked package
// has no page.

import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { buildModel, SITE } from './model.mjs'
import { render404, renderHome, renderPackage } from './render.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const slash = (u) => u.replace(/\/*$/, '/')

export function build(opts) {
  const tap = resolve(opts.tap ?? join(here, '../..'))
  const site = slash(opts.site ?? SITE)
  const model = buildModel({
    tap,
    records: resolve(opts.records ?? tap),
    now: opts.now ?? new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    site,
  })
  const out = resolve(opts.out)
  rmSync(out, { recursive: true, force: true })
  mkdirSync(out, { recursive: true })
  writeFileSync(join(out, 'index.html'), renderHome(model))
  writeFileSync(join(out, '404.html'), render404(model))
  for (const p of model.packages) {
    mkdirSync(join(out, p.name), { recursive: true })
    writeFileSync(join(out, p.name, 'index.html'), renderPackage(p, model))
    if (p.icon) copyFileSync(p.icon, join(out, p.name, 'icon.svg'))
    if (p.thumb) copyFileSync(p.thumb, join(out, p.name, 'thumb.png'))
  }
  writeFileSync(join(out, 'style.css'), readFileSync(join(here, 'style.css')))
  // the icon and the social preview of the site: files of the hub, by hand
  for (const f of ['icon.svg', 'og.png']) if (existsSync(join(here, '../public', f))) copyFileSync(join(here, '../public', f), join(out, f))
  return model
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: Object.fromEntries(['out', 'site', 'tap', 'records', 'now'].map((k) => [k, { type: 'string' }])) })
  if (!values.out) {
    console.error('usage: build.mjs --out <dir> [--site <url>] [--tap <dir>] [--records <dir>] [--now <time>]')
    process.exit(2)
  }
  const model = build({ ...values, site: values.site || process.env.SITE_URL || undefined })
  const forms = model.packages.reduce((a, p) => ((a[p.profile ?? p.form ?? 'none'] = (a[p.profile ?? p.form ?? 'none'] ?? 0) + 1), a), {})
  const nb = model.packages.reduce((a, p) => a + Object.keys(p.neighbours).length, 0)
  console.log(`OK ${model.packages.length} packages (${Object.entries(forms).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}) for ${model.site} -> ${resolve(values.out)}`)
  console.log(`neighbours: ${nb} links from the records; versions: ${model.packages.reduce((a, p) => a + p.versions.length, 0)} files of history; revoked: ${model.revoked.join(', ') || 'none'}`)
  for (const w of model.warnings) console.log(`WARN ${w}`)
}
