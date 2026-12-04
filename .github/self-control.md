# Self-control

Open checks that outlive a working session: things to look at later, decisions
that are waiting, and follow-ups that still need an issue. Each item says when
to look, what proves it and what to do if it fails. An item is removed once it
is proven or moved into an issue.

## Watch

### The first filling and the first publication

- [ ] **After the first filling is committed** (`describe` of brew-action,
  once, locally, with the links files of the other hubs): every package has
  a record and `history/<name>/<tag of the record>.json`;
  `node <brew-action>/scripts/catalog-check.mjs .` prints `OK`, and
  `node docs/hub/build.mjs --out /tmp/tap` prints no warning `no history/…`.
- [ ] **After the first publication of a project with brew-action v0.2.x**:
  its commit changes `catalog/<name>/index.json` and adds
  `history/<name>/<tag>.json` at once, the record carries `neighbors` for
  the hubs the project publishes to, and its page on brew.octolab.org shows
  those blocks and the version at the top of "Versions in the tap".

### SHA pinning on GitHub

- [ ] **After the pinned workflows are on main**: turn on
  `sha_pinning_required` (docs/README.md, "Turning it on") and run
  `node .github/scripts/site.mjs doctor`: it prints "SHA pinning of actions
  is required". Then the next build of docs is green: a `uses:` pinned by a
  tag would fail it.

## Checks by occasion

Not open work: what to check each time the occasion comes.

### A publication of a project failed in the tap

The record and its file of history stay as the last good publication wrote
them, and the site keeps showing them.

- [ ] **Read the log** of the job `brew` of the project's `cd.hub.yml` and
  fix the cause at its source: the repository, its release or `PUB_BREW`;
  then run `Hubs` of the project by hand with the same tag. Proven when its
  card shows the version.
