/**
 * Mycelium Empire API server.
 *
 * REST API using Bun's built-in HTTP server for agent management,
 * mail, events, merge queue, and status. Supports WebSocket for
 * live dashboard updates.
 *
 * Routes:
 *   /api/agents/*    — Agent management
 *   /api/mail/*      — Inter-agent messaging
 *   /api/events/*    — Event observability
 *   /api/merge/*     — Merge queue
 *   /api/status      — System status
 *   /api/health      — Health check
 *   /api/runs/*      — Run management
 *   /api/metrics     — Session metrics
 *   /metrics         — Prometheus metrics endpoint
 *   /ws              — WebSocket for live updates
 */

import type { StateProvider } from "../providers/types.ts";
import { handleAgentRoutes } from "./routes/agents.ts";
import { handleEventRoutes } from "./routes/events.ts";
import { handleMailRoutes } from "./routes/mail.ts";
import { handleMergeRoutes } from "./routes/merge.ts";
import { handleMetricsRoutes } from "./routes/metrics.ts";
import { handleStatusRoutes } from "./routes/status.ts";
import { addClient, broadcastStateUpdate, removeClient, type WebSocketClient } from "./ws.ts";

export interface ServerOptions {
	port: number;
	host?: string;
	apiKey?: string;
	state: StateProvider;
	/** Interval in ms for WebSocket state broadcasts (default: 2000). */
	wsBroadcastIntervalMs?: number;
}

export interface OvServer {
	port: number;
	hostname: string;
	stop(): void;
}

function authenticateRequest(request: Request, apiKey: string | undefined): boolean {
	if (!apiKey) return true;
	const header = request.headers.get("Authorization");
	if (!header) return false;
	return header === `Bearer ${apiKey}`;
}

async function parseJsonBody(request: Request): Promise<unknown> {
	if (request.method === "GET" || request.method === "DELETE") return null;
	try {
		return await request.json();
	} catch {
		return null;
	}
}

function routeRequest(
	pathname: string,
	method: string,
	body: unknown,
	state: StateProvider,
): Response {
	if (pathname.startsWith("/api/agents")) {
		return handleAgentRoutes(pathname, method, body, state);
	}
	if (pathname.startsWith("/api/mail")) {
		return handleMailRoutes(pathname, method, body, state);
	}
	if (pathname.startsWith("/api/events")) {
		return handleEventRoutes(pathname, method, body, state);
	}
	if (pathname.startsWith("/api/merge")) {
		return handleMergeRoutes(pathname, method, body, state);
	}
	if (
		pathname.startsWith("/api/status") ||
		pathname.startsWith("/api/health") ||
		pathname.startsWith("/api/runs") ||
		pathname.startsWith("/api/metrics")
	) {
		return handleStatusRoutes(pathname, method, body, state);
	}
	if (pathname === "/metrics") {
		return handleMetricsRoutes(pathname, method, body, state);
	}

	return Response.json({ error: "Not found", path: pathname }, { status: 404 });
}

/**
 * Start the Mycelium Empire API server.
 */
export function startServer(options: ServerOptions): OvServer {
	const { port, host = "0.0.0.0", apiKey, state } = options;
	const broadcastIntervalMs = options.wsBroadcastIntervalMs ?? 2000;

	const server = Bun.serve({
		port,
		hostname: host,

		async fetch(request: Request, server: { upgrade: (req: Request) => boolean }) {
			const url = new URL(request.url);
			const pathname = url.pathname;

			// WebSocket upgrade
			if (pathname === "/ws") {
				const upgraded = server.upgrade(request);
				if (!upgraded) {
					return new Response("WebSocket upgrade failed", { status: 400 });
				}
				return undefined as unknown as Response;
			}

			// Auth check
			if (!authenticateRequest(request, apiKey)) {
				return Response.json({ error: "Unauthorized" }, { status: 401 });
			}

			// Parse body for POST/PUT/PATCH
			const body = await parseJsonBody(request);
			const method = request.method;

			try {
				return routeRequest(pathname, method, body, state);
			} catch (err) {
				const message = err instanceof Error ? err.message : "Internal server error";
				return Response.json({ error: message }, { status: 500 });
			}
		},

		websocket: {
			open(ws: WebSocketClient) {
				addClient(ws);
			},
			close(ws: WebSocketClient) {
				removeClient(ws);
			},
			message(_ws: WebSocketClient, _message: string | Uint8Array) {
				// Client messages are not processed (broadcast-only model)
			},
		},
	});

	// Periodic WebSocket state broadcast
	const broadcastTimer = setInterval(() => {
		broadcastStateUpdate(state);
	}, broadcastIntervalMs);

	return {
		port: server.port,
		hostname: server.hostname,
		stop() {
			clearInterval(broadcastTimer);
			server.stop();
		},
	};
}
