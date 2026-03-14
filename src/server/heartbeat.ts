/**
 * Agent heartbeat for Kubernetes deployments.
 *
 * When agents run in K8s pods, a background heartbeat loop sends periodic
 * liveness signals to the API server. The watchdog controller uses these
 * to detect stale/dead agents and trigger escalation.
 *
 * Start this at agent boot time via the overlay startup script.
 * Stops automatically when the agent process exits.
 */

import type { ApiClient } from "./client.ts";

export interface HeartbeatOptions {
	client: ApiClient;
	intervalMs?: number;
}

export interface HeartbeatHandle {
	stop(): void;
}

/**
 * Start a background heartbeat loop.
 *
 * Sends a heartbeat to the API server every `intervalMs` milliseconds.
 * Returns a handle to stop the heartbeat when the agent completes.
 */
export function startHeartbeat(options: HeartbeatOptions): HeartbeatHandle {
	const { client, intervalMs = 30_000 } = options;
	let running = true;

	const timer = setInterval(async () => {
		if (!running) return;
		try {
			await client.heartbeat();
		} catch {
			// Non-fatal: heartbeat failure should not crash the agent.
			// The watchdog will detect staleness from missing heartbeats.
		}
	}, intervalMs);

	// Send initial heartbeat immediately
	client.heartbeat().catch(() => {});

	return {
		stop() {
			running = false;
			clearInterval(timer);
		},
	};
}
