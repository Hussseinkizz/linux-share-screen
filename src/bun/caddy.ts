import { randomInt } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { caddyBinary, stateDir } from "./paths";
import { log } from "./log";
import { killProcess } from "./process";

export interface CaddyOptions {
	host: string;
	port: number;
	upstreamPort: number;
	cert: string;
	key: string;
	code: string;
	tokenLink: string;
}

export function generateShortCode(): string {
	return String(randomInt(100000, 1000000));
}

function quote(value: string): string {
	return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function caddyfile({ host, port, upstreamPort, cert, key, code, tokenLink }: CaddyOptions): string {
	return [
		"{",
		"\tadmin off",
		"\tauto_https off",
		"\tpersist_config off",
		"}",
		"",
		`https://${host}:${port} {`,
		`\ttls ${quote(cert)} ${quote(key)}`,
		`\tredir /${code} ${quote(tokenLink)} 302`,
		`\treverse_proxy 127.0.0.1:${upstreamPort}`,
		"}",
		"",
	].join("\n");
}

/**
 * Local sharing front end. Caddy terminates TLS on the LAN port, maps a short
 * numeric path to the token link, and proxies everything else to the engine on
 * loopback. This mirrors the cloudflared role in internet mode.
 */
export class CaddyManager {
	private proc: Bun.Subprocess<"ignore", "ignore", "pipe"> | null = null;

	async start(options: CaddyOptions, timeoutMs = 15000): Promise<void> {
		await this.stop();
		const dir = join(stateDir(), "caddy");
		mkdirSync(dir, { recursive: true, mode: 0o700 });
		const config = join(dir, "Caddyfile");
		writeFileSync(config, caddyfile(options), { mode: 0o600 });

		const proc = Bun.spawn({
			cmd: [caddyBinary(), "run", "--config", config, "--adapter", "caddyfile"],
			stdout: "ignore",
			stderr: "pipe",
			env: {
				...process.env,
				XDG_CONFIG_HOME: join(dir, "config"),
				XDG_DATA_HOME: join(dir, "data"),
			},
		});
		this.proc = proc;
		log.add(`local proxy starting on ${options.host}:${options.port}`);
		this.pumpStderr(proc);
		await this.waitForListen(proc, options.port, timeoutMs);
	}

	private pumpStderr(proc: Bun.Subprocess<"ignore", "ignore", "pipe">): void {
		const pump = async () => {
			const reader = proc.stderr.getReader();
			const decoder = new TextDecoder();
			let buffer = "";
			for (;;) {
				const { done, value } = await reader.read();
				if (done) return;
				buffer += decoder.decode(value, { stream: true });
				const lines = buffer.split("\n");
				buffer = lines.pop() ?? "";
				for (const line of lines) if (line.trim()) log.add(`caddy: ${line.trim()}`);
			}
		};
		pump().catch(() => undefined);
	}

	private async waitForListen(
		proc: Bun.Subprocess<"ignore", "ignore", "pipe">,
		port: number,
		timeoutMs: number,
	): Promise<void> {
		const deadline = Date.now() + timeoutMs;
		let exited: number | null = null;
		proc.exited.then((code) => {
			exited = code;
		});
		while (Date.now() < deadline) {
			if (exited !== null) throw new Error(`The local sharing proxy exited (code ${exited})`);
			try {
				await fetch(`https://127.0.0.1:${port}/`, {
					tls: { rejectUnauthorized: false },
					signal: AbortSignal.timeout(1000),
				});
				return;
			} catch {
				// Not listening yet.
			}
			await Bun.sleep(150);
		}
		throw new Error("The local sharing proxy did not start in time");
	}

	async stop(): Promise<void> {
		const proc = this.proc;
		this.proc = null;
		if (proc) await killProcess(proc);
	}

	forceKill(): void {
		try {
			this.proc?.kill();
		} catch {
			// Already gone.
		}
		this.proc = null;
	}
}
