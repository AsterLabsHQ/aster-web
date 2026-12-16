#!/usr/bin/env bash
set -euo pipefail

version=1.4.0
checksum=d8e1dce2fd8ce996f1d901845b688eb0cf505a6082897606f053825bb47935d1
archive="oras_${version}_linux_amd64.tar.gz"
release="https://github.com/oras-project/oras/releases/download/v$version"
logged_in=false
cleanup() {
  local status=$?
  trap '' INT TERM HUP
  trap - EXIT
  unset GITHUB_TOKEN
  if [[ $logged_in == true ]] && ! "$tools/oras" logout ghcr.io; then
    echo 'CONTRACT-CLEANUP logout' >&2
    if ((status == 0)); then status=1; fi
  fi
  if ! rm -rf -- "$tools"; then
    echo 'CONTRACT-CLEANUP directory' >&2
    if ((status == 0)); then status=1; fi
  fi
  exit "$status"
}
tools=$(mktemp -d "$RUNNER_TEMP/oras.XXXXXXXX")
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP
(
  cd "$tools"
  curl -fsSLO "$release/$archive"
  printf '%s  %s\n' "$checksum" "$archive" | sha256sum --check --strict -
  tar -xzf "$archive" oras
)
export DOCKER_CONFIG="$tools"
printf '%s' "$GITHUB_TOKEN" | "$tools/oras" login ghcr.io --username "$GITHUB_ACTOR" --password-stdin
logged_in=true
unset GITHUB_TOKEN

pull() {
  local lock=$1 directory=$2 digest ref
  ref=$(jq -er '.ref' "$lock")
  digest=$(jq -er '.digest' "$lock")
  [[ $ref == ghcr.io/asterlabshq/aster-server-contract && $digest =~ ^sha256:[0-9a-f]{64}$ ]]
  mkdir "$directory"
  "$tools/oras" manifest fetch "$ref@$digest" --output "$directory/oci-manifest.json"
  printf '%s  %s\n' "${digest#sha256:}" "$directory/oci-manifest.json" | sha256sum --check -
  "$tools/oras" pull "$ref@$digest" --output "$directory"
}

lock=contracts/core/lock.json
pull "$lock" "$RUNNER_TEMP/target"
[[ $CONTRACT_BASE_SHA =~ ^[0-9a-f]{40}$ ]]
previous=$(git ls-tree "$CONTRACT_BASE_SHA" -- "$lock")
if [[ $CONTRACT_BASE_MODE == compare && -n $previous ]]; then
  git show "$CONTRACT_BASE_SHA:$lock" > "$tools/base.json"
  pull "$tools/base.json" "$RUNNER_TEMP/base"
elif [[ $CONTRACT_BASE_MODE != initial || -n $previous ]]; then
  echo "CONTRACT-BASE mode" >&2
  exit 1
fi
