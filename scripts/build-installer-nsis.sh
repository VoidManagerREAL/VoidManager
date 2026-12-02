#!/usr/bin/env bash
# Builds the Windows installer on Linux: dist-installer/VoidManager-Setup-<version>.exe.
#
# The release workflow builds with MSVC and Inno Setup on Windows (scripts\build-installer.ps1);
# this is the other way, for when no Windows machine is at hand. The app is cross-compiled for
# x86_64-pc-windows-gnu with MinGW, and installer/VoidManager.nsi (same install as VoidManager.iss) is
# compiled with makensis. Ubuntu 24.04, as root:
#
#   apt-get install -y mingw-w64 nsis rustc-1.97 cargo-1.97 rust-1.97-src perl make
#
# Ubuntu's Rust has no Windows standard library, so std is built from rust-1.97-src
# (-Z build-std, RUSTC_BOOTSTRAP). Ubuntu's copy of std/Cargo.toml lacks std's windows-link
# dependency: a patched copy of the library is used ($STD_SRC).
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
rust=/usr/lib/rust-1.97
src=/usr/src/rustc-1.97.1/library
STD_SRC="${STD_SRC:-$HOME/.cache/voidmanager-std/library}"
target=x86_64-pc-windows-gnu

version="$(node -p "require('$root/src-tauri/tauri.conf.json').version")"
[ "$(node -p "require('$root/package.json').version")" = "$version" ] || { echo "package.json and tauri.conf.json versions differ"; exit 1; }

if [ ! -f "$STD_SRC/std/Cargo.toml" ] || ! grep -q 'windows-link' "$STD_SRC/std/Cargo.toml"; then
  rm -rf "$STD_SRC" && mkdir -p "$(dirname "$STD_SRC")" && cp -r "$src" "$STD_SRC"
  python3 - "$STD_SRC/std/Cargo.toml" <<'PY'
import sys
p = sys.argv[1]; s = open(p).read()
anchor = "[target.'cfg(not(all(windows, target_env = \"msvc\")))'.dependencies]"
s = s.replace(anchor, "[target.'cfg(windows)'.dependencies.windows-link]\npath = \"../windows_link\"\n\n" + anchor, 1)
open(p, "w").write(s)
PY
fi

cd "$root"
npm run build
cd src-tauri
PATH="$rust/bin:$PATH" RUSTC="$rust/bin/rustc" RUSTC_BOOTSTRAP=1 __CARGO_TESTS_ONLY_SRC_ROOT="$STD_SRC" \
CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER=x86_64-w64-mingw32-gcc \
  cargo build --release --target "$target" -Z build-std=std,panic_unwind --features tauri/custom-protocol

exe="${CARGO_TARGET_DIR:-$root/src-tauri/target}/$target/release/voidmanager.exe"
mkdir -p "$root/dist-installer"
cd "$root/installer"
# The MinGW build loads WebView2Loader.dll from beside it; cargo put the x64 one next to the exe.
makensis -V2 -DVERSION="$version" -DAPPEXE="$exe" -DLOADER="$(dirname "$exe")/WebView2Loader.dll" -DOUTDIR="$root/dist-installer" VoidManager.nsi
out="$root/dist-installer/VoidManager-Setup-$version.exe"
echo "$out"
sha256sum "$out"
