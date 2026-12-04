// The pages of the catalog: the home page and a page per package with
// its versions. Static HTML with relative links, so the result opens from
// disk without a server.
//
// Rotation (the shelf of the first screen, the frame "Most active", the order
// inside a section) is the catalog's own logic and is not a part of any
// contract.

// The themes of version 1: order and one line each — texts of the site.
export const THEMES = [
  ['agents', 'Agents', 'Tools that run or set up your AI coding agents.'],
  ['dev-workflow', 'Developer workflow', 'Repositories, releases and the commands around them.'],
  ['knowledge', 'Knowledge', 'Your notes, archives and messages, on your machine.'],
  ['productivity', 'Productivity', 'Deadlines, tasks and the daily routine.'],
  ['go-toolkit', 'Go toolkit', 'Libraries, templates and tools for Go developers.'],
  ['platform', 'Platform', 'Services of the shared platform.'],
]
const known = (id) => THEMES.some((t) => t[0] === id)
// a value of an axis outside the reference list is shown as it is:
// `dev-tools` becomes "Dev tools"
const raw = (v) => String(v).replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())

export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const fmt = (d) => (d ? new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '')
const host = (u) => { try { return esc(new URL(u).host) } catch { return esc(u) } }
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

// --- bands -------------------------------------------------------------------

// The leading level of the page: the band of maturity.
// main — a package with a record whose shown state is active or experimental
// and that is not a fork; a derived record whose last release is over a year
// old goes to "earlier": the hub described it, but the project is quiet.
// new — no record: the package file came first, its record follows with the
// next publication (the build reads no history of git, so there is no age to
// tell). earlier — the rest.
export function band(p, now) {
  const age = p.date ? (Date.parse(now) - Date.parse(p.date)) / 864e5 : Infinity
  if (p.form) {
    // legacy and archived are earlier projects; any other status, a value
    // the catalog does not know included, stays with the products
    if (p.fork || ['legacy', 'archived'].includes(p.shownStatus)) return 'earlier'
    if (p.profile === 'derived' && age > 365) return 'earlier'
    return 'main'
  }
  return 'new'
}

const byDate = (a, b) => (b.date ?? '').localeCompare(a.date ?? '') || a.name.localeCompare(b.name)

// --- pieces ------------------------------------------------------------------

// a command of the card, shown as it is; no command, nothing
const cmd = (t, small) => (t ? `<div class="command${small ? ' small' : ''}"><code><span>$</span> ${esc(t)}</code><button type="button">copy</button></div>` : '')

// ctx.base is the path from the current page to the root of the site
function mark(p, size, ctx) {
  const style = `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.55)}px`
  if (p.icon) return `<span class="mark" style="${style}"><img src="${ctx.base}${p.name}/icon.svg" alt=""></span>`
  return `<span class="mark" style="${style}">${p.emoji ? esc(p.emoji) : esc(p.shown.title[0].toUpperCase())}</span>`
}
const pkgHref = (p, ctx) => `${ctx.base}${p.name}/index.html`
// the platforms of the card (Go os/arch), in the words of the page
const ARCH_NAME = { arm64: 'arm64', amd64: 'x86_64' }
const osOf = (p) => new Set(p.facts.platforms.map((x) => x.split('/')[0]))
const archOf = (p) => [...new Set(p.facts.platforms.map((x) => x.split('/')[1]))].map((a) => ARCH_NAME[a] ?? a).sort()
const platforms = (p) => {
  const out = []
  if (osOf(p).has('darwin')) out.push(p.facts.minimum ? `macOS ${p.facts.minimum}+` : 'macOS')
  if (osOf(p).has('linux')) out.push('Linux')
  const arch = archOf(p)
  if (arch.length === 1 && arch[0] === 'arm64') out.push('Apple Silicon')
  else if (arch.length) out.push(arch.join(' and '))
  return out
}
const factsLine = (p) => [...p.facts.apps, ...p.facts.binaries].join(', ')
const statusLabel = (p) => (p.archived ? (p.fork ? 'Archived fork' : 'Archived') : p.fork ? 'Fork' : !p.form ? 'No description' : p.status === 'legacy' ? 'Earlier project' : p.profile === 'derived' ? 'No release for a year' : raw(p.shownStatus))
// the note of the chronology, else the GitHub release; both are null for a stale record
const versionLink = (p) => (p.notes || p.release ? `<a href="${esc(p.notes ?? p.release)}" title="${p.notes ? 'Release notes' : 'GitHub release'}">v${esc(p.version)}</a>` : `v${esc(p.version)}`)
const prerelease = (p) => (p.stage === 'prerelease' ? ' <span class="tag">prerelease</span>' : '')

