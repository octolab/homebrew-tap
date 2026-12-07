# shellcheck source=../git/core.bash  # @root

# The site of the tap, built by Hugs from a checkout of octolab/hugs named by
# HUGS (README.md, AGENTS.md). Zero dependencies: Node 22 or later.
#
# Example: HUGS=../hugs run docs check   hugs.json, the layout and every record against the contract
# Example: HUGS=../hugs run docs build   the site into _site, offline, with its manifest
# Example: HUGS=../hugs run docs serve   _site on a free loopback port, as GitHub Pages serves it
# Example: run docs test                 the tests of the tap's scripts
docs() {
  local root
  root="$(@root)"
  local cmd="${1:-build}"
  shift || true

  local repository="${HUGS_REPOSITORY:-octolab/homebrew-tap}"
  case "${cmd}" in
  check | build | serve)
    [ -n "${HUGS:-}" ] || {
      echo "set HUGS to a checkout of octolab/hugs, at the commit cd.docs.yml pins" >&2
      return 1
    }
    ;;
  esac

  case "${cmd}" in
  check) node "${HUGS}/hub/hugs.mjs" check --root "${root}" --repository "${repository}" "${@}" ;;
  build)
    node "${HUGS}/hub/hugs.mjs" build --root "${root}" --repository "${repository}" \
      --out "${root}/_site" --manifest "${root}/_site.manifest.json" "${@}" &&
      node "${root}/.github/scripts/site.mjs" built "${root}/_site" "${root}/_site.manifest.json"
    ;;
  serve)
    [ -d "${root}/_site" ] || {
      echo "no _site: run docs build first" >&2
      return 1
    }
    node "${HUGS}/hub/serve.mjs" --dir "${root}/_site" "${@}"
    ;;
  test) node --test --test-concurrency=1 "${root}/.github/scripts/*.test.mjs" ;;
  *)
    echo "usage: docs check | build | serve | test" >&2
    return 1
    ;;
  esac
}
