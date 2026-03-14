/**
 * Postgres-backed state provider for Kubernetes deployment.
 *
 * Wraps all state stores (sessions, runs, mail, events, metrics, merge queue)
 * using HTTP calls to the Mycelium Empire API server, which manages the Postgres
 * database. This is the agent-side implementation; agents in K8s pods use
 * this provider to communicate state through the API server rather than
 * direct database access.
 */

import type { MailClient } from "../../mail/client.ts";
import type { MailStore } from "../../mail/store.ts";
import type { MergeQueue } from "../../merge/queue.ts";
import type { MetricsStore } from "../../metrics/store.ts";
import type { SessionStore } from "../../sessions/store.ts";
import type { AgentSession, AgentState } from "../../types.ts";
import type { EventStore, RunStore, StateProvider } from "../types.ts";

interface ApiClientConfig {
	baseUrl: string;
	apiKey?: string;
}

function getApiConfig(): ApiClientConfig {
	return {
		baseUrl: process.env.MYCELIUM_API_URL ?? "http://localhost:8080",
		apiKey: process.env.MYCELIUM_API_KEY,
	};
}

async function _apiRequest<T>(
	config: ApiClientConfig,
	method: string,
	path: string,
	body?: unknown,
): Promise<T> {
	const headers: Record<string, string> = {
		"Content-Type": "application/json",
	};
	if (config.apiKey) {
		headers.Authorization = `Bearer ${config.apiKey}`;
	}

	const response = await fetch(`${config.baseUrl}${path}`, {
		method,
		headers,
		body: body ? JSON.stringify(body) : undefined,
	});

	if (!response.ok) {
		const text = await response.text();
		throw new Error(`API request failed: ${method} ${path} → ${response.status}: ${text}`);
	}

	return response.json() as T;
}

/**
 * Create a Postgres-backed StateProvider that communicates through the API server.
 *
 * This is a stub implementation demonstrating the interface contract.
 * Each store method delegates to the API server's REST endpoints.
 * Full implementation requires the API server to be running.
 */
export function createK8sStateProvider(): StateProvider {
	const _config = getApiConfig();

	const sessions: SessionStore = {
		upsert(_session: AgentSession): void {
			throw new Error("K8s state: use API server POST /api/agents/spawn");
		},
		getByName(agentName: string): AgentSession | null {
			// Synchronous interface but K8s requires async — bridged at the command layer
			throw new Error(`K8s state: use API server GET /api/agents/${agentName}`);
		},
		getActive(): AgentSession[] {
			throw new Error("K8s state: use API server GET /api/agents?state=active");
		},
		getAll(): AgentSession[] {
			throw new Error("K8s state: use API server GET /api/agents");
		},
		count(): number {
			throw new Error("K8s state: use API server GET /api/status");
		},
		getByRun(_runId: string): AgentSession[] {
			throw new Error("K8s state: use API server GET /api/runs/:id");
		},
		updateState(_agentName: string, _state: AgentState): void {
			throw new Error("K8s state: use API server POST /api/agents/:name/complete");
		},
		updateLastActivity(_agentName: string): void {
			throw new Error("K8s state: use API server POST /api/agents/:name/heartbeat");
		},
		updateEscalation(_agentName: string, _level: number, _stalledSince: string | null): void {
			throw new Error("K8s state: not implemented");
		},
		updateTranscriptPath(_agentName: string, _path: string): void {
			throw new Error("K8s state: not implemented");
		},
		remove(_agentName: string): void {
			throw new Error("K8s state: use API server DELETE /api/agents/:name");
		},
		purge(): number {
			throw new Error("K8s state: not implemented");
		},
		close(): void {
			// No-op for API client
		},
	};

	const placeholder = "K8s state provider: operations routed through API server";

	return {
		sessions,
		runs: {
			createRun: () => {
				throw new Error(placeholder);
			},
			getRun: () => {
				throw new Error(placeholder);
			},
			getActiveRun: () => {
				throw new Error(placeholder);
			},
			getActiveRunForCoordinator: () => {
				throw new Error(placeholder);
			},
			listRuns: () => {
				throw new Error(placeholder);
			},
			incrementAgentCount: () => {
				throw new Error(placeholder);
			},
			completeRun: () => {
				throw new Error(placeholder);
			},
			close: () => {},
		} as RunStore,
		mail: {
			insert: () => {
				throw new Error(placeholder);
			},
			getUnread: () => {
				throw new Error(placeholder);
			},
			getAll: () => {
				throw new Error(placeholder);
			},
			getById: () => {
				throw new Error(placeholder);
			},
			getByThread: () => {
				throw new Error(placeholder);
			},
			markRead: () => {
				throw new Error(placeholder);
			},
			purge: () => {
				throw new Error(placeholder);
			},
			close: () => {},
		} as unknown as MailStore,
		mailClient: {
			send: () => {
				throw new Error(placeholder);
			},
			sendProtocol: () => {
				throw new Error(placeholder);
			},
			check: () => {
				throw new Error(placeholder);
			},
			checkInject: () => {
				throw new Error(placeholder);
			},
			list: () => {
				throw new Error(placeholder);
			},
			markRead: () => {
				throw new Error(placeholder);
			},
			reply: () => {
				throw new Error(placeholder);
			},
			close: () => {},
		} as unknown as MailClient,
		events: {
			insert: () => {
				throw new Error(placeholder);
			},
			correlateToolEnd: () => {
				throw new Error(placeholder);
			},
			getByAgent: () => {
				throw new Error(placeholder);
			},
			getByRun: () => {
				throw new Error(placeholder);
			},
			getErrors: () => {
				throw new Error(placeholder);
			},
			getTimeline: () => {
				throw new Error(placeholder);
			},
			getToolStats: () => {
				throw new Error(placeholder);
			},
			purge: () => {
				throw new Error(placeholder);
			},
			close: () => {},
		} as unknown as EventStore,
		metrics: {
			recordSession: () => {
				throw new Error(placeholder);
			},
			getRecentSessions: () => {
				throw new Error(placeholder);
			},
			getSessionsByAgent: () => {
				throw new Error(placeholder);
			},
			getSessionsByRun: () => {
				throw new Error(placeholder);
			},
			getSessionsByTask: () => {
				throw new Error(placeholder);
			},
			getAverageDuration: () => {
				throw new Error(placeholder);
			},
			countSessions: () => {
				throw new Error(placeholder);
			},
			purge: () => {
				throw new Error(placeholder);
			},
			recordSnapshot: () => {
				throw new Error(placeholder);
			},
			getLatestSnapshots: () => {
				throw new Error(placeholder);
			},
			getLatestSnapshotTime: () => {
				throw new Error(placeholder);
			},
			purgeSnapshots: () => {
				throw new Error(placeholder);
			},
			close: () => {},
		} as unknown as MetricsStore,
		mergeQueue: {
			enqueue: () => {
				throw new Error(placeholder);
			},
			dequeue: () => {
				throw new Error(placeholder);
			},
			peek: () => {
				throw new Error(placeholder);
			},
			list: () => {
				throw new Error(placeholder);
			},
			updateStatus: () => {
				throw new Error(placeholder);
			},
			close: () => {},
		} as unknown as MergeQueue,

		close(): void {
			// No-op for API client
		},
	};
}
