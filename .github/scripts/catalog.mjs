#!/usr/bin/env node
// The catalog of the tap, from the command line. Zero dependencies: Node and git.
//
//   catalog.mjs check    (offline: the package files, the cards and the files of history agree; a card behind its package is a warning here, a refusal of brew-action's check)
//   catalog.mjs list     (the packages as the site shows them, one per line)
//
// The records catalog/<name>/index.json are checked against the schema of
// brew-action by its own command (CONTRACT.md §7), not here:
//   node <brew-action>/scripts/catalog-check.mjs .
// This script checks what that command leaves to the tap: its package files.
// Run it from anywhere inside the repository; it works on the repository root.

import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { scanTap } from '../../docs/catalog.mjs'
import { buildModel } from '../../docs/hub/model.mjs'

const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim()

// Errors stop the build; warnings are printed and pass (a stale record waits
// for the next publication of its project, a package without a record for its
// first one). A revoked package is hidden by the site and checked here
// only for leftovers: its record and history must be gone.
export function checkTap(dir = root) {
  const errors = []
  const files = scanTap(dir)
  for (const f of files) {
    if (!f.version) errors.push(`${f.file}: no version`)
    if (!f.repository && !f.revoked) errors.push(`${f.file}: no download from GitHub releases; describe finds the repository of a package by that URL, and the site links it`)
  }
  const names = new Set(files.map((f) => f.name))
  const catalog = join(dir, 'catalog')
  if (existsSync(catalog)) {
    for (const name of readdirSync(catalog, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
      if (!names.has(name)) errors.push(`catalog/${name}: no Formula/${name}.rb or Casks/${name}.rb; delete the record with its package`)
    }
  }
  const model = buildModel({ tap: dir, records: dir })
  // the files of history: a file not by #Version, of another
  // repository or that differs from its record stops the build
  errors.push(...model.errors)
  const warnings = model.warnings.filter((w) => !w.includes('a record without a package file') && !model.errors.includes(w))
  return { errors, warnings, packages: model.packages }
}

function main(mode) {
  switch (mode) {
    case 'check': {
      const { errors, warnings, packages } = checkTap()
      warnings.forEach((w) => console.log(`catalog: warning: ${w}`))
      errors.forEach((e) => console.error(`catalog: ${e}`))
      if (!errors.length) console.log(`catalog: ${packages.length} packages, ${packages.filter((p) => p.form).length} with a record`)
      process.exit(errors.length ? 1 : 0)
    }
    case 'list': {
      for (const p of checkTap().packages) {
        console.log([p.package, p.install ?? `no card: ${p.name}`, p.version, p.date ?? '-', p.profile ?? p.form ?? 'no record', p.repository ?? '-'].join('\t'))
      }
      break
    }
    default:
      console.error('usage: catalog.mjs check|list')
      process.exit(2)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv[2])
}