// The badges of the neighbours: only from the field neighbors of the record.
function nbBadges(p) {
  const n = p.neighbours
  const out = []
  if (n.install) out.push(`<a class="b nb" href="${esc(n.install.url)}" title="install.octolab.org">install script</a>`)
  if (n.skills) out.push(`<a class="b nb" href="${esc(n.skills.url)}" title="skills catalog">${n.skills.skills ? count(n.skills.skills.length, 'skill') : 'skills'}</a>`)
  if (n.vanity) out.push(`<a class="b nb" href="${esc(n.vanity.url)}" title="go.octolab.org">go install</a>`)
  return out.join('')
}

// What a chip of the facets matches; the kind facet takes only a declared kind.
export function facetsOf(p) {
  const arch = archOf(p)
  return {
    kind: p.kind ? [p.kind] : [],
    package: [p.package],
    platform: [...(osOf(p).has('linux') ? ['Linux'] : []), ...(arch.includes('arm64') ? ['Apple Silicon'] : []), ...(arch.includes('x86_64') ? ['Intel'] : [])],
    service: p.service ? ['local service'] : [],
    family: p.family ? [p.family] : [],
    nb: [p.neighbours.install && 'install script', p.neighbours.skills && 'skills', p.neighbours.vanity && 'go install'].filter(Boolean),
    stage: [p.stage],
  }
}
// what the smoke test of the deployed site looks for: the package and the
// version of its file in the tap (.github/scripts/site.mjs)
const dataPkg = (p) => `data-package="octolab/tap/${esc(p.name)}" data-version="${esc(p.version ?? '')}"`
const facetAttr = (p) => esc(Object.entries(facetsOf(p)).flatMap(([k, vs]) => vs.map((v) => `${k}|${v}`)).join(';'))

function card(p, ctx, tag = 'article') {
  const facts = factsLine(p)
  const siteLink = p.url ? `<a href="${esc(p.url)}">${host(p.url)} ↗</a>` : ''
  return `<${tag} class="card" id="${p.name}" ${dataPkg(p)} data-facets="${facetAttr(p)}">
  <header class="head">${mark(p, 44, ctx)}<div><h3><a href="${pkgHref(p, ctx)}">${esc(p.shown.title)}</a></h3>
  <span class="ver">${versionLink(p)} · ${fmt(p.date)}${prerelease(p)}</span></div></header>
  <div class="badges"><span class="b">${p.package}</span>${p.shown.kindBadge ? `<span class="b kind">${esc(p.shown.kindBadge)}</span>` : ''}${p.family ? `<span class="b">${esc(p.family)}</span>` : ''}${p.shownStatus !== 'active' ? `<span class="b exp">${esc(p.shownStatus)}</span>` : ''}${nbBadges(p)}</div>
  ${p.shown.about ? `<p class="slogan">${esc(p.shown.about)}</p>` : ''}
  ${p.description ? `<p class="desc">${esc(p.description)}</p>` : ''}
  ${p.whatsNew ? `<p class="whatsnew"><b>${esc(p.tag)}</b>${esc(p.whatsNew)}</p>` : ''}
  <ul class="facts">${facts ? `<li>${esc(facts)}</li>` : ''}${platforms(p).map((x) => `<li>${x}</li>`).join('')}${p.service?.url ? `<li>macOS service :${/:(\d+)\/$/.exec(p.service.url)?.[1] ?? ''}</li>` : p.service ? '<li>macOS service</li>' : ''}</ul>
  ${cmd(p.install)}
  <nav class="links">${siteLink}${p.shown.repository ? `<a href="https://github.com/${esc(p.shown.repository)}">Repository</a>` : ''}${p.notes ? `<a href="${esc(p.notes)}">Release notes</a>` : ''}<a href="${pkgHref(p, ctx)}">All about ${esc(p.shown.title)} →</a></nav>
</${tag}>`
}

