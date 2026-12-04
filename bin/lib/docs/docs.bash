# shellcheck source=../git/core.bash  # @root

# The site of the tap: docs/hub/build.mjs, zero dependencies (docs/README.md).
#
# Example: run docs build            the site into docs/dist, offline: records, their neighbours, history
# Example: run docs serve [port]     docs/dist at http://localhost:<port>/ (3000 by default)
# Example: run docs scenarios [name] the build scenarios on the stubs
# Example: run docs test             the tests of the site and its scripts
docs() {
  local root
  root="$(@root)"
  local cmd="${1:-build}"
  shift || true

  case "${cmd}" in
  build) node "${root}/docs/hub/build.mjs" --out "${root}/docs/dist" "${@}" ;;
  serve) python3 -m http.server --bind 127.0.0.1 --directory "${root}/docs/dist" "${1:-3000}" ;;
  scenarios) node "${root}/docs/hub/scenarios.mjs" "${1:-all}" ;;
  test) node --test --test-concurrency=1 "${root}/docs/hub/*.test.mjs" "${root}/.github/scripts/*.test.mjs" ;;
  *)
    echo "usage: docs build | serve [port] | scenarios [name] | test" >&2
    return 1
    ;;
  esac
}
