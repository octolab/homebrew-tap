# Self-control

Open checks that outlive a working session: things to look at later, decisions
that are waiting, and follow-ups that still need an issue. Each item says when
to look, what proves it and what to do if it fails. An item is removed once it
is proven or moved into an issue.

## Watch

### The first publication with brew-action

- [ ] **Before the first publication** (maintainer goes first): the owner
  creates the organization variable `PUB_BREW`, shared with the tap, with
  the name and `repository_id` of each project that publishes here (the
  value of brew-action's `gate.example.json`); without it `publish` is
  refused and prints the command.
- [ ] **After the first publication of a project with brew-action v0.2.x**:
  its commit changes `catalog/<name>/index.json` and adds
  `history/<name>/<tag>.json` at once, the record carries `neighbors` for
  the hubs the project publishes to, and its page on brew.octolab.org shows
  those blocks and the version at the top of "Versions in the tap".

### The links to the cards of install

- [ ] **After octolab/install deploys its new site**: the job "Checking
  links" of `cd.docs` is green, that is
  `https://install.octolab.org/catalog/{indexit,maintainer,pulse,reminders}/`
  answer 200 (they are 404 until then and keep the job red). If install
  moved its cards elsewhere, describe the packages again with its new links
  file (docs/README.md, "Describe packages again"). Then merge the waiting
  updates of Dependabot, red only because of this job.

## Checks by occasion

Not open work: what to check each time the occasion comes.

### A publication of a project failed in the tap

The record and its file of history stay as the last good publication wrote
them, and the site keeps showing them.

- [ ] **Read the log** of the job `brew` of the project's `cd.hub.yml` and
  fix the cause at its source: the repository, its release or `PUB_BREW`;
  then run `Hubs` of the project by hand with the same tag. Proven when its
  card shows the version.
