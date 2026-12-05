#!/usr/bin/env bun
/**
 * Patch the electrobun setup installer so apps installed with it report the
 * right window class.
 *
 * The installer is a self-extractor: [bootloader][JSON metadata]
 * ["ELECTROBUN_ARCHIVE_V1"][zstd frame containing the app bundle tar]. The
 * bundled GTK wrapper hardcodes its X11 window class and Wayland app_id to
 * the demo default "ElectrobunKitchenSink-dev", which no desktop file can
 * match. We decompress the payload, rewrite that string in
 * libNativeWrapper.so in place (same length, NUL-padded), and splice the
 * recompressed frame back into the installer.
 *
 * The bootloader reads the payload to end of file and zstd frames are
 * self-terminating, so a recompressed frame of a different size is fine. The
 * metadata hash is only used as a filename for the updater tar, not an
 * integrity check. The whole step is idempotent.
 *
 * Run after `electrobun build`, before the AppImage/deb packagers:
 *   bun scripts/patch-setup.mjs
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const artifacts = join(root, "artifacts");
const work = join(root, ".package-tmp", "setup-patch");
const NEEDLE = Buffer.from("ElectrobunKitchenSink-dev\0");
const PATCHED_CLASS = Buffer.from("screen-share\0");
const ZSTD_MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);

function patchWindowClass(tar) {
	const first = tar.indexOf(NEEDLE);
	if (first < 0) {
		if (tar.includes(PATCHED_CLASS)) return false;
		throw new Error("libNativeWrapper.so not found in the installer payload");
	}
	if (tar.lastIndexOf(NEEDLE) !== first) throw new Error("window class occurs more than once in the payload");
	const replacement = Buffer.from(PATCHED_CLASS);
	replacement.copy(tar, first);
	tar.fill(0, first + replacement.length, first + NEEDLE.length);
	return true;
}

const setup = readdirSync(artifacts).find((name) => name.endsWith("-Setup.tar.gz"));
if (!setup) {
	console.error("No *-Setup.tar.gz in artifacts/. Run `electrobun build --env=stable` first.");
	process.exit(1);
}
const setupPath = join(artifacts, setup);

rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
execFileSync("tar", ["xzf", setupPath], { cwd: work });

const installerPath = join(work, "installer");
const installer = readFileSync(installerPath);
const metadataStart = installer.indexOf('{"identifier"');
if (metadataStart < 0) throw new Error("installer metadata blob not found");
const metadataEnd = installer.indexOf("}", metadataStart) + 1;
const zstdStart = installer.indexOf(ZSTD_MAGIC, metadataEnd);
if (zstdStart < 0 || zstdStart - metadataEnd > 64) {
	throw new Error("installer payload (zstd frame) not found after the metadata blob");
}

const tar = Bun.zstdDecompressSync(installer.subarray(zstdStart));
if (!patchWindowClass(tar)) {
	console.log("setup installer is already patched");
	process.exit(0);
}
const patchedPayload = Bun.zstdCompressSync(tar);
writeFileSync(installerPath, Buffer.concat([installer.subarray(0, zstdStart), patchedPayload]));

// Verify the patched installer end to end before shipping it.
const home = join(work, "home");
mkdirSync(home, { recursive: true });
execFileSync(installerPath, [], { cwd: work, env: { ...process.env, HOME: home }, stdio: "ignore" });
const installed = readFileSync(
	join(home, ".local", "share", "dev.linuxscreenshare.app", "stable", "app", "bin", "libNativeWrapper.so"),
);
if (installed.includes(NEEDLE) || !installed.includes(PATCHED_CLASS)) {
	throw new Error("patched installer still extracted the default window class");
}

const members = readdirSync(work).filter((name) => name !== "home");
execFileSync("tar", ["czf", setupPath, ...members], { cwd: work });
rmSync(work, { recursive: true, force: true });
console.log(`setup installer patched: ${setupPath}`);
