#!/usr/bin/env bun
/**
 * Download the Caddy binary into ./resources (dev and CI convenience).
 * The packaged app ships this binary; end users never run this.
 *
 * Pin a release for reproducible builds:
 *   CADDY_VERSION=2.11.9 bun scripts/fetch-caddy.mjs
 */
import { chmod, mkdir, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";

const appRoot = resolve(import.meta.dir, "..");
const resources = join(appRoot, "resources");
const target = join(resources, "caddy");
const version = process.env.CADDY_VERSION ?? "2.11.9";
const arch = process.arch === "arm64" ? "arm64" : "amd64";
const archive = join(resources, `.caddy-${version}.tar.gz`);
const url = `https://github.com/caddyserver/caddy/releases/download/v${version}/caddy_${version}_linux_${arch}.tar.gz`;

if (existsSync(target) && !process.env.FORCE) {
	console.log(`caddy already present: ${target}`);
	process.exit(0);
}

await mkdir(resources, { recursive: true });
console.log(`downloading ${url}`);
const response = await fetch(url, { redirect: "follow" });
if (!response.ok) {
	console.error(`download failed: HTTP ${response.status}`);
	process.exit(1);
}
await writeFile(archive, new Uint8Array(await response.arrayBuffer()));
execFileSync("tar", ["xzf", archive, "-C", resources, "caddy"], { stdio: "inherit" });
await rm(archive, { force: true });
await chmod(target, 0o755);
console.log(`caddy ready: ${target}`);
