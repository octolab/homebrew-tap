// The package files of the tap: what Formula/*.rb and Casks/*.rb say about
// themselves. The site of the tap reads them for the version the tap
// installs, the fact of a service and the sign of revocation, and for the
// facts of a package that has no card yet; the card, catalog/<name>/index.json,
// carries the facts and the commands of every other (docs/hub/model.mjs).
//
// Zero dependencies: Node only.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const TAP = 'octolab/tap'
export const KINDS = { formula: 'Formula', cask: 'Casks' }

// macOS releases a Cask may require, by the symbol Homebrew uses
const MACOS = { tahoe: '26', sequoia: '15', sonoma: '14', ventura: '13', monterey: '12', big_sur: '11' }
// the name the page shows for the symbol: its number, else its name, e.g.
// "Golden Gate" for a release missing from MACOS
export const macosName = (symbol) => (symbol ? (MACOS[symbol] ?? symbol.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')) : null)

// A Ruby string literal in double quotes; GoReleaser writes multi-line ones.
const string = (text, key) => {
  const m = new RegExp(`^\\s*${key}\\s+"((?:[^"\\\\]|\\\\.)*)"`, 'm').exec(text)
  return m ? m[1].replace(/\\(.)/g, '$1').replace(/\s+/g, ' ').trim() : null
}

const unique = (list) => [...new Set(list)]

// The sign of revocation: `disable!` or `deprecate!` whose `because:` is
// a string that starts with "revoked", e.g.
//   deprecate! date: "2026-12-06", because: "revoked: <reason>"
// The revoke script of brew-action writes it into the package file in place
// of deleting the file; the catalog does not show such a package. A plain
// deprecation by the project is not a revocation: the package stays.
export const revoked = (text) => /^\s*(?:disable|deprecate)![^\n]*\bbecause:\s*"revoked\b/m.test(text)

// owner/name of the GitHub repository whose releases the package downloads
const repository = (text) => /url\s+"https:\/\/github\.com\/([^/"]+\/[^/"]+)\/releases\/download\//.exec(text)?.[1] ?? null

export function parseFormula(text) {
  const os = []
  if (/^\s*on_macos do/m.test(text)) os.push('macOS')
  if (/^\s*on_linux do/m.test(text)) os.push('Linux')
  // `depends_on :macos` at the top: the package installs on macOS only
  if (/^\s*depends_on :macos\b/m.test(text)) os.splice(0, os.length, 'macOS')
  const arch = []
  if (/Hardware::CPU\.arm\?/.test(text)) arch.push('arm64')
  if (/Hardware::CPU\.intel\?/.test(text)) arch.push('x86_64')
  return {
    version: string(text, 'version'),
    desc: string(text, 'desc'),
    homepage: string(text, 'homepage'),
    license: string(text, 'license'),
    repository: repository(text),
    os,
    arch,
    binaries: unique([...text.matchAll(/bin\.install\s+"([^"]+)"/g)].map((m) => m[1])),
    service: /^\s*service do/m.test(text),
    check: versionCheck(text),
    revoked: revoked(text),
  }
}

// The command the Formula's own test runs to print the version, such as
// `pulse version`: system "#{bin}/pulse", "version" or system "#{bin}/x --version".
function versionCheck(text) {
  const test = /^\s*test do([\s\S]*?)^\s*end\b/m.exec(text)?.[1] ?? ''
  const m = /system\s+"#\{bin\}\/([^"\s]+)(?:",\s*"([^"]+)"|\s+([^"]+)")/.exec(test)
  return m ? `${m[1]} ${m[2] ?? m[3]}` : null
}

export function parseCask(text) {
  const arch = /depends_on\s+arch:\s+:(\w+)/.exec(text)?.[1]
  const linux = /^\s*on_linux do/m.test(text)
  const macos = /depends_on\s+macos:\s+(?:">=\s*)?:(\w+)/.exec(text)?.[1]
  return {
    version: string(text, 'version'),
    desc: string(text, 'desc'),
    homepage: string(text, 'homepage'),
    appName: string(text, 'name'),
    license: null,
    repository: repository(text.replace(/#\{version\}/g, '0')),
    os: linux ? ['macOS', 'Linux'] : ['macOS'],
    arch: arch ? [{ arm64: 'arm64', intel: 'x86_64', x86_64: 'x86_64' }[arch] ?? arch] : ['arm64', 'x86_64'],
    minimum: macosName(macos),
    apps: unique([...text.matchAll(/^\s*app\s+"([^"]+)"/gm)].map((m) => m[1])),
    binaries: unique([...text.matchAll(/^\s*binary\s+"([^"]+)"/gm)].map((m) => m[1].split('/').at(-1))),
    service: false,
    check: null,
    revoked: revoked(text),
  }
}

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
