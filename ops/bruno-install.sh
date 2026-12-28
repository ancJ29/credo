#!/usr/bin/env bash
# The Bruno CLI of a GitHub job (ci.yml's e2e, deploy.yml's deploy): the tree ops/bruno/package-lock.json pins, each
# package checked against its integrity sum, no install script run, and `bru` on the PATH of the job's later steps.
# A new version moves WANT_BRUNO (ops/lib.sh), ops/bruno/package.json and the lock together:
#   cd ops/bruno && npm install --package-lock-only --ignore-scripts --before=<a date a week ago>
# A person's own machine installs it globally instead (ops/README.md).
set -euo pipefail

cd "$(dirname "$0")/bruno"
npm ci --ignore-scripts --no-audit --no-fund
echo "$PWD/node_modules/.bin" >>"$GITHUB_PATH"
