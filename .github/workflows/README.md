# GitHub Actions

| Workflow | Name | Runs on | Does |
| --- | --- | --- | --- |
| [docs](#docs) | Documentation delivery | any PR, push to main (`catalog/`, `history/`, `Formula/`, `Casks/`, `docs/`, scripts, settings), manual | Check the records and the package files, build the site, deploy it to Pages from main, smoke-test it, check the links |
| ci.\<formula\> | Continuous integration (\<formula\>) | push to main (the Formula), weekly, manual | Install the Formula on macOS and compare its version with the latest release |
| [runs](#runs) | Workflow runs cleanup | monthly, manual | Delete completed runs, with a dry run |

Schedules are in UTC. The site has no schedule: a release or a publication
pushes to `main`, and the push builds it. Every workflow ends with a `notify`
job that posts to Slack; `SLACK_WEBHOOK` is optional, and an empty value
skips the notification.

Every `uses:` is pinned by the commit SHA of its release with the version in
a comment, `@<sha> # vX.Y.Z`, and `.github/settings.json` declares
`actions.sha_pinning_required: true`; a test of `.github/scripts/site.test.mjs`
fails on a `uses:` pinned otherwise. Dependabot checks the `github-actions`
ecosystem weekly and moves the SHA with its comment. brew-action is not run
with `uses:` here: the build checks out its scripts at a `ref:` pinned the
same way (`ref: <sha> # vX.Y.Z`), which moves by hand with
each release of brew-action. Every workflow declares its permissions, and the
repository's default token is read-only.

The checks of godownloader, goimports, golangci-lint and sparkle are off:
those Formulae stay at their last release. `.github/settings.json` records
that, so `node .github/scripts/site.mjs doctor` does not report them.

```mermaid
flowchart LR
  release([a project's release]) -- Formula or Cask, record, history --> main[(main)]
  dev([maintainer]) -- PR / push --> main
  main --> docs
  cron([schedule]) --> runs & ci.maintainer
  docs --> pages[(GitHub Pages: brew.octolab.org)]
```

## docs

[cd.docs.yml](cd.docs.yml) builds the site from `catalog/`, `history/` and
the package files, offline, and deploys it to GitHub Pages.

```mermaid
flowchart LR
  records[catalog-check of brew-action] --> tests[tests, package files] --> pages[Pages URL and settings]
  pages --> build[build: records with their neighbours, history, package files] --> deploy{main, not a PR?}
  deploy -- yes --> site[(GitHub Pages)] --> smoke[smoke test: page, stylesheet, og:image, 404, each card at the tap's version, http→https, default domain redirect]
  deploy -- no --> skip([artifact only])
  links[links: sites, releases, notes, neighbours, repositories of the records] --> notify[notify]
  smoke --> notify
```

- A record that the command of brew-action rejects stops the build: the
  previous deployment stays online. A package without a record does not: it
  shows by its package file until its project publishes.
- The neighbours of a package come from the field `neighbors` of its record
  only; no other hub is asked. A revoked package (`disable!` or `deprecate!`
  `because: "revoked…"`) is not shown and the smoke test does not look for it.
- `Check the Pages settings` reads the Pages configuration with the workflow
  token (`pages: read`) and fails when the source, the domain or Enforce HTTPS
  differ from `.github/settings.json`. After the deployment, the smoke test
  checks the same from outside.
- Builds of main never cancel each other; of the builds waiting, GitHub keeps
  the newest. A pull request waits in a group of its own, `pages-<ref>`, and
  is cancelled by its next push, so it never takes the place of a waiting
  build of main.
- The links job fails on a site, release, note, card of a neighbour or
  repository that does not answer twice, 5 seconds apart; it asks four at a
  time. It never blocks the deployment; its failure reaches the notification.
- PRs build a preview artifact and get no notification.

### Set up GitHub

Nothing here is stored in the repository, so a fresh repository or a fork
needs it once:

1. Settings → Pages → Source: **GitHub Actions**; the `github-pages`
   environment must allow deployments from main. Custom domain:
   `brew.octolab.org`, declared as `pages.cname` in `.github/settings.json`,
   with Enforce HTTPS on once the certificate is issued.
2. The organization variable `PUB_BREW`, shared with the tap; never a variable
   of the repository or of an environment with that name, which would shadow
   it.
3. Settings → Actions → General: require actions to be pinned to a full
   commit SHA, once the pinned workflows are on main
   (`gh api -X PUT repos/octolab/homebrew-tap/actions/permissions -F enabled=true -f allowed_actions=all -F sha_pinning_required=true`).
   Workflow permissions: read repository contents only.
4. Enable the workflows that GitHub disabled for inactivity, after pushing
   the YAML that should run: `ci.maintainer.yml` and `cleanup.runs.yml`, with
   `gh workflow enable <file> -R octolab/homebrew-tap`. Both have a schedule,
   so a quiet tap disables them again after 60 days; the doctor reports it.
5. Dispatch docs (`gh workflow run cd.docs.yml -f reason="first deployment"`),
   then run `node .github/scripts/site.mjs doctor`.

## runs

[cleanup.runs.yml](cleanup.runs.yml) deletes completed workflow runs, without
age or count retention. Scheduled runs target all workflows; a manual run
targets the one selected, `Workflow runs cleanup` by default. Try `dry_run`
first: it deletes nothing.

## Local checks

```sh
node <brew-action>/scripts/catalog-check.mjs .
node --test --test-concurrency=1 'docs/hub/*.test.mjs' '.github/scripts/*.test.mjs'
node .github/scripts/catalog.mjs check
node .github/scripts/catalog.mjs links
actionlint
```
