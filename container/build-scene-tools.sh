#!/bin/sh
# SPDX-License-Identifier: AGPL-3.0-only
set -eu

mkdir -p /out/bin /out/licenses
for tool in sculta jolteon; do
  mkdir "$tool"
  tar -xzf "$tool.tar.gz" -C "$tool" --strip-components=1
  cargo build --manifest-path "$tool/Cargo.toml" --locked --release -p "$tool-cli" --bin "$tool"
  cp "$tool/target/release/$tool" /out/bin/
  cp "$tool/LICENSE" "/out/licenses/$tool.txt"
done

# Preserve the notices of the crates actually pulled into the CPU build.
for crate in "$CARGO_HOME"/registry/src/*/*; do
  mkdir -p "/out/licenses/${crate##*/}"
  cp "$crate"/LICENSE* "/out/licenses/${crate##*/}/"
done
