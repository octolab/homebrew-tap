---
code: TAP-8
id: I_kwDOEBQ2ns8AAAABj3SaPA
databaseId: 6701750844
number: 12
url: https://github.com/octolab/homebrew-tap/issues/12
title: "catalog: split the gate of new packages from their descriptions"
issueType: Feature
labels:
  - "scope: code"
  - "scope: docs"
  - "type: improvement"
assignees:
  - kamilsk
milestone: null
parent: null
issueFields: {}
state: OPEN
stateReason: null
duplicateOf: null
createdAt: 2026-11-30T17:03:52Z
updatedAt: 2026-11-30T17:03:52Z
lastEditedAt: null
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

octolab/skills is splitting the same two roles (octolab/skills#6,
octomation/skills-action#5): the gate becomes a property of the catalog
repository that the owner edits in the GitHub interface, with no push or
deploy, and the description arrives with each publication from the project.
The tap should follow the same scheme.

## PoC

```bash
# the description comes with the release, from the project's own repository
# or the inputs of its release workflow, next to the Formula it already pushes
$ gh api repos/octolab/homebrew-tap/contents/Formula/reminders.rb -q .name
reminders.rb
$ jq '.items[] | select(.name=="reminders") | .tagline' docs/catalog.json
"See every deadline coming."

# a package nobody described yet is shown, not a failure
$ node .github/scripts/catalog.mjs check
catalog: Formula/harness.rb: not described yet; shown under "Not described yet"
```

## Acceptance criteria

- [ ] A new Formula or Cask never fails `cd.docs`: the site deploys and shows
      it, described or not.
- [ ] The description of a package (title, tagline, summary, icon, site,
      changelog pattern, local address) reaches the catalog with the project's
      release, from the project's repository on GitHub or the inputs of its
      release workflow, and a later release updates it.
- [ ] What may publish here is decided by a gate the owner changes in the
      GitHub interface, at run time, as in octolab/skills#6, if the tap needs a
      gate beyond the App's installation at all.
- [ ] Hand-written data that remains, such as the order of products, is the
      only thing `docs/catalog.json` keeps, or the file is gone.
- [ ] AGENTS.md describes how a package joins the catalog after the change.

## Out of scope

- How GoReleaser writes the Formula or the Cask.
- The social preview: its layout is chosen by hand.
