#!/usr/bin/env bun
/**
 * Sync runtime resources into ./resources:
 *  - build the viewer from the patched screen-relay checkout (../screen-relay)
 *  - copy the patched relay-engine binary
 *
 * Set LSS_SCREEN_RELAY to point at a different screen-relay checkout.
 */
import { execFileSync } from "node:child_process";
import { chmod, copyFile, mkdir, rm, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { build } from "esbuild";

const appRoot = resolve(import.meta.dir, "..");
const bootstrapped = join(appRoot, ".engine", "screen-relay");
const relayRoot = resolve(
	process.env.LSS_SCREEN_RELAY ??
		(existsSync(join(bootstrapped, "viewer", "main.ts")) ? bootstrapped : join(appRoot, "..", "screen-relay")),
);
const resources = join(appRoot, "resources");
const viewerOut = join(resources, "viewer");
const engineSource = join(relayRoot, "relay-engine");

// Sonames that exist on every desktop distro (glibc core and the X11/Wayland
// client stack) resolve from the host; everything else the engine needs is
// bundled so it also runs where the host ships different sonames.
const HOST_LIBS = /^(ld-linux|linux-vdso|libc\.|libm\.|libz\.|libwayland-|libX|libxcb|libxkbcommon|libbsd|libmd|libffi)/;

async function bundleEngineLibs(enginePath) {
	const libsDir = join(resources, "lib");
	await rm(libsDir, { recursive: true, force: true });
	let ldd;
	try {
		ldd = execFileSync("ldd", [enginePath], { encoding: "utf8" });
	} catch {
		console.warn("warning: could not run ldd; no engine libraries were bundled");
		return;
	}
	const bundled = [];
	await mkdir(libsDir, { recursive: true });
	for (const line of ldd.split("\n")) {
		const found = line.match(/^\s*(\S+) => (\/\S+) \(/);
		if (!found || HOST_LIBS.test(found[1])) continue;
		await copyFile(found[2], join(libsDir, found[1]));
		bundled.push(found[1]);
	}
	if (bundled.length === 0) console.warn("warning: no engine libraries were bundled");
	else console.log(`bundled engine libraries: ${bundled.join(", ")}`);
}

if (!existsSync(engineSource)) {
	console.error(`relay-engine not found at ${engineSource}`);
	console.error("Build it first: make -C ../screen-relay BACKENDS='x11 wayland' relay-engine");
	process.exit(1);
}

await mkdir(viewerOut, { recursive: true });
await rm(join(viewerOut, "viewer.js"), { force: true });

await build({
	entryPoints: [join(relayRoot, "viewer", "main.ts")],
	outfile: join(viewerOut, "viewer.js"),
	bundle: true,
	platform: "browser",
	format: "iife",
	target: "es2020",
});
await copyFile(join(relayRoot, "viewer", "index.html"), join(viewerOut, "index.html"));

await copyFile(engineSource, join(resources, "relay-engine"));
await chmod(join(resources, "relay-engine"), 0o755);
await bundleEngineLibs(join(resources, "relay-engine"));
await copyFile(join(appRoot, "src", "share", "share.html"), join(viewerOut, "share.html"));

const { size } = await stat(join(resources, "relay-engine"));
for (const name of ["parec", "pactl"]) {
	const found = Bun.which(name);
	if (!found) {
		console.warn(`warning: ${name} not found; audio capture will be disabled`);
		continue;
	}
	await copyFile(found, join(resources, name));
	await chmod(join(resources, name), 0o755);
}

console.log(`resources ready: relay-engine ${(size / 1024).toFixed(0)} KiB, viewer built from ${relayRoot}`);
