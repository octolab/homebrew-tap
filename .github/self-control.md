# Self-control

Open checks that outlive a working session: things to look at later, decisions
that are waiting, and follow-ups that still need an issue. Each item says when
to look, what proves it and what to do if it fails. An item is removed once it
is proven or moved into an issue.

## Watch

### The first publication with brew-action

- [ ] **After the first publication of a project with brew-action v0.2.x**:
  its commit changes `catalog/<name>/index.json` and adds
  `history/<name>/<tag>.json` at once, the record carries `neighbors` for
  the hubs the project publishes to, and its page on brew.octolab.org shows
  those blocks and the version at the top of "Versions in the tap".

### The cards of install

- [ ] **After octolab/install deploys its new site**:
  `https://install.octolab.org/catalog/{indexit,maintainer,pulse,reminders}/`
  answer 200 (they are 404 until then). The tap does not check them: the
  records name those addresses, and a card that moved elsewhere reaches the
  tap with the next publication of its project. If one still answers 404
  after its project published to install, say so to the owner of install.

### The waiting updates of Dependabot

- [ ] **Once `cd.docs.yml` on `main` has no job "Checking links"**: the
  pull requests #13 (`rtCamp/action-slack-notify`) and #18
  (`actions/setup-node`) were red only because of that job. Let Dependabot
  rebase them (a comment `@dependabot rebase` where it does not by itself),
  then review and merge them. Proven when both are merged and the build of
  `main` after them is green.

## Checks by occasion

Not open work: what to check each time the occasion comes.

### A publication of a project failed in the tap

The record and its file of history stay as the last good publication wrote
them, and the site keeps showing them.

- [ ] **Read the log** of the job `brew` of the project's `cd.hub.yml` and
  fix the cause at its source: the repository, its release or `PUB_BREW`;
  then run `Hubs` of the project by hand with the same tag. Proven when its
  card shows the version.