function row(p, b, ctx) {
  const st = b === 'new' ? '<span class="st new">Just published</span>' : `<span class="st">${esc(statusLabel(p))}</span>`
  return `<article class="row" id="${p.name}" ${dataPkg(p)} data-facets="${facetAttr(p)}">${mark(p, 32, ctx)}<div><h3><a href="${pkgHref(p, ctx)}">${esc(p.shown.title)}</a>${st}${p.kind === 'template' ? '<span class="st">template</span>' : ''}</h3>${p.shown.about ? `<p>${esc(p.shown.about)}</p>` : ''}${p.upstream ? `<p>Fork of <a href="https://github.com/${esc(p.upstream)}">${esc(p.upstream)}</a></p>` : ''}</div>
  <div class="side"><span class="ver">${versionLink(p)} · ${fmt(p.date)}${prerelease(p)}</span>${cmd(p.install, true)}</div></article>`
}

function panel(p, i, ctx) {
  const facts = [factsLine(p), ...platforms(p)].filter(Boolean).join(' · ')
  let svc = ''
  if (p.service && p.life.start) {
    svc = `<p class="tc"># on macOS, keep its service running</p>${cmd(p.life.start)}`
    if (p.service.open) svc += cmd(p.service.open)
    else if (p.service.url) svc += `<p class="tc"># then open <a href="${esc(p.service.url)}">${esc(p.service.url.replace(/^http:\/\/|\/$/g, ''))}</a></p>`
  }
  return `<div class="terminal" data-panel="${i}"${i ? ' hidden' : ''}><div class="tbar"><span>●●● zsh — octolab/tap/${p.name}</span><span class="v">v${esc(p.version)}</span></div><div class="tbody">
   ${p.shown.about ? `<p class="tc"># ${esc(p.shown.about)}</p>` : ''}${cmd(p.install)}${p.whatsNew ? `<p class="tc new"># new in ${esc(p.tag)}: ${esc(p.whatsNew)}</p>` : ''}<p class="tc"># ${esc(facts)}</p>
   ${svc}${cmd(p.facts.versionCommand)}</div><div class="tcap"><span>${p.life.upgrade ? `Later: <code>${esc(p.life.upgrade)}</code>` : ''}</span><a href="${pkgHref(p, ctx)}">${p.url ? host(p.url) : 'All about it'} ↗</a></div></div>`
}

function hero(shelf, list, ctx) {
  const latest = list.slice().sort(byDate)[0]
  const f = list.filter((p) => p.package === 'formula').length
  const c = list.filter((p) => p.package === 'cask').length
  const tabs = shelf.length ? `<div class="shelf-tabs" role="tablist">${shelf.map((p, i) => `<button role="tab" aria-selected="${i === 0}" data-tab="${i}">${mark(p, 18, ctx)}<span>${esc(p.shown.title)}</span></button>`).join('')}</div>${shelf.map((p, i) => panel(p, i, ctx)).join('')}` : ''
  const pill = latest ? `<a class="pill" href="${latest.notes ?? latest.release ? esc(latest.notes ?? latest.release) : pkgHref(latest, ctx)}"><span>Last release · ${esc(latest.shown.title)} v${esc(latest.version)}</span><span>↗</span></a>` : ''
  return `<section class="hero"><div>${pill}
  <p class="eyebrow">THE HOMEBREW TAP OF OCTOLAB</p><h1>Every OctoLab tool, <em>one&nbsp;tap away.</em></h1>
  <p class="lead">Tools for agents, repositories, knowledge and the daily routine, installed and upgraded with Homebrew. Each card says what a package does, which version you get and where its own site lives.</p>
  <div class="actions">${cmd('brew tap octolab/tap')}${list.length ? '<a href="#products">Browse the catalog ↓</a>' : ''}</div>
  <p class="note">${count(f, 'formula', 'formulae')} · ${count(c, 'cask')} · macOS &amp; Linux · free and open source</p></div>
  <div>${tabs}</div></section>`
}

function facets(list) {
  const groups = [['kind', 'kind'], ['package', 'package'], ['platform', 'runs on'], ['service', ''], ['family', 'family'], ['nb', 'also in'], ['stage', 'version']]
  const html = groups.map(([k, label]) => {
    const vals = [...new Set(list.flatMap((p) => facetsOf(p)[k]))].sort()
    if (!vals.length) return ''
    return `<span class="grp">${label ? `<span class="label">${label.toUpperCase()}</span>` : ''}${vals.map((v) => `<button class="chip" aria-pressed="false" data-f="${esc(`${k}|${v}`)}">${esc(v)}<span class="n">${list.filter((p) => facetsOf(p)[k].includes(v)).length}</span></button>`).join('')}</span>`
  }).join('')
  return `<div class="facets" role="group" aria-label="Filter">${html}</div>`
}

const NUM = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight']

export function renderHome(model) {
  const ctx = { base: './', site: model.site, path: '' }
  const list = model.packages
  if (!list.length) return page(TITLE, `${hero([], list, ctx)}<div class="empty section">No packages yet. When a project publishes its first release here, it appears on this page.</div>`, ctx)
  const now = model.now
  const main = list.filter((p) => band(p, now) === 'main').sort(byDate)
  let shelf = main.filter((p) => p.shownStatus === 'active').slice(0, 3)
  if (shelf.length < 3) shelf = shelf.concat(list.filter((p) => !shelf.includes(p) && band(p, now) !== 'earlier').sort(byDate).slice(0, 3 - shelf.length))
  const frame = main.filter((p) => p.shownStatus === 'active').sort((a, b) => b.pubs90 - a.pubs90 || byDate(a, b))[0]
  // a theme outside the reference list gets a section of its own, named by
  // its value, after the known ones
  const unknown = [...new Set(main.map((p) => p.theme).filter((t) => t && !known(t)))].sort()
  const themed = [...THEMES, ...unknown.map((id) => [id, raw(id), ''])].map(([id, label, line]) => ({ id, label, line, items: main.filter((p) => p.theme === id) })).filter((t) => t.items.length)
  const other = main.filter((p) => !p.theme)
  const fresh = list.filter((p) => band(p, now) === 'new').sort(byDate)
  const earlier = list.filter((p) => band(p, now) === 'earlier').sort(byDate)
  const services = list.filter((p) => p.service && band(p, now) !== 'earlier')
  let h = hero(shelf, list, ctx) + facets(list)
  if (frame && frame.pubs90 > 0) {
    const art = frame.thumb ? `<img src="./${frame.name}/thumb.png" alt="">` : esc(frame.emoji ?? frame.shown.title[0].toUpperCase())
    h += `<section class="section" id="frame" aria-label="Most active"><p class="eyebrow">MOST ACTIVE THIS QUARTER</p><h2>${count(frame.pubs90, 'release')} in 90 days.</h2>
   <div class="frame"><div class="thumb${frame.thumb ? ' has' : ''}">${art}</div><div class="body">${card(frame, ctx, 'div')}</div></div></section>`
  }
  h += '<section class="section" id="products"><p class="eyebrow">01 / PRODUCTS BY THEME</p><h2>Tools in active development, grouped by what they help with.</h2><p class="slead">Every release updates its package here. Inside a theme, the latest release comes first.</p><div class="themes">'
  for (const t of themed) h += `<section class="theme${t.items.length > 1 ? ' wide' : ''}" id="theme-${t.id}"><div class="theme-head"><h3>${esc(t.label)}</h3><span class="count">${t.items.length}</span>${t.line ? `<p>${t.line}</p>` : ''}</div><div class="cards">${t.items.map((p) => card(p, ctx)).join('')}</div></section>`
  if (other.length) h += `<section class="theme wide" id="theme-more"><div class="theme-head"><h3>More tools</h3><span class="count">${other.length}</span><p>Described by their projects, without a theme.</p></div><div class="cards">${other.map((p) => card(p, ctx)).join('')}</div></section>`
  if (!main.length) h += '<p class="slead">No described products yet.</p>'
  h += '</div></section>'
  if (services.length) {
    h += `<section class="services" id="services"><div><p class="eyebrow">LOCAL SERVICES</p><h2>${NUM[services.length - 1] ?? services.length} of them keep a page open on your Mac.</h2><p>On macOS, <code>brew services</code> runs each of them as you, without root. They listen on loopback only.</p></div><ul class="slist">${services.map((p) => `<li><span class="sname">${mark(p, 22, ctx)}${esc(p.shown.title)}</span>${p.life?.start ? cmd(p.life.start, true) : ''}<span class="addr">${p.service.open ? `<code>${esc(p.service.open)}</code>` : p.service.url ? `<a href="${esc(p.service.url)}">${esc(p.service.url.replace(/^http:\/\/|\/$/g, ''))}</a>` : 'address not published'}</span></li>`).join('')}</ul></section>`
  }
  let n = 2
  if (fresh.length) {
    h += `<section class="section" id="new"><p class="eyebrow">0${n++} / JUST PUBLISHED</p><h2>In the tap already, described soon.</h2><p class="slead">The hub has not described these packages yet, so these rows show what the Formula or the Cask says about itself.</p><div class="rows">${fresh.map((p, i) => row(p, 'new', ctx).replace('<article class="row"', `<article class="row"${i >= 6 ? ' data-more hidden' : ''}`)).join('')}</div>${fresh.length > 6 ? `<button class="more" id="moreNew">and ${fresh.length - 6} more ▾</button>` : ''}</section>`
  }
  if (earlier.length) h += `<section class="section" id="earlier"><p class="eyebrow">0${n} / FORKS AND EARLIER PROJECTS</p><details class="earlier"><summary><span><b>Still installable, no longer in active development.</b> <span class="note">${count(earlier.length, 'package')}</span></span></summary><div class="rows">${earlier.map((p) => row(p, 'earlier', ctx)).join('')}</div></details></section>`
  const last = list.slice().sort(byDate)[0]
  h += `<section class="section"><p class="eyebrow">GOOD TO KNOW</p><h2>Name the tap, and Homebrew does the rest.</h2><div class="grid4"><div><b>Always the full name</b><p>The commands here always say <code>octolab/tap/&lt;name&gt;</code>.</p></div><div><b>Upgrades come with Homebrew</b><p><code>brew update</code> and <code>brew upgrade</code>.</p></div><div><b>The page follows the tap</b><p>Every publication of a project rebuilds it. Last release: ${fmt(last.date)}.</p></div><div><b>Something broken?</b><p><a href="https://github.com/octolab/homebrew-tap/issues">Issues of the tap</a>.</p></div></div></section>`
  return page(TITLE, h, ctx)
}

// GitHub Pages serves 404.html for any address it does not have, at that
// address: its links start at the root of the site
export function render404(model) {
  const ctx = { base: new URL(model.site).pathname, site: model.site, path: null, description: 'This page is not in the tap.' }
  return page('Not found · octolab/tap', `<section class="section"><p class="eyebrow">404</p><h2>This page is not in the tap.</h2><p class="slead">The package may have been renamed or removed. <a href="${ctx.base}index.html">Every package of octolab/tap</a> is on the first page.</p></section>`, ctx)
}

// The versions of a package: the files of history, newest first.
// Homebrew installs only the current one, so a version has no command;
// the one whose file carries an install is the one brew installs.
function versionsBlock(p) {
  if (!p.versions.length) return ''
  const li = (h) => {
    const link = h.notes?.url ?? h.links?.release ?? null
    const slogan = h.slogan ?? h.notes?.slogan ?? null
    // the day the version came to the tap; a version the first filling found
    // without a tag of the tap has no such day and shows none
    const when = h.listed_at ? `in the tap ${fmt(h.listed_at)}` : ''
    const now = h.tag === p.tag && p.current
    return `<li${now ? ' class="now"' : ''}><span class="vt">${link ? `<a href="${esc(link)}" title="${h.notes?.url ? 'Release notes' : 'GitHub release'}">${esc(h.tag)}</a>` : esc(h.tag)}</span><span class="vd">${when}</span><span class="vs">${slogan ? esc(slogan) : ''}${h.install !== null && h.install !== undefined ? ' <span class="tag">installed by brew</span>' : ''}</span></li>`
  }
  return `<section class="section" id="versions"><p class="eyebrow">VERSIONS IN THE TAP</p><p class="slead">${count(p.versions.length, 'version')} published here. Homebrew installs the current one; <code>brew upgrade</code> moves to it.</p><ul class="versions">${p.versions.map(li).join('')}</ul></section>`
}

export function renderPackage(p, model) {
  const ctx = { base: '../', site: model.site, path: `${p.name}/`, description: p.shown.about ?? undefined }
  const n = p.neighbours
  const later = [p.life.upgrade && `Upgrades with <code>${esc(p.life.upgrade)}</code>`, p.life.remove && `removes with <code>${esc(p.life.remove)}</code>`].filter(Boolean).join('; ')
  const ways = [`<div class="way"><h4>Homebrew</h4>${cmd(p.install)}${later ? `<p>${later}.</p>` : ''}</div>`]
  if (n.install) {
    const c = n.install.install?.find((x) => x.id === 'curl')
    ways.push(`<div class="way"><h4>Install script <a class="b nb" href="${esc(n.install.url)}">install.octolab.org</a></h4>${c ? cmd(c.command) : ''}<p>${n.install.since ? `Installs ${esc(n.install.since)} and later.` : `<a href="${esc(n.install.url)}">The card in the install catalog</a>.`}</p></div>`)
  }
  if (n.vanity) {
    const cmds = (n.vanity.install ?? []).filter((x) => x.id === 'go-install').map((x) => x.command)
    const get = (n.vanity.install ?? []).filter((x) => x.id === 'go-get').map((x) => x.command)
    ways.push(`<div class="way"><h4>Go <a class="b nb" href="${esc(n.vanity.url)}">go.octolab.org</a></h4>${(cmds.length ? cmds : get).map((x) => cmd(x)).join('')}<p><a href="${esc(n.vanity.url)}">The card in the Go catalog</a>.</p></div>`)
  }
  if (n.skills) ways.push(`<div class="way"><h4>Skills for your agent <a class="b nb" href="${esc(n.skills.url)}">octolab/skills</a></h4><p>${n.skills.skills ? `${count(n.skills.skills.length, 'skill')} (${esc(n.skills.skills.join(', '))}): ` : ''}<a href="${esc(n.skills.url)}">the card in the skills catalog</a>.</p></div>`)
  const by = p.profile === 'derived' ? `${esc(p.publisher)} · described by the hub` : p.profile === 'published' ? `${esc(p.publisher)} · published with the release` : 'no record yet'
  const art = p.thumb ? `<img src="./thumb.png" alt="">` : esc(p.emoji ?? p.shown.title[0].toUpperCase())
  const h = `<p class="eyebrow"><a href="../index.html">← octolab/tap</a> / ${p.package.toUpperCase()}</p>
  <div class="pkg-top"><div><div class="head">${mark(p, 64, ctx)}<div><h1 class="pkg-title">${esc(p.shown.title)}</h1><span class="ver">v${esc(p.version)}${p.current ? '' : ` (record of ${esc(p.tag)})`} · ${fmt(p.date)}${p.notes ? ` · <a href="${esc(p.notes)}">release notes</a>` : ''}${p.release ? ` · <a href="${esc(p.release)}">GitHub release</a>` : ''}${p.url ? ` · <a href="${esc(p.url)}">${host(p.url)}</a>` : ''}</span></div></div>
  <div class="badges">${p.theme ? `<span class="b">${esc(p.theme)}</span>` : ''}${p.shown.kindBadge ? `<span class="b kind">${esc(p.shown.kindBadge)}</span>` : ''}${p.family ? `<span class="b">${esc(p.family)}</span>` : ''}${p.stage === 'prerelease' ? '<span class="b exp">prerelease</span>' : ''}${p.shownStatus !== 'active' ? `<span class="b exp">${esc(p.shownStatus)}</span>` : ''}${p.fork ? '<span class="b">fork</span>' : ''}${nbBadges(p)}</div>
  ${p.shown.about ? `<p class="slogan">${esc(p.shown.about)}</p>` : ''}${p.description ? `<p class="desc">${esc(p.description)}</p>` : ''}${p.whatsNew ? `<p class="whatsnew"><b>${esc(p.tag)}</b>${esc(p.whatsNew)}</p>` : ''}</div>
  <div class="thumb big${p.thumb ? ' has' : ''}">${art}</div></div>
  <section class="section"><p class="eyebrow">ALL WAYS TO INSTALL</p><div class="ways">${ways.join('')}</div></section>
  ${p.service ? `<section class="section"><p class="eyebrow">LOCAL SERVICE</p>${cmd(p.life.start)}<p class="desc">${p.service.open ? `Open it with <code>${esc(p.service.open)}</code>.` : p.service.url ? `Then open <a href="${esc(p.service.url)}">${esc(p.service.url)}</a>.` : 'The project has not published the address of its service.'}</p></section>` : ''}
  ${versionsBlock(p)}
  <section class="section"><p class="eyebrow">FACTS OF THE ${p.package.toUpperCase()}</p><dl class="kv"><dt>${p.facts.apps.length ? 'app' : 'binaries'}</dt><dd>${esc(factsLine(p)) || '—'}</dd><dt>platforms</dt><dd>${platforms(p).join(' · ')}</dd>${p.facts.minimum ? `<dt>minimum macOS</dt><dd>${esc(p.facts.minimum)}</dd>` : ''}${p.shown.license ? `<dt>license</dt><dd>${esc(p.shown.license)}</dd>` : ''}${p.facts.versionCommand ? `<dt>version check</dt><dd><code>${esc(p.facts.versionCommand)}</code></dd>` : ''}${p.life.stop ? `<dt>stop the service</dt><dd><code>${esc(p.life.stop)}</code></dd>` : ''}${p.published_at ? `<dt>released</dt><dd>${fmt(p.published_at)}</dd>` : ''}${p.listed_at ? `<dt>in the tap</dt><dd>${fmt(p.listed_at)}</dd>` : ''}${p.shown.repository ? `<dt>repository</dt><dd><a href="https://github.com/${esc(p.shown.repository)}">${esc(p.shown.repository)}</a>${p.repository_id ? ` · id ${p.repository_id}` : ''}</dd>` : ''}${p.upstream ? `<dt>fork of</dt><dd><a href="https://github.com/${esc(p.upstream)}">${esc(p.upstream)}</a></dd>` : ''}<dt>record</dt><dd>${by}</dd></dl></section>`
  return page(`${p.shown.title} · octolab/tap`, h, ctx)
}

const SCRIPT = `
document.querySelectorAll('.command button').forEach(b=>b.onclick=()=>{navigator.clipboard?.writeText(b.previousElementSibling.textContent.replace(/^\\$\\s*/,''));b.textContent='copied';setTimeout(()=>b.textContent='copy',1200)});
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.setAttribute('aria-selected',x===b));document.querySelectorAll('[data-panel]').forEach(x=>x.hidden=x.dataset.panel!==b.dataset.tab)});
let facet=null;
document.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{facet=facet===b.dataset.f?null:b.dataset.f;document.querySelectorAll('[data-f]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.f===facet));
 document.querySelectorAll('[data-facets]').forEach(x=>{x.classList.toggle('off',!!facet&&!x.dataset.facets.split(';').includes(facet))});
 document.querySelectorAll('.theme').forEach(t=>t.classList.toggle('off',!!facet&&!t.querySelector('.card:not(.off)')));
 const fr=document.getElementById('frame'); if(fr) fr.classList.toggle('off',!!facet); const sv=document.getElementById('services'); if(sv) sv.classList.toggle('off',!!facet)});
