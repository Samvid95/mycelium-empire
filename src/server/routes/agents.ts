/**
 * Agent management routes.
 *
 * POST /api/agents/spawn   — Spawn a new agent
 * GET  /api/agents         — List all agents
 * GET  /api/agents/:name   — Get agent details
 * POST /api/agents/:name/heartbeat — Record agent heartbeat
 * POST /api/agents/:name/complete  — Mark agent as completed
 * DELETE /api/agents/:name — Stop and remove an agent
 */

import type { StateProvider } from "../../providers/types.ts";

export function handleAgentRoutes(
	pathname: string,
	method: string,
	body: unknown,
	state: StateProvider,
): Response {
	// POST /api/agents/spawn
	if (pathname === "/api/agents/spawn" && method === "POST") {
		const data = body as {
			name?: string;
			capability?: string;
			taskId?: string;
			runtime?: string;
		} | null;
		if (!data?.name || !data?.capability || !data?.taskId) {
			return Response.json(
				{ error: "Missing required fields: name, capability, taskId" },
				{ status: 400 },
			);
		}
		const now = new Date().toISOString();
		state.sessions.upsert({
			id: `session-${data.name}-${Date.now()}`,
			agentName: data.name,
			capability: data.capability,
			worktreePath: "",
			branchName: "",
			taskId: data.taskId,
			tmuxSession: "",
			state: "booting",
			pid: null,
			parentAgent: null,
			depth: 0,
			runId: null,
			startedAt: now,
			lastActivity: now,
			escalationLevel: 0,
			stalledSince: null,
			transcriptPath: null,
		});
		return Response.json({
			status: "accepted",
			agent: data.name,
			message: "Agent spawn request accepted",
		});
	}

	// GET /api/agents
	if (pathname === "/api/agents" && method === "GET") {
		const sessions = state.sessions.getAll();
		return Response.json({ agents: sessions });
	}

	// GET /api/agents/:name
	const agentMatch = pathname.match(/^\/api\/agents\/([^/]+)$/);
	if (agentMatch && method === "GET") {
		const name = agentMatch[1];
		if (!name) {
			return Response.json({ error: "Agent name required" }, { status: 400 });
		}
		const session = state.sessions.getByName(name);
		if (!session) {
			return Response.json({ error: `Agent not found: ${name}` }, { status: 404 });
		}
		return Response.json({ agent: session });
	}

	// POST /api/agents/:name/heartbeat
	const heartbeatMatch = pathname.match(/^\/api\/agents\/([^/]+)\/heartbeat$/);
	if (heartbeatMatch && method === "POST") {
		const name = heartbeatMatch[1];
		if (!name) {
			return Response.json({ error: "Agent name required" }, { status: 400 });
		}
		const session = state.sessions.getByName(name);
		if (session && (session.state === "booting" || session.state === "zombie")) {
			state.sessions.updateState(name, "working");
		}
		state.sessions.updateLastActivity(name);
		return Response.json({ status: "ok" });
	}

	// POST /api/agents/:name/complete
	const completeMatch = pathname.match(/^\/api\/agents\/([^/]+)\/complete$/);
	if (completeMatch && method === "POST") {
		const name = completeMatch[1];
		if (!name) {
			return Response.json({ error: "Agent name required" }, { status: 400 });
		}
		state.sessions.updateState(name, "completed");
		return Response.json({ status: "completed", agent: name });
	}

	// DELETE /api/agents/:name
	if (agentMatch && method === "DELETE") {
		const name = agentMatch[1];
		if (!name) {
			return Response.json({ error: "Agent name required" }, { status: 400 });
		}
		state.sessions.remove(name);
		return Response.json({ status: "removed", agent: name });
	}

	return Response.json({ error: "Not found" }, { status: 404 });
}
