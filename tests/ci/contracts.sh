#!/usr/bin/env bash
set -euo pipefail
mkdir -p .work
sandbox=$(mktemp -d "$PWD/.work/contract-test.XXXXXXXX")
trap 'rm -rf -- "$sandbox"' EXIT
printf -v zero '%040d' 0
printf -v prior '%040d' 1
printf -v parent '%040d' 2
printf -v target '%040d' 3
GITHUB_SHA=$target GITHUB_ENV=$sandbox/env
PR_BASE=$prior BEFORE=$prior
git() {
  case $1 in
    rev-parse)
      case $2 in
        --is-shallow-repository) echo false ;;
        "$parent^1") echo "$prior" ;;
        *) return 9 ;;
      esac ;;
    cat-file) return 0 ;;
    merge-base)
      case "$*" in
        "merge-base --is-ancestor $prior $target") return 0 ;;
        *) return 9 ;;
      esac ;;
    rev-list) [[ $* == "rev-list --first-parent refs/remotes/origin/master" ]] && echo "$protected" ;;
    log)
      case "$*" in
        "log --first-parent -1 --format=%H $target -- contracts/core/lock.json") echo "$parent" ;;
        "log --full-history -1 --format=%H $prior -- contracts/core/lock.json") echo "$history" ;;
        *) return 9 ;;
      esac ;;
    ls-tree) [[ $2 == "$prior" ]] && echo "$old" ;;
    *) return 9 ;;
  esac
}
protected=$target old=lock history=''
baseline() {
  GITHUB_EVENT_NAME=$1 GITHUB_REF_TYPE=$2
  : > "$GITHUB_ENV"
  local result=0
  set +e
  (source tooling/contract-base.sh) 2>"$sandbox/stderr"
  result=$?
  set -e
  if [[ $3 == initial || $3 == compare ]]; then
    [[ $result == 0 && $(cat "$GITHUB_ENV") == "CONTRACT_BASE_SHA=$prior
CONTRACT_BASE_MODE=$3" ]]
  else
    [[ $result == 1 && $(cat "$sandbox/stderr") == "CONTRACT-BASE $3" && ! -s $GITHUB_ENV ]]
  fi
}
BEFORE=$parent baseline pull_request branch compare
PR_BASE=$parent baseline push branch compare
BEFORE=$zero baseline push branch baseline
BEFORE=$zero old='' baseline push branch baseline
BEFORE=$zero history=$prior baseline push branch baseline
PR_BASE=$zero baseline pull_request branch baseline
old='' baseline pull_request branch initial
old='' history=$prior baseline push branch deleted
BEFORE=$target baseline push branch ancestry
baseline push tag compare
protected=$parent baseline push tag protected
baseline schedule branch compare
baseline workflow_dispatch branch compare

# Substitute local executables for the entire fetch, including partial login.
GITHUB_ACTOR=fixture CONTRACT_BASE_MODE=initial CONTRACT_BASE_SHA=$prior old=''
curl() { [[ $failure != download ]]; }
sha256sum() { cat >/dev/null; [[ $failure != checksum ]]; }
jq() {
  if [[ $2 == .ref ]]; then echo ghcr.io/asterlabshq/aster-server-contract
  else printf 'sha256:%064d\n' 1; fi
}
tar() {
  [[ $failure != extract ]] || return 1
  cat >oras <<'END'
#!/usr/bin/env bash
echo "$1" >>"$RUNNER_TEMP/calls"
if [[ $1 == login ]]; then cat > "$DOCKER_CONFIG/config.json"; fi
if [[ $1 == logout && $failure == signal ]]; then kill -TERM "$PPID"; fi
if [[ $1 == pull && $failure == combined ]]; then exit 7; fi
if [[ $1 == logout && $failure == combined ]]; then exit 8; fi
[[ $1 != "$failure" ]]
END
  chmod +x oras
}
export RUNNER_TEMP failure
for failure in success signal download checksum extract login manifest pull logout combined; do
  RUNNER_TEMP=$sandbox/$failure
  mkdir "$RUNNER_TEMP"
  set +e
  (GITHUB_TOKEN=fixture; source tooling/pull-contract.sh) 2>"$sandbox/stderr"
  result=$?
  set -e
  if compgen -G "$RUNNER_TEMP/oras.*" >/dev/null; then echo "CLEANUP directory $failure"; exit 1; fi
  case $failure in
    success|signal) [[ $result == 0 ]] ;;
    combined) [[ $result == 7 ]] ;;
    *) [[ $result == 1 ]] ;;
  esac
  case $failure in
    download|checksum|extract) [[ ! -e $RUNNER_TEMP/calls ]] ;;
    login) [[ $(cat "$RUNNER_TEMP/calls") == login ]] ;;
    *) [[ $(tail -1 "$RUNNER_TEMP/calls") == logout ]] ;;
  esac
  if [[ $failure == logout || $failure == combined ]]; then
    grep -Fx 'CONTRACT-CLEANUP logout' "$sandbox/stderr"
  fi
done
echo 'Contract baseline and temporary directory scenarios passed'
