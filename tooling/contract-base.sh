#!/usr/bin/env bash
set -euo pipefail

lock=contracts/core/lock.json
commit() {
  [[ $1 =~ ^[0-9a-f]{40}$ && $1 != 0000000000000000000000000000000000000000 ]] &&
    git cat-file -e "$1^{commit}" || { echo "CONTRACT-BASE $2" >&2; exit 1; }
}
commit "$GITHUB_SHA" target
[[ $(git rev-parse --is-shallow-repository) == false ]] || { echo 'CONTRACT-BASE history' >&2; exit 1; }
case "$GITHUB_EVENT_NAME:$GITHUB_REF_TYPE" in
  pull_request:branch) base=$PR_BASE ;;
  push:branch) base=$BEFORE ;;
  push:tag|schedule:branch|workflow_dispatch:*)
    # Recheck the pin transition on the protected first-parent history.
    git rev-list --first-parent refs/remotes/origin/master | grep -Fx "$GITHUB_SHA" >/dev/null ||
      { echo 'CONTRACT-BASE protected' >&2; exit 1; }
    change=$(git log --first-parent -1 --format=%H "$GITHUB_SHA" -- "$lock")
    commit "$change" transition
    base=$(git rev-parse "$change^1") || { echo 'CONTRACT-BASE parent' >&2; exit 1; } ;;
  *) echo 'CONTRACT-BASE event' >&2; exit 1 ;;
esac
commit "$base" baseline
[[ $base != "$GITHUB_SHA" ]] && git merge-base --is-ancestor "$base" "$GITHUB_SHA" ||
  { echo 'CONTRACT-BASE ancestry' >&2; exit 1; }

old=$(git ls-tree "$base" -- "$lock")
if [[ -n $old ]]; then
  mode=compare
else
  history=$(git log --full-history -1 --format=%H "$base" -- "$lock")
  [[ -z $history ]] || { echo 'CONTRACT-BASE deleted' >&2; exit 1; }
  mode=initial
fi
printf 'CONTRACT_BASE_SHA=%s\nCONTRACT_BASE_MODE=%s\n' "$base" "$mode" >> "$GITHUB_ENV"