const m=document.getElementById('moreNew'); if(m) m.onclick=()=>{const rows=document.querySelectorAll('[data-more]');const open=rows[0]?.hidden;rows.forEach(r=>r.hidden=!open);m.textContent=open?'show fewer ▴':'and '+rows.length+' more ▾'};
`

export const TITLE = 'octolab/tap — Every OctoLab tool, one tap away.'
export const DESCRIPTION = 'The Homebrew tap of OctoLab: every package it holds, with the version it installs and a link to the project’s own site.'

// ctx.site is the public origin the site is built for (SITE_URL), ctx.path
// the page under it (null: no address of its own, the 404 page); canonical
// and Open Graph need absolute addresses
function page(title, body, ctx) {
  const url = ctx.path === null ? null : `${ctx.site}${ctx.path}`
  const description = ctx.description ?? DESCRIPTION
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}">
${url ? `<link rel="canonical" href="${esc(url)}">` : ''}<link rel="icon" href="${ctx.base}icon.svg" type="image/svg+xml">
<meta property="og:type" content="website"><meta property="og:site_name" content="octolab/tap"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">${url ? `<meta property="og:url" content="${esc(url)}">` : ''}
<meta property="og:image" content="${esc(ctx.site)}og.png"><meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="${ctx.base}style.css">
<script>if(matchMedia('(prefers-color-scheme: dark)').matches&&!/[?&]theme=light/.test(location.search))document.documentElement.classList.add('dark')</script></head>
<body><header class="nav"><a href="${ctx.base}index.html"><strong>octolab/tap</strong></a><span>${esc(new URL(ctx.site).host)}</span></header>
<main class="home">${body}</main>
<script>${SCRIPT}</script></body></html>
`
}
