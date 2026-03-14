/**
 * Status and health check routes.
 *
 * GET /api/status       — Overall system status
 * GET /api/health       — Lightweight health check
 * GET /api/runs         — List runs
 * GET /api/runs/:id     — Get run details
 * GET /api/metrics      — Get session metrics
 */

import type { StateProvider } from "../../providers/types.ts";

export function handleStatusRoutes(
	pathname: string,
	method: string,
	_body: unknown,
	state: StateProvider,
): Response {
	// GET /api/health
	if (pathname === "/api/health" && method === "GET") {
		return Response.json({ status: "ok", timestamp: new Date().toISOString() });
	}

	// GET /api/status
	if (pathname === "/api/status" && method === "GET") {
		const activeSessions = state.sessions.getActive();
		const activeRun = state.runs.getActiveRun();
		return Response.json({
			status: "ok",
			activeAgents: activeSessions.length,
			activeRun: activeRun?.id ?? null,
			timestamp: new Date().toISOString(),
		});
	}

	// GET /api/runs
	if (pathname === "/api/runs" && method === "GET") {
		const runs = state.runs.listRuns({ limit: 20 });
		return Response.json({ runs });
	}

	// GET /api/runs/:id
	const runMatch = pathname.match(/^\/api\/runs\/([^/]+)$/);
	if (runMatch && method === "GET") {
		const id = runMatch[1];
		if (!id) {
			return Response.json({ error: "Run ID required" }, { status: 400 });
		}
		const run = state.runs.getRun(id);
		if (!run) {
			return Response.json({ error: `Run not found: ${id}` }, { status: 404 });
		}
		const sessions = state.sessions.getByRun(id);
		return Response.json({ run, agents: sessions });
	}

	// GET /api/metrics
	if (pathname === "/api/metrics" && method === "GET") {
		const recent = state.metrics.getRecentSessions(20);
		return Response.json({ sessions: recent });
	}

	return Response.json({ error: "Not found" }, { status: 404 });
}
