#!/usr/bin/env bash
# Confirm a tag created during this successful publish against its immutable
# npm publication. An older tag cannot override an intentional npm rollback.
set -euo pipefail

package=$1
version=$2
initial_tags=$3
receipt=${4:-}
tag="refs/tags/${package}_v${version}"

[[ -r "$initial_tags" ]]
if grep -Fxq "$tag" "$initial_tags"; then exit 1; fi
git merge-base --is-ancestor "$tag^{commit}" origin/main
manifest_matches() {
  jq -e --arg name "$package" --arg version "$version" '.name == $name and .version == $version' >/dev/null
}
git show "$tag:package.json" | manifest_matches
# Beachball invokes postpublish only after npm publish succeeds. A cold CDN
# can return 404 for the new tarball even after npm acknowledged the upload.
if [[ -f "$receipt" ]] && manifest_matches < "$receipt"; then exit 0; fi
tarball=$(mktemp)
trap 'rm -f "$tarball"' EXIT
curl -fsSL --retry 3 --max-time 60 "https://registry.npmjs.org/$package/-/${package##*/}-$version.tgz" -o "$tarball"
tar -xzOf "$tarball" package/package.json | manifest_matches
