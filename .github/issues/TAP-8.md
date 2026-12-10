---
code: TAP-8
id: I_kwDOEBQ2ns8AAAABj3SaPA
databaseId: 6701750844
number: 12
url: https://github.com/octolab/homebrew-tap/issues/12
title: "catalog: split the gate of new packages from their descriptions"
issueType: Feature
labels:
  - "type: improvement"
  - "scope: code"
  - "scope: docs"
assignees:
  - kamilsk
milestone: null
parent: null
issueFields: {}
state: OPEN
stateReason: null
duplicateOf: null
createdAt: 2026-11-30T17:03:52Z
updatedAt: 2026-12-01T12:46:56Z
lastEditedAt: 2026-12-01T12:46:56Z
closedAt: null
---

# catalog: split the gate of new packages from their descriptions

## Motivation

`docs/catalog.json` plays two roles at once. It is the gate: `catalog.mjs
check` fails `cd.docs` for every Formula or Cask it does not list, so a
project's first release turns the site red until someone writes an entry by
hand. And it holds what a person reads about each package: title, tagline,
summary, icon, site, changelog pattern, the local address of a service.

The gate fires after the fact, on a publication nobody here started, and it
blocks everything else: from the first release of harness, v0.1.0 on
2026-11-28, to the entry added after Tact Reminders v0.1.0 on 2026-11-30,
`cd.docs` failed on every push and brew.octolab.org served the site of
2026-11-28, without harness, its four later releases or reminders. Every new
description, tagline or site of a project has to be written twice, in the
project and here.

The four hubs of OctoLab (octolab/skills, this tap, octolab/install,
octolab/vanity) now follow one contract, hub contract v1, with its module
`hub-kit.mjs` copied byte for byte into each hub and each publishing action.

## Design

- **The gate lives in GitHub, not here.** One Actions variable of the
  organization per publisher, `PUB_<NAME>` = `<name>=<owner>/<repo>`, with
  visibility `selected`; the repositories it is shared with are the hubs
  that admit it. octomation/brew-action reads it before it writes anything
  and fails in the project, with the commands that admit it. The owner
  admits a publisher with one call, no commit or deploy here.
- **The description arrives with the publication.** brew-action writes
  `Formula/<name>.rb` and `catalog/<name>/` (`index.json`, `icon.svg`,
  `og.png`, from the project's `.github/card.json`) in one commit with the
  trailers `Source:` and `Publisher:`, and tags it `<name>--vX.Y.Z` (as [[TAP-7]]
  asks). A package that never publishes (a fork, a template, an earlier
  project) keeps a record written by hand with the publisher `maintainer`.
  `docs/catalog.json` is gone: its entries became maintainer records, its
  group texts the tier copy of `docs/tiers.mjs`.
- **A publisher never fails the build.** No record, a broken record, a
  refused icon, a Formula without a version or with downloads off GitHub
  releases, a service without its address: each is a warning, and the
  package shows from what is valid, under "Just published" when nothing
  describes it. A mistake in the maintainer's own files (maintainer records,
  `docs/tiers.mjs`) stays an error.
- **The site shows only what it verified.** A job "Checking provenance"
  judges the last commit of every Formula, Cask and file of `catalog/` with
  the `vars` context: a bot commit without an octomation `Publisher:` trailer
  is a bypass, a publication from a repository no `PUB_<NAME>` admits is
  refused, and `HUB_MAINTAINERS`, when set, names the authors of the
  maintainer's commits. Either way the job fails and notifies, and the site
  deploys without that package, or shows it without that record as just
  published. It runs only with the repository variable
  `HUB_PROVENANCE=on`, set with the baseline `HUB_PROVENANCE_SINCE` (the sha
  of `main` at that moment): what that commit and its ancestors wrote is
  accepted history, so the Formulae GoReleaser wrote before, without a
  trailer, do not stay a bypass forever. The availability of the sites the catalog links to is a weekly
  doctor's business, never the delivery's.
- **Tiers replace groups**, from the record: the hero (at most three names
  in `docs/tiers.mjs`, the terminal of the first screen, no longer a tab per
  product), products (`active` with a site), tools and templates, just
  published, forks and earlier projects (folded). Inside a tier, the latest
  release first. The social preview names no package.

## PoC

```bash
# the description comes with the release, next to the Formula
$ git show --stat <publication> | grep -E 'Formula/reminders.rb|catalog/reminders/'
 Formula/reminders.rb           | …
 catalog/reminders/index.json   | …
$ git show -s --format=%B <publication> | tail -2
Source: tact-app/reminders@abcdef1
Publisher: octomation/brew-action@v0.1.0

# a package nobody described yet is shown, not a failure
$ node .github/scripts/catalog.mjs check
catalog: warning: Formula/harness.rb: no record in catalog/harness/; shown under "Just published" from its own file
catalog: 11 packages, 10 described, 1 just published
```

## Acceptance criteria

- [ ] A new Formula or Cask never fails `cd.docs`: the site deploys and shows
      it, described or not; what a publisher causes is a warning of the run.
- [ ] The description of a package (title, tagline, summary, icon, site,
      changelog pattern, local address) reaches `catalog/<name>/` with the
      project's release, written by octomation/brew-action from the
      project's `.github/card.json`, and a later release updates it.
- [ ] What may publish here is decided by the organization variables
      `PUB_<NAME>` shared with the tap, which the owner changes in GitHub at
      run time; nothing in this repository lists the publishers.
- [ ] `docs/catalog.json` is gone: its entries are maintainer records in
      `catalog/`, its group texts are the tier copy in `docs/`, and the site
      built before and after shows the same packages with the same facts.
- [ ] With `HUB_PROVENANCE=on`, a Formula or a record pushed around
      brew-action or from a repository the tap does not admit fails
      "Checking provenance" and its notification, and the deployed site
      leaves that package out, or shows it without that record.
- [ ] The README block is generated from the records; the release tags
      `<name>--vX.Y.Z`, when present, date the versions on the site.
- [ ] AGENTS.md describes how a package joins the catalog with
      brew-action, maintainer records for packages that never publish, and
      what to do when the provenance check is red.

## Out of scope

- How GoReleaser renders the Formula or the Cask; octomation/brew-action
  itself and the move of each project to it.
- Tagging the past formula updates ([[TAP-7]]).
- Turning `HUB_PROVENANCE` on with its baseline: the owner does it once the
  publishers of the tap write through brew-action.
