#!/usr/bin/env node
// The package files of the tap, from the command line. Zero dependencies: Node and git.
//
//   catalog.mjs check    (offline: every package file has a version and downloads from GitHub releases; every card has its package file)
//   catalog.mjs list     (the packages of the tap, one per line)
//
// The cards catalog/<name>/index.json and the files of history are checked
// against the package files by the command of brew-action:
//   node <brew-action>/scripts/catalog-check.mjs .
// and against the contract of Hugs by its check. This script checks what
// those leave to the tap: its package files.
// Run it from anywhere inside the repository; it works on the repository root.

import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export const TAP = 'octolab/tap'
export const KINDS = { formula: 'Formula', cask: 'Casks' }

// A Ruby string literal in double quotes; GoReleaser writes multi-line ones.
const string = (text, key) => {
  const m = new RegExp(`^\\s*${key}\\s+"((?:[^"\\\\]|\\\\.)*)"`, 'm').exec(text)
  return m ? m[1].replace(/\\(.)/g, '$1').replace(/\s+/g, ' ').trim() : null
}

// The sign of revocation: `disable!` or `deprecate!` whose `because:` is
// a string that starts with "revoked", e.g.
//   deprecate! date: "2026-12-06", because: "revoked: <reason>"
// The revoke script of brew-action writes it into the package file in place
// of deleting the file; the site does not show such a package. A plain
// deprecation by the project is not a revocation: the package stays.
export const revoked = (text) => /^\s*(?:disable|deprecate)![^\n]*\bbecause:\s*"revoked\b/m.test(text)

// owner/name of the GitHub repository whose releases the package downloads
const repository = (text) => /url\s+"https:\/\/github\.com\/([^/"]+\/[^/"]+)\/releases\/download\//.exec(text)?.[1] ?? null

export const parseFormula = (text) => ({ version: string(text, 'version'), repository: repository(text), revoked: revoked(text) })

export const parseCask = (text) => ({ version: string(text, 'version'), repository: repository(text.replace(/#\{version\}/g, '0')), revoked: revoked(text) })

// The packages of the tap, from the files themselves.
export function scanTap(root) {
  const found = []
  for (const [kind, dir] of Object.entries(KINDS)) {
    const path = join(root, dir)
    if (!existsSync(path)) continue
    for (const file of readdirSync(path).filter((f) => f.endsWith('.rb')).sort()) {
      const text = readFileSync(join(path, file), 'utf8')
      const data = kind === 'cask' ? parseCask(text) : parseFormula(text)
      found.push({ name: file.slice(0, -3), kind, file: `${dir}/${file}`, ...data })
    }
  }
  return found
}

const root = () => execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim()

const cards = (dir) => {
  const catalog = join(dir, 'catalog')
  return existsSync(catalog) ? readdirSync(catalog, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : []
}

// Every problem stops the build. A revoked package is checked only for
// leftovers: its card and its history must be gone.
export function checkTap(dir = root()) {
  const errors = []
  const files = scanTap(dir)
  for (const f of files) {
    if (!f.version) errors.push(`${f.file}: no version`)
    if (!f.repository && !f.revoked) errors.push(`${f.file}: no download from GitHub releases; brew-action finds the repository of a package by that URL`)
    if (f.revoked && (existsSync(join(dir, 'catalog', f.name)) || existsSync(join(dir, 'history', f.name)))) {
      errors.push(`${f.name}: the package is revoked, but catalog/${f.name}/ or history/${f.name}/ is still there; delete them`)
    }
  }
  const names = new Set(files.map((f) => f.name))
  for (const name of cards(dir)) {
    if (!names.has(name)) errors.push(`catalog/${name}: no Formula/${name}.rb or Casks/${name}.rb; delete the card with its package`)
  }
  return { errors, packages: files }
}

function main(mode) {
  switch (mode) {
    case 'check': {
      const { errors, packages } = checkTap()
      errors.forEach((e) => console.error(`catalog: ${e}`))
      if (!errors.length) console.log(`catalog: ${packages.length} packages, ${packages.filter((p) => p.revoked).length} revoked`)
      process.exit(errors.length ? 1 : 0)
    }
    case 'list': {
      const dir = root()
      const carded = new Set(cards(dir))
      for (const p of scanTap(dir)) {
        console.log([`${TAP}/${p.name}`, p.kind, p.version, p.revoked ? 'revoked' : carded.has(p.name) ? 'card' : 'no card', p.repository ?? '-'].join('\t'))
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
