# Self-control

Open checks that outlive a working session: things to look at later, decisions
that are waiting, and follow-ups that still need an issue. Each item says when
to look, what proves it and what to do if it fails. An item is removed once it
is proven or moved into an issue.

## Checks by occasion

Not open work: what to check each time the occasion comes.

### A publication of a project failed in the tap

The record and its file of history stay as the last good publication wrote
them, and the site keeps showing them.

- [ ] **Read the log** of the job `brew` of the project's `cd.hub.yml` and
  fix the cause at its source: the repository, its release or `PUB_BREW`;
  then run `Hubs` of the project by hand with the same tag. Proven when its
  card shows the version.
