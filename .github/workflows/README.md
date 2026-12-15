# GitHub Actions

| Workflow | Name | Runs on | Does |
| --- | --- | --- | --- |
| [docs](#docs) | Documentation delivery | any PR, push to main (`catalog/`, `history/`, `hugs.json`, `Formula/`, `Casks/`, scripts, settings), manual | Check the package files, the records and the showcase, build the site with Hugs, deploy it to Pages from main, smoke-test it |
| [runs](#runs) | Workflow runs cleanup | monthly, manual | Delete completed runs, with a dry run |

Schedules are in UTC. The site has no schedule: a release or a publication
pushes to `main`, and the push builds it. Every workflow ends with a `notify`
job that posts to Slack; `SLACK_WEBHOOK` is optional, and an empty value
skips the notification.

Every `uses:` is pinned by the commit SHA of its release with the version in
a comment, `@<sha> # vX.Y.Z`, and `.github/settings.json` declares
`actions.sha_pinning_required: true`; a test of `.github/scripts/site.test.mjs`
fails on a `uses:` pinned otherwise. Dependabot checks the `github-actions`
ecosystem weekly and moves the SHA with its comment, `octolab/hugs`
included. brew-action is not run with `uses:` here: the build checks out its
scripts at a `ref:` pinned the same way (`ref: <sha> # vX.Y.Z`), which moves
by hand with each release of brew-action. Every workflow declares its permissions, and the
repository's default token is read-only.

The tap does not install its packages: the publishing action proves the
installation in its own CI, and this repository checks its records and the
deployed site.

```mermaid
flowchart LR
  release([a project's release]) -- Formula or Cask, record, history --> main[(main)]
  dev([maintainer]) -- PR / push --> main
  main --> docs
  cron([schedule]) --> runs
  docs --> pages[(GitHub Pages: brew.octolab.org)]
```

## docs

[cd.docs.yml](cd.docs.yml) checks the tap and builds its site with Hugs
(`uses: octolab/hugs@<sha>`) from `hugs.json`, `catalog/` and `history/`,
offline, and deploys it to GitHub Pages.

```mermaid
flowchart LR
  tests[tests, package files] --> records[catalog-check of brew-action] --> check[check of Hugs] --> pages[Pages URL, settings and hugs.json]
  pages --> build[build of Hugs, with its manifest] --> built[the folder against the manifest and the tap] --> deploy{main, not a PR?}
  deploy -- yes --> guard[guard of Hugs: never an older site over the live one] --> site[(GitHub Pages)] --> smoke[smoke test: every file of the manifest, each package at the tap's version, 404, http→https, default domain redirect]
  deploy -- no --> skip([artifact only])
  smoke --> notify[notify]
```

- A package file that the tap's check rejects, a record that the command of
  brew-action rejects, or a showcase that the check of Hugs rejects stops the
  build: the previous deployment stays online. So does a package file
  without a card, and a card behind its package file.
- The commands of a card and the addresses of its neighbours are Hugs's: the
  rule of the type `brew`, `hugs.json` and the lock of the family it
  carries; no other showcase is asked. A revoked package (`disable!` or
  `deprecate!` `because: "revoked…"`) is not shown and neither check looks
  for it.
- The build writes a manifest, the SHA-256 of every file by its address.
  The build job holds the folder to it before the upload and passes it to
  the smoke job as an output; the smoke test fetches every file of it
  (but `CNAME` and dotfiles) until the deployment serves that build, and
  holds an unknown address to the `404.html` of the build.
- The deploy job runs the guard of Hugs (`command: guard`) as its last step
  before the deploy, where a re-run of an old run's deploy job runs it
  again: it refuses a commit other than the one of the event (the one
  deploy-pages records), one not on main, one behind the live site or
  diverged from it unless it is the head of main (a rewound or rewritten
  main deploys with a warning), and any build once a successful deployment
  was created after the run started. The job reads the deployments
  (`deployments: read`); the build notes the start of the run before it
  checks out the commit. The smoke test runs in a job of its own: the
  deployment takes the result of the deploy job, and a failed smoke test
  there would hide a served site from the guard. A run made before the guard
  can still be re-run with its own workflow file for 30 days. The guard also
  holds the build to every newer deployment that may have gone live, and
  refuses an artifact of an earlier attempt (re-run all jobs); the full
  rules and the way out are in octolab/hugs, `hub/README.md`.
- `Check the Pages settings` reads the Pages configuration with the workflow
  token (`pages: read`) and fails when the source, the domain or Enforce HTTPS
  differ from `.github/settings.json`. After the deployment, the smoke test
  checks the same from outside.
- Waiting runs do not replace one another (`queue: max`): the
  deploys of main take turns, which the guard needs, and a re-run of an old
  run does not cancel the newest run waiting. A pull
  request waits in a group of its own, `pages-<ref>`; `queue: max` cannot
  go with `cancel-in-progress`, so its pushes queue too. It keeps at most
  100 pending runs and orders them by when they began waiting, which GitHub
  does not guarantee: when a newer run overtakes an older one, the older
  one is refused as behind, red, and the site stays right.
  `.github/actionlint.yaml` lets actionlint 1.7.12, which does not know
  `queue`, pass it.
- No link of the page is asked whether it answers: not a site, a release, a
  release note, a repository or the card of a neighbour. Hugs composes the
  address of a neighbour's card from the lock of the family; the tap does
  not depend on the state of another showcase.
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
   Workflow permissions: read repository contents only, and do not let
   workflows approve pull requests.
4. Enable the workflows that GitHub disabled for inactivity, after pushing
   the YAML that should run: `cleanup.runs.yml`, with
   `gh workflow enable <file> -R octolab/homebrew-tap`. It has a schedule,
   so a quiet tap disables it again after 60 days; the doctor reports it.
5. Settings → Rules → Rulesets, all active:
   `main` for branch main, rules restrict deletions, require linear history
   and require signed commits, no bypass (a publication commits through its
   app, and GitHub signs those commits); `main rewrites` for branch main,
   rule block force pushes, bypass the repository admin role, always, so the
   maintainer can reword a pushed commit and nothing else rewrites main (a
   bypass covers every rule of its ruleset, hence a ruleset of its own);
   `release tags` for tags `refs/tags/*--v*`, rules restrict updates and
   restrict deletions, no bypass, so creation stays open to the publications.
6. Dispatch docs (`gh workflow run cd.docs.yml -f reason="first deployment"`),
   then run `node .github/scripts/site.mjs doctor`.

## runs

[cleanup.runs.yml](cleanup.runs.yml) deletes completed workflow runs, without
age or count retention. Scheduled runs target all workflows; a manual run
targets the one selected, `Workflow runs cleanup` by default. Try `dry_run`
first: it deletes nothing.

## Local checks

```sh
node .github/scripts/catalog.mjs check
node <brew-action>/scripts/catalog-check.mjs .
node <hugs>/hub/hugs.mjs check --root . --repository octolab/homebrew-tap
node --test --test-concurrency=1 '.github/scripts/*.test.mjs'
actionlint
```
