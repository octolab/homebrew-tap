# Agent guide

This repository is the Homebrew tap `octolab/tap` and a showcase of
[Hugs](https://github.com/octolab/hugs) of the type `brew`, published at
[brew.octolab.org](https://brew.octolab.org/): one card per package, with
what it does, the version the tap installs, the ways to install it and links
to the project. The tap keeps the package files and the records; Hugs checks
the records against its contract and builds the site. The workflows are
described in [.github/workflows/README.md](.github/workflows/README.md).

## Layout

| Path | Written by | Notes |
| --- | --- | --- |
| `hugs.json` | by hand | The configuration of the showcase, `#Showcase` of Hugs: `{"schema": 1, "type": "brew", "site": "https://brew.octolab.org"}`. The contract the tap accepts and the site every page and command is built for. Its repository is the one it lies in |
| `Formula/*.rb`, `Casks/*.rb` | the release workflow of each project | The inventory of the tap. GoReleaser or the project's own script, with a token of the GitHub App "OctoLab Releaser". Never edit them by hand: the next release overwrites them |
| `catalog/<name>/index.json`, `thumb.png`, `icon.svg` | [brew-action](https://github.com/octomation/brew-action) | The card, `#BrewRecord` of contract 1: the facts of the project and of its package file, `written_by`, and `neighbors`, a list of links to the showcases the project also publishes to. No address and no command: Hugs composes them. `publish` with each release of a project that uses it; `describe` once, locally, when the tap was filled first. Never edit them by hand: the next publication rewrites them |
| `history/<name>/<tag>.json` | brew-action | One file per version of a package, `#BrewVersion`: `publish` writes the file of its version in the same commit as the card; the first filling wrote the versions the tap already had. Never edit them by hand |
| `ownership.yml` | brew-action, and a maintainer by hand | The names the tap holds, one line per name: `<name>: {"<repository id>": "owner/repo"}`, sorted by name, nothing else in the file. The first publication of a name claims its line in the commit of its card; a maintainer reserves a name by adding a line, and frees one only by removing it. The id decides; `owner/repo` is for people, and the next publication rewrites a stale one |
| `cask_renames.json` | by hand | Homebrew's record of renamed Casks, such as `susi` → `sushi` |
| `.github/scripts/` | by hand | `catalog.mjs` checks the package files and lists the packages; `site.mjs` checks Pages, the build Hugs wrote against its manifest, the deployed site and the workflows |

The site is not built here. Hugs, taken by `uses: octolab/hugs@<sha>` in
[cd.docs](.github/workflows/cd.docs.yml), reads `hugs.json`, the cards and
the files of history, and writes the index, a page per card at
`catalog/<name>/` with its versions, the twins of each page (`index.md`,
`index.json`), the feed and its kit. Every command of a page is composed by
the rule of the type `brew` in Hugs from the checked facts of a card:
`brew install --formula|--cask octolab/tap/<name>`, `upgrade`, `uninstall`,
and `brew services start|stop` for a package with a service. The sites of
the neighbours come from the lock of the family that Hugs carries; a link to
a showcase that is not in the lock is not drawn. The tap reads no other
showcase and never calls the GitHub API to build.

A release that rewrites a Formula or a Cask, or publishes a record, pushes
to `main`, which runs cd.docs and rebuilds the site. Nothing here changes by
hand for a new version or a new package.

## What the tap checks and what Hugs checks

Every build runs, in this order, and stops at the first that fails:

1. **The package files**, the tap's own, after the tests of its scripts:
   `node .github/scripts/catalog.mjs check`. Every package file has a
   version and downloads from GitHub releases (brew-action finds the
   repository of a package by that URL); every card has its package file; a
   revoked package keeps neither its card nor its history.
2. **The records against the package files**, the command of brew-action:
   `node <brew-action>/scripts/catalog-check.mjs .`. Each card against
   `#BrewRecord`, exactly the files it names next to it, its facts against
   its package file; every package file with its card and no card behind its
   package file; the history against its card; `ownership.yml`: every name
   with records (a package file, revoked or not, a card, a history) has
   its line, and every card and file of a version carries the line's id.
   It also refuses a record of the contract before number 1.
3. **The showcase against the contract**, `check` of Hugs: `hugs.json`, no
   trace of the earlier layout, every card and version by the schema, the
   files a card names, a card at a tag with the file of that version.
4. **The build**, once the domain of Pages, `pages.cname` of
   `.github/settings.json` and the `site` of `hugs.json` agree (on `main`,
   with the settings of Pages on GitHub too): `build` of Hugs with a
   manifest, the SHA-256 of every file it wrote by its address; then `node .github/scripts/site.mjs built`
   holds the folder to the manifest, its origin to `.github/settings.json`
   and its index to the tap: every package file, but a revoked one, has its
   page at the version of its file.
5. **The guard of the deploy**, `guard` of Hugs, the last step of the deploy
   job before the deploy, so a re-run of an old run's deploy job runs it
   again: it refuses a commit other than the one of the event, one not on
   `main`, one behind the live site (the last successful `github-pages`
   deployment) or diverged from it unless it is the head of `main` (a
   rewound or rewritten `main` deploys with a warning), and any build once a
   successful deployment was created after its run started. It holds while
   the deploys take turns in one concurrency group that cancels nothing and
   keeps up to 100 runs waiting. The tap keeps no copy of it. It also holds
   the build to every newer deployment that may have gone live, and refuses
   an artifact of an earlier attempt (re-run all jobs); the full rules and
   the way out are in octolab/hugs, `hub/README.md`.
6. **After the deployment**, in a job of its own, `site.mjs smoke`: every
   file of the manifest is served as built, the index shows every package
   at its version, an unknown address answers with the `404.html` of the
   build, `http://` redirects to `https://` and the default domain to the
   custom one.

Who may publish is the organization variable `PUB_BREW`, the register of
publishers: `{"<repository id>": "owner/repo"}`, where being a key is the
admission and `owner/repo` is only for reading. `publish` of brew-action
reads it; no check here does. That a package name belongs to one repository
is a rule of the tap, written in `ownership.yml` and checked on its
records: a Formula and a Cask share one namespace, and the card, the
history and every later publication of a name keep the id of its line.
The gate never reads `ownership.yml`, and a line admits no one.

## Add a package

The Formula or the Cask arrives with the first stable release of the
project, and its card with it when the project publishes with brew-action;
that publication claims the name's line in `ownership.yml` in the same
commit. A name another repository's line holds is refused. To keep a name
for a project before it publishes, a maintainer adds its line by hand,
sorted, in a commit of its own.
A package file without a card stops the check of brew-action: the project
publishes its card, or an owner runs `describe` of brew-action, which writes
a derived one and the line of the name, and commits them. A package file
or a card whose name has no line in `ownership.yml` stops it too.

A project that wants its card to say what it says at its own release
connects brew-action with its skill,
[`skills/brew-action`](https://github.com/octomation/brew-action): the
skill sets up the project's `cd.hub.yml`, its `AGENTS.md` block and the
check in its CI, and names the one step of the owner of the organization,
the repository's id and `owner/repo` in the variable `PUB_BREW`, once per
repository whatever it packages. That is the project's work and the owner's,
not a change here.

A package file that does not download from GitHub releases stops
`catalog.mjs check`; extend `repository()` in `.github/scripts/catalog.mjs`
first, with a test in `.github/scripts/catalog.test.mjs`.

## Change or remove a package

- **A new description, a new site, a new theme:** the project changes its
  repository (description, topics, homepage, README) and publishes again: its
  next release, or its workflow `Hubs` (`cd.hub.yml`) run by hand, which
  publishes the latest release again without a new one. The tap does not
  follow the repositories by itself, and `describe` is not run again: a
  package whose project does not publish with brew-action keeps its derived
  card as the first filling wrote it. Nothing changes here.
- **A record looks wrong:** read the log of the project's last publication;
  fix the cause at its source and publish again. Never edit the record.
- **A renamed package:** the project's release writes the new file; record
  the old name in `cask_renames.json` or `formula_renames.json` for Homebrew,
  and delete the old file, its `catalog/<old name>/` and `history/<old name>/`
  in the same commit. The next publication writes the card of the new name
  and claims its line; the line of the old name stays until a maintainer
  removes it, which frees that name.
- **A renamed or moved repository:** nothing to do. Its id stays, and its
  next publication rewrites the `owner/repo` of its lines.
- **A revoked package:** the owner asks an agent to run the `revoke` script
  of the brew-action skill. It deletes `catalog/<name>/` and
  `history/<name>/` and marks the package file with
  `deprecate!` or `disable!` `because: "revoked: <reason>"`, in one commit
  that names the reason. The site no longer shows the package; Homebrew tells
  those who installed it.
  The repository stays admitted in `PUB_BREW`: removing its key is the
  owner's separate decision and stops every package of that repository.
  The revocation does not free the name either: its line of
  `ownership.yml` stays, and the check requires it while the revoked
  package file is in the tap. Removing the line, a maintainer's commit,
  frees the name.
- **A removed package:** delete its file, its `catalog/<name>/` and
  `history/<name>/` in one commit; `catalog.mjs check` fails on a card
  without its package file. Its line of `ownership.yml` stays as a
  reservation, unless the same commit removes it to free the name.
  Homebrew users keep what they installed; `tap_migrations.json` can point
  them elsewhere.

## Check a change

From the repository root, with `HUGS` a checkout of octolab/hugs and
`<brew-action>` a checkout of octomation/brew-action, each at the commit
that `cd.docs.yml` pins (`uses: octolab/hugs@<sha>`, and the `ref:` of the
checkout of brew-action):

```sh
node .github/scripts/catalog.mjs check
node <brew-action>/scripts/catalog-check.mjs .
node "$HUGS/hub/hugs.mjs" check --root . --repository octolab/homebrew-tap
node --test --test-concurrency=1 '.github/scripts/*.test.mjs'
actionlint
```

`catalog-check` and `check` need `cue` v0.18.0 on `PATH` (or in `CUE_BIN`
for Hugs) or the network. To build the site and look at it:

```sh
HUGS=<path to octolab/hugs> ./Taskfile docs build   # _site, with _site.manifest.json, then site.mjs built
HUGS=<path to octolab/hugs> ./Taskfile docs serve   # _site on a free loopback port, as Pages serves it
```

The pages and their look, icons included, are Hugs's: the tap keeps no
picture or stylesheet of its own for the site. The build is
`node "$HUGS/hub/hugs.mjs" build --root . --repository
octolab/homebrew-tap --out _site --manifest _site.manifest.json`; both are
ignored by git. Look at the result in light and dark, on a wide and a
narrow screen. Keep the ports 17840–17843 free.

## After a release of a project

Nothing to do by hand. The release pushes its Formula or Cask, `cd.docs`
rebuilds the site, and its smoke test fails while the site does not show
the version of the tap. If no run follows the release, the workflow is off:
`gh workflow enable cd.docs.yml -R octolab/homebrew-tap`, then
`gh workflow run cd.docs.yml -f reason="catch up"`. To check:

```sh
gh run list -R octolab/homebrew-tap -w cd.docs.yml -L 1
node .github/scripts/site.mjs doctor
```

`doctor` also prints whether GitHub requires actions pinned by a commit SHA,
as `.github/settings.json` declares, and the command that turns it on.

## Pages and HTTPS

The site is served from the custom domain `brew.octolab.org` by GitHub Pages,
built by GitHub Actions, with Enforce HTTPS on. `.github/settings.json`
declares all three; `cd.docs` refuses to build when the domain of Pages,
`pages.cname` there and the `site` of `hugs.json` disagree, checks the
settings on GitHub before every deployment and, after it, checks that
`http://brew.octolab.org/` redirects to `https://` and that
`octolab.github.io/homebrew-tap/` redirects to the domain. `site.mjs doctor`
runs the same checks locally and lists the workflows that are off, with the
command that enables each.

To change the domain: change `site` in `hugs.json` and `pages.cname` in
`.github/settings.json` in one commit, change Settings → Pages → Custom
domain to match, turn Enforce HTTPS on again once GitHub has issued the
certificate, and rebuild (`gh workflow run cd.docs.yml -f reason="domain
change"`). The neighbours learn the new address from the next lock of the
family in Hugs; no record is rewritten.

## Ground rules

- The agent prepares a change in full and hands over its commit message; the
  maintainer reviews, commits and pushes.
- The tap has no build of its site and no copy of the contract: pages are
  Hugs's, records are brew-action's.
- No link of the page is asked whether it answers: not a site, a release, a
  repository or the card of a neighbour: the tap's CI never depends on the
  state of another showcase or of a project's site.
- The scripts have no dependencies. Every `uses:` of the workflows is pinned
  by a commit SHA with its version in a comment (`@<sha> # vX.Y.Z`);
  Dependabot moves both, Hugs included. The `ref:` of the checkout of
  brew-action in cd.docs.yml moves by hand with each release of brew-action
  (see [.github/workflows/README.md](.github/workflows/README.md)).
