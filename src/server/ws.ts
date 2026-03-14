/**
 * WebSocket handler for live dashboard updates.
 *
 * Clients connect to /ws and receive periodic state updates.
 * Supports a simple pub/sub model where the server broadcasts
 * agent status changes to all connected clients.
 */

import type { StateProvider } from "../providers/types.ts";

export interface WebSocketClient {
	send(data: string): void;
	close(): void;
}

const clients = new Set<WebSocketClient>();

export function addClient(client: WebSocketClient): void {
	clients.add(client);
}

export function removeClient(client: WebSocketClient): void {
	clients.delete(client);
}

export function broadcastToClients(data: unknown): void {
	const payload = JSON.stringify(data);
	for (const client of clients) {
		try {
			client.send(payload);
		} catch {
			clients.delete(client);
		}
	}
}

export function getClientCount(): number {
	return clients.size;
}

/**
 * Broadcast current state snapshot to all WebSocket clients.
 * Called periodically by the server's polling loop.
 */
export function broadcastStateUpdate(state: StateProvider): void {
	if (clients.size === 0) return;

	const activeSessions = state.sessions.getActive();
	const activeRun = state.runs.getActiveRun();

	broadcastToClients({
		type: "state_update",
		timestamp: new Date().toISOString(),
		activeAgents: activeSessions.length,
		agents: activeSessions.map((s) => ({
			name: s.agentName,
			capability: s.capability,
			state: s.state,
			taskId: s.taskId,
			lastActivity: s.lastActivity,
		})),
		activeRun: activeRun?.id ?? null,
	});
}
