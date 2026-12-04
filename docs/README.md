# The site of the tap

[brew.octolab.org](https://brew.octolab.org/) is the catalog of `octolab/tap`:
one card per package, grouped by what it helps with, with the version the tap
installs, the ways to install it, a page per package with its versions, and
links to the project. It is one of the four OctoLab catalogs (hubs); the
others are [go.octolab.org](https://go.octolab.org/),
[skills.octolab.org](https://skills.octolab.org/) and
[install.octolab.org](https://install.octolab.org/). The tap links to them
only through what each record says about its neighbours: the project passes
those links when it publishes, and the tap reads no other hub.

The site is a static build without dependencies: Node 22 or later.

## Where each value comes from

| What | From | Written by |
| --- | --- | --- |
| Title, slogan, description, emoji, kind, theme, family, status, site, license, fork, archive, thumbnail, icon, release, what is new | the record `catalog/<name>/index.json` and its `thumb.png`, `icon.svg` | [brew-action](https://github.com/octomation/brew-action): `publish` with each release of a project that uses it; `describe` once, locally, when the tap is filled first |
| Install script, `go install` commands, skills of the same project, the release note and its slogan | the field `neighbors` of the record | `publish`, from the links the project's other hub actions gave in the same run; `describe`, from the links files of the other hubs, once |
| The versions of a package, the day each came to the tap | `history/<name>/<tag>.json`, one file per version | `publish` of that version; `describe` once, from the past of the tap |
| Version, platforms, binaries, app, service block, test command, revocation | `Formula/<name>.rb`, `Casks/<name>.rb` | the release of each project; `revoke` of brew-action |
| Texts of the page (themes, sections), its look, `public/icon.svg`, `public/og.png` | `hub/render.mjs`, `hub/style.css`, `public/`, `scripts/og.html` | by hand |

The site never derives a value of a record, never calls the GitHub API,
reads no other hub and no history of git. When a field is `null` it shows
what it already has instead (the name of the package file, its `desc`, the
first letter). A package without a record waits under "Just published" for
its project's next publication.

### The neighbours the tap shows

The tap declares the neighbours it shows and what it takes from each
([brew-action CONTRACT.md §12](https://github.com/octomation/brew-action)):

| Neighbour | Fields | On the page |
| --- | --- | --- |
| `install` | `url`, `install`, `since` | the install script: its `curl` command, "installs `since` and later", the card |
| `skills` | `url`, `skills` | the skills of the project and their card |
| `vanity` | `url`, `install` | the `go install` (or `go get`) commands and the card |
| `changelog` | `url`, `slogan` | the link "release notes"; its slogan is "what is new" when the record has none |

Any other neighbour, and any other field, is not shown. A link without an
https `url` is dropped with a warning, a bad fact alone. No link, no block:
that is never an error. A record whose tag is not the version of the package
file (the file moved first) shows neither its slogan, nor its release, nor
its neighbours next to the other version. A value of an axis outside the
reference lists (a new theme, kind, family or status) is shown as it is: a
new theme gets a section of its own named by its value.

### What the tap promises

- It does not follow the repositories of the projects: a new description,
  topics, site, archived flag, name or text of a release reaches the card
  only when the project publishes again. Publishing the same tag again by
  hand (the workflow `Hubs` of the project, `cd.hub.yml`) is the way to
  update a card without a release.
- What a card says about the neighbours is what the project passed when it
  published; it may differ from the neighbour's own catalog for a while (a
  publication failed in one hub, a neighbour revoked the project) and is
  set right by the next publication.
- A revoked package disappears from the catalog. Its package file stays with
  `disable!` or `deprecate!` `because: "revoked…"`, so Homebrew tells the
  users who installed it.

## What the tap does by itself

**Builds the site** ([cd.docs.yml](../.github/workflows/cd.docs.yml)) on a
push to `main` (a release, a published record, a change here) and by hand.
Every build:

1. checks the records with the command of the pinned brew-action,
   `node .brew-action/scripts/catalog-check.mjs .`;
2. runs the tests and checks the package files
   (`node .github/scripts/catalog.mjs check`);
3. builds the site from the records, their neighbours, the files of history
   and the package files, offline;
4. deploys it to GitHub Pages from `main` and smoke-tests it: every package
   file of the tap, but a revoked one, has its card at the version of the
   file.

There is no schedule and no event between the hubs: a card changes when its
project publishes.

## A project joins the tap

The Formula or the Cask arrives with the project's release. A project that
wants its card to say what it says, at its own release, connects brew-action
with its skill,
[`skills/brew-action`](https://github.com/octomation/brew-action/tree/v0.2.1/skills/brew-action):
the skill sets up `cd.hub.yml` of the project, its `AGENTS.md` block and the
`check` in its CI, and names the one step of the owner of the tap, the
project's name and `repository_id` in the organization variable `PUB_BREW`.
Until then the package shows by its file, under "Just published".

## Run locally

From the repository root:

```sh
./Taskfile docs build              # docs/dist, offline
./Taskfile docs serve              # docs/dist at http://localhost:3000/
./Taskfile docs scenarios          # every scenario on the stubs
./Taskfile docs test               # the tests of the site and its scripts (node --test 'docs/hub/*.test.mjs' '.github/scripts/*.test.mjs')
```

`serve` takes another port as its argument; the ports 17840–17843 belong to
local services of OctoLab, keep them free. The pages link relatively, so
`docs/dist/index.html` also opens from disk. The build itself is
`node docs/hub/build.mjs --out <dir>`; `--site <url>` sets the origin of
canonical and Open Graph (default `SITE_URL`, else
`https://brew.octolab.org/`), `--records <dir>` reads `catalog/` and
`history/` from another directory.

### Scenarios

`node docs/hub/scenarios.mjs <name>` builds into `docs/hub/out/<name>/` from
the stubs in `docs/hub/stubs/` (the states of the records during the move to
brew-action) and checks its outcome:

| Scenario | What it shows |
| --- | --- |
| `today` | the working tree: the records the first describe wrote |
| `states` | as-is, mixed and target; mixed and target with neighbours and history |
| `describe-failed` | a package describe could not read keeps its old record |
| `no-neighbours` | records without `neighbors`: no block of a neighbour, no warning, the page builds |
| `stale` | a release in the tap before its record: the record's slogan, release and neighbours wait |
| `revoked` | a revoked package: no card, no page |
| `empty` | a tap without packages |

The stubs are files of the repository; the build of the site never reads
them. The rules of display are checked against `docs/hub/fixtures/display.json`
by the tests.

## Social preview image

`public/og.png`, 1733×908 RGB, is the social preview of the page: the
`🍻 octolab/tap` wordmark, the slogan "Every OctoLab tool, one tap away." with
its second half in amber, the command `brew tap octolab/tap`, and a card for
each product. It names no versions, so a release does not change it; a
product that joins or leaves does. Edit the cards in `scripts/og.html`, then
render it with headless Chrome and a copy of `playwright-core` the script can
import:

```sh
PLAYWRIGHT_CORE=/path/to/playwright-core/index.js node scripts/og.mjs
```

`CHROME=/path/to/chrome` uses an installed browser instead of the one that
copy of playwright-core expects.

## Change the domain

The site is served from the custom domain `brew.octolab.org`;
`octolab.github.io/homebrew-tap/` redirects to it. The build bakes the origin
into the metadata, and changing it in Settings → Pages triggers no rebuild.
To change it:

1. Update `pages.cname` in [`.github/settings.json`](../.github/settings.json)
   (remove it for the default domain) and push.
2. Change Settings → Pages → Custom domain to match, and turn Enforce HTTPS on
   again once GitHub has issued the certificate.
3. Rebuild: `gh workflow run cd.docs.yml -f reason="domain change"`.

The build stops while the two disagree, the deployment is smoke-tested, and
`node .github/scripts/site.mjs doctor` reports a stale site. The address of a
card is a rule of brew-action (`https://brew.octolab.org/<name>/`, CONTRACT.md
§11) that the other hubs keep in their records: a new domain changes that
rule too, and the cards elsewhere follow with the next publication of each
project.

## Turning it on

The move from the hand-written catalog to the records, in this order:

1. **brew-action is pinned by its release**: the `ref:` of its checkout in
   `cd.docs.yml` is the commit of the tag, with the version in a comment
   (`ref: <sha> # v0.2.1`).
2. **The organization variable `PUB_BREW`** is created and shared with the
   tap: `{ "<name in the tap>": <repository_id> }` for each project that
   publishes with brew-action (its value for today is `gate.example.json` of
   brew-action). An organization variable only: one of the repository would
   shadow it.
3. **The first filling, once, locally** (done in this change; repeat it if
   the tap changes before the commit): `link --hub` of each of the four hub
   actions on the working copy of its hub writes the links files, then
   `describe` of brew-action on the working copy of the tap, with the links
   files of install, skills and vanity, rewrites the derived records with
   their `neighbors` and writes `history/` for the versions the tap already
   had:

   ```sh
   GITHUB_TOKEN=… node <brew-action>/bin/brew-action.mjs describe --hub . \
     --links install=<file> --links skills=<file> --links vanity=<file>
   ```

   Check with `node <brew-action>/scripts/catalog-check.mjs .` and
   `./Taskfile docs scenarios today`.
4. **This change is committed and pushed** in one commit: the records, the
   history, the workflow, the build. The push builds and deploys the site.
5. **SHA pinning is turned on** once the pinned workflows are on `main`:
   `gh api -X PUT repos/octolab/homebrew-tap/actions/permissions -F enabled=true -f allowed_actions=all -F sha_pinning_required=true`
   (`.github/settings.json` declares it).
6. **Check**: `node .github/scripts/site.mjs doctor`.

## What changed against the hand-written catalog

- `docs/catalog.json`, the icons in `docs/public/icons/`, the catalog block
  of `README.md` and `catalog.mjs readme` are gone: titles, slogans, sites,
  statuses and icons come from the records.
- The Nextra site (`app/`, `components/`, `content/`, `package.json` and its
  lockfile, the npm updates of Dependabot) is replaced by `docs/hub/`.
- `catalog.mjs check` checks the package files and that every record has one,
  and the files of `history/`: each must match `#Version` of brew-action,
  carry the `repository_id` of its record, and the file of the current
  version must agree with the record. The records themselves are checked by
  the command of brew-action.
- The tap publishes no `/index.json`, runs no daily describe and sends no
  event to the other hubs: the neighbours come with each record.
- Every `uses:` of the workflows is pinned by a commit SHA with its version
  in a comment, and Dependabot moves both.
- The record of generation 1 of harness (`og.png`, the hub-kit form) is
  replaced by the derived record brew-action writes for it.
