/**
 * Docker Compose compute provider — manages agent containers via docker run.
 *
 * Spawns agent containers using the same per-runtime images as K8s,
 * but manages them via the Docker CLI instead of the K8s Jobs API.
 * Suitable for local dev/testing of the distributed architecture.
 */

import type { AgentHandle, AgentSpawnOpts, AgentStatus, ComputeProvider } from "../types.ts";

export function createDockerComputeProvider(): ComputeProvider {
	return {
		async spawnAgent(opts: AgentSpawnOpts): Promise<AgentHandle> {
			const envArgs = Object.entries(opts.env).flatMap(([k, v]) => ["-e", `${k}=${v}`]);

			const containerName = `mycelium-${opts.name}`;
			const image = `ghcr.io/mycelium-empire/agent-${opts.runtime}:latest`;

			const proc = Bun.spawn(
				[
					"docker",
					"run",
					"-d",
					"--name",
					containerName,
					"--network",
					"mycelium_default",
					"-w",
					"/workspace",
					...envArgs,
					image,
					"sh",
					"-c",
					opts.command,
				],
				{ stdout: "pipe", stderr: "pipe" },
			);

			const [stdout, stderr, exitCode] = await Promise.all([
				new Response(proc.stdout).text(),
				new Response(proc.stderr).text(),
				proc.exited,
			]);

			if (exitCode !== 0) {
				throw new Error(`Failed to start Docker container ${containerName}: ${stderr.trim()}`);
			}

			const containerId = stdout.trim().slice(0, 12);

			return {
				name: opts.name,
				pid: null,
				runtimeId: containerId,
			};
		},

		async stopAgent(handle: AgentHandle): Promise<void> {
			const proc = Bun.spawn(["docker", "rm", "-f", `mycelium-${handle.name}`], {
				stdout: "pipe",
				stderr: "pipe",
			});
			await proc.exited;
		},

		async getAgentStatus(handle: AgentHandle): Promise<AgentStatus> {
			const proc = Bun.spawn(
				["docker", "inspect", "--format", "{{.State.Status}}", `mycelium-${handle.name}`],
				{ stdout: "pipe", stderr: "pipe" },
			);

			const [stdout, , exitCode] = await Promise.all([
				new Response(proc.stdout).text(),
				new Response(proc.stderr).text(),
				proc.exited,
			]);

			if (exitCode !== 0) {
				return {
					alive: false,
					state: "completed",
					lastActivity: new Date().toISOString(),
				};
			}

			const status = stdout.trim();
			return {
				alive: status === "running",
				state: status === "running" ? "working" : "completed",
				lastActivity: new Date().toISOString(),
			};
		},

		async *streamLogs(handle: AgentHandle): AsyncIterable<string> {
			const proc = Bun.spawn(["docker", "logs", "--tail", "100", `mycelium-${handle.name}`], {
				stdout: "pipe",
				stderr: "pipe",
			});

			const [stdout, , exitCode] = await Promise.all([
				new Response(proc.stdout).text(),
				new Response(proc.stderr).text(),
				proc.exited,
			]);

			if (exitCode === 0) {
				yield stdout;
			}
		},
	};
}
