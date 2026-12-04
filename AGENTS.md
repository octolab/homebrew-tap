# Agent guide

This repository is the Homebrew tap `octolab/tap` and the catalog of what it
holds, published at [brew.octolab.org](https://brew.octolab.org/): one card
per package, with what it does, the version the tap installs, the ways to
install it and links to the project. How the site and its workflows work is
in [docs/README.md](docs/README.md).

## What writes what

| Path | Written by | Notes |
| --- | --- | --- |
| `Formula/*.rb`, `Casks/*.rb` | the release workflow of each project | GoReleaser or the project's own script, with a token of the GitHub App "OctoLab Releaser". Never edit them by hand: the next release overwrites them |
| `catalog/<name>/index.json`, `thumb.png`, `icon.svg` | [brew-action](https://github.com/octomation/brew-action) | The card, `schema: 1`: `publish` with each release of a project that uses it, its neighbours in the field `neighbors`, the facts of its package file and its `link` with every command; `describe` once, locally, when the tap was filled first; `rewrite`, locally, when a release of brew-action changes the card. Never edit them by hand: the next publication rewrites them |
| `history/<name>/<tag>.json` | brew-action | One file per version of a package: `publish` writes the file of its version in the same commit as the record, with `install`, the card's command while the tap holds that version, `null` for every other; the first filling wrote the versions the tap already had. Never edit them by hand |
| `cask_renames.json` | by hand | Homebrew's record of renamed Casks, such as `susi` → `sushi` |
| `docs/hub/` | by hand | The build of the site: `model.mjs` reads the records with their neighbours, the files of history and the package files; `render.mjs` writes the pages; `build.mjs` runs it |
| `docs/catalog.mjs` | by hand | The parser of the package files: the version, the service block, the sign of revocation, and the facts of a package that has no card yet |
| `docs/public/`, `docs/scripts/og.html` | by hand | The icon of the site and its social preview |
| `.github/scripts/` | by hand | `catalog.mjs` checks the package files and lists the packages; `site.mjs` checks Pages, the deployed site and the workflows |

The values a card shows come from the record of the package (its title,
slogan, description, site, theme, status, icon, release, the neighbours:
install script, Go module, skills, release note; the facts brew-action read
from the package file: the platforms, the binaries, the apps, the version
command, the lowest macOS; and every command, from its `link`) and from its
package file (the version, the service); the page of a package lists its
versions from `history/`. The site never derives a value of a record and
writes no command of a package, never calls the GitHub API and reads no
other hub; the one command it writes itself is the tap's own, `brew tap
octolab/tap`, and the plain `brew update` and `brew upgrade` of its notes; when a
field is `null` it shows what the package file says instead. A release that rewrites a
Formula or a Cask, or publishes a record, pushes to `main`, which runs
[cd.docs](.github/workflows/cd.docs.yml) and rebuilds the site. Nothing here
changes by hand for a new version or a new package, except the social
preview of a new product (below).

## Add a package

The Formula or the Cask arrives with the first stable release of the
project, and its card with it when the project publishes with brew-action.
A package file without a card stops the check of brew-action: the project
publishes its card, or an owner runs `describe` of brew-action, which writes
a derived one, and commits it.

A project that wants its card to say what it says at its own release
connects brew-action with its skill (see
[docs/README.md](docs/README.md#a-project-joins-the-tap)); the owner of the
organization adds the project to the variable `PUB_BREW`. That is the
project's work and the owner's, not a change here.

`node .github/scripts/catalog.mjs check` stops the build on a file of
`history/` that does not match its record or `#Version` of brew-action
(`install` included), and on a package file
that does not download from GitHub releases, which brew-action cannot follow
to a repository; extend `repository()` in `docs/catalog.mjs` first, with a test
in `.github/scripts/catalog.test.mjs`. A Cask that needs a macOS release
missing from the `MACOS` table shows the release by name ("macOS Golden Gate
or later") until its number is added there.

A new product goes on the social preview by hand: `docs/scripts/og.html`
shows the products with a card each. Add or replace its card, render
`docs/public/og.png` again (see
[docs/README.md](docs/README.md#social-preview-image)) and look at the
result.

## Change or remove a package

- **A new description, a new site, a new theme:** the project changes its
  repository (description, topics, homepage, README) and publishes again: its
  next release, or its workflow `Hubs` (`cd.hub.yml`) run by hand, which
  publishes the latest release again without a new one. The tap does not
  follow the repositories by itself, and `describe` is not run again: a
  package whose project does not publish with brew-action keeps its derived
  record as the first filling wrote it. Nothing changes here.
- **A record looks wrong:** read the log of the project's last publication;
  fix the cause at its source and publish again. Never edit the record.
- **A renamed package:** the project's release writes the new file; record
  the old name in `cask_renames.json` or `formula_renames.json` for Homebrew,
  and delete the old file, its `catalog/<old name>/` and `history/<old name>/`
  in the same commit. The next publication writes the record of the new name.
- **A revoked package:** the owner asks an agent to run the `revoke` script
  of the brew-action skill. It takes the name out of `PUB_BREW`, deletes
  `catalog/<name>/` and `history/<name>/` and marks the package file with
  `deprecate!` or `disable!` `because: "revoked: <reason>"`, in one commit
  that names the reason. The site no longer shows the package; Homebrew tells
  those who installed it.
- **A removed package:** delete its file, its `catalog/<name>/` and
  `history/<name>/` in one commit; `catalog.mjs check` fails on a record
  without its package file.
  Homebrew users keep what they installed; `tap_migrations.json` can point
  them elsewhere.

## Check a change

From the repository root:

```sh
node <brew-action>/scripts/catalog-check.mjs .
node .github/scripts/catalog.mjs check
node --test --test-concurrency=1 'docs/hub/*.test.mjs' '.github/scripts/*.test.mjs'
node docs/hub/scenarios.mjs all
actionlint
```

`<brew-action>` is a checkout of octomation/brew-action at the commit that
`cd.docs.yml` pins in the `ref:` of its checkout (`ref: <sha> # vX.Y.Z`).
`catalog-check` needs `cue` v0.18.0 on `PATH` or the network.
Look at the result in light and dark, on a wide and a narrow screen:
`./Taskfile docs build && ./Taskfile docs serve`, or open
`docs/dist/index.html` from disk. Keep the ports 17840–17843 free.

## After a release of a project

Nothing to do by hand. The release pushes its Formula or Cask, `cd.docs`
rebuilds the site, and its smoke test fails while the card of the package
does not show the version of the tap. If no run follows the release, the
workflow is off: `gh workflow enable cd.docs.yml -R octolab/homebrew-tap`,
then `gh workflow run cd.docs.yml -f reason="catch up"`. To check:

```sh
gh run list -R octolab/homebrew-tap -w cd.docs.yml -L 1
node .github/scripts/site.mjs doctor
```

`doctor` also prints whether GitHub requires actions pinned by a commit SHA,
as `.github/settings.json` declares, and the command that turns it on.

## Pages and HTTPS

The site is served from the custom domain `brew.octolab.org` by GitHub Pages,
built by GitHub Actions, with Enforce HTTPS on. `.github/settings.json`
declares all three; `cd.docs` refuses to build for another domain, checks the
settings on GitHub before every deployment and, after it, checks that
`http://brew.octolab.org/` redirects to `https://` and that
`octolab.github.io/homebrew-tap/` redirects to the domain. `site.mjs doctor`
runs the same checks locally and lists the workflows that are off, with the
ones `.github/settings.json` keeps off on purpose. How to change the domain is
in [docs/README.md](docs/README.md#change-the-domain); the workflows are
described in [.github/workflows/README.md](.github/workflows/README.md).

## Ground rules

- The agent prepares a change in full and hands over its commit message; the
  maintainer reviews, commits and pushes.
- Facts on the page come from the records (with their neighbours), the files
  of history or the package files; a claim that none of them supports does
  not go on the page.
- No link of the page is asked whether it answers: not a site, a release, a
  repository or the card of a neighbour: the tap's CI never depends on the
  state of another hub or of a project's site.
- The site has no dependencies. Every `uses:` of the workflows is pinned by a
  commit SHA with its version in a comment (`@<sha> # vX.Y.Z`); Dependabot
  moves both. The `ref:` of the checkout of brew-action in cd.docs.yml moves
  by hand with each release of brew-action (see
  [.github/workflows/README.md](.github/workflows/README.md)).
