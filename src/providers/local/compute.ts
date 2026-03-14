/**
 * Local compute provider — wraps tmux and headless process management.
 *
 * Delegates to existing src/worktree/tmux.ts and src/worktree/process.ts
 * for agent process lifecycle on the local machine.
 */

import * as tmux from "../../worktree/tmux.ts";
import type { AgentHandle, AgentSpawnOpts, AgentStatus, ComputeProvider } from "../types.ts";

export function createLocalComputeProvider(): ComputeProvider {
	return {
		async spawnAgent(opts: AgentSpawnOpts): Promise<AgentHandle> {
			await tmux.ensureTmuxAvailable();
			const pid = await tmux.createSession(opts.name, opts.cwd, opts.command, opts.env);

			return {
				name: opts.name,
				pid,
				runtimeId: opts.name,
			};
		},

		async stopAgent(handle: AgentHandle): Promise<void> {
			await tmux.killSession(handle.runtimeId);
		},

		async getAgentStatus(handle: AgentHandle): Promise<AgentStatus> {
			const sessionState = await tmux.checkSessionState(handle.runtimeId);
			const alive = sessionState === "alive";
			let pidAlive = false;

			if (handle.pid !== null) {
				pidAlive = tmux.isProcessAlive(handle.pid);
			}

			return {
				alive: alive && (handle.pid === null || pidAlive),
				state: alive ? "working" : "completed",
				lastActivity: new Date().toISOString(),
			};
		},

		async *streamLogs(handle: AgentHandle): AsyncIterable<string> {
			const content = await tmux.capturePaneContent(handle.runtimeId, 100);
			if (content !== null) {
				yield content;
			}
		},
	};
}
