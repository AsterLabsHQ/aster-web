#!/usr/bin/env bash
set -euo pipefail
gh --version
verify() {
  gh attestation verify "$1/oci-manifest.json" --repo AsterLabsHQ/aster-server \
    --signer-workflow AsterLabsHQ/aster-server/.github/workflows/contract.yml \
    --source-ref refs/heads/master
}
verify "$RUNNER_TEMP/target"
if [[ -d "$RUNNER_TEMP/base" ]]; then
  verify "$RUNNER_TEMP/base"
fi
