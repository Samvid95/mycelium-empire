/**
 * Event routes for agent activity observability.
 *
 * POST /api/events          — Insert a new event
 * GET  /api/events/agent/:name — Get events for an agent
 * GET  /api/events/run/:id  — Get events for a run
 * GET  /api/events/errors   — Get error events
 */

import type { StateProvider } from "../../providers/types.ts";
import type { InsertEvent } from "../../types.ts";

export function handleEventRoutes(
	pathname: string,
	method: string,
	body: unknown,
	state: StateProvider,
): Response {
	// POST /api/events
	if (pathname === "/api/events" && method === "POST") {
		const data = body as Partial<InsertEvent> | null;
		if (!data?.agentName || !data?.eventType || !data?.level) {
			return Response.json(
				{ error: "Missing required fields: agentName, eventType, level" },
				{ status: 400 },
			);
		}

		const event: InsertEvent = {
			runId: data.runId ?? null,
			agentName: data.agentName,
			sessionId: data.sessionId ?? null,
			eventType: data.eventType,
			toolName: data.toolName ?? null,
			toolArgs: data.toolArgs ?? null,
			toolDurationMs: data.toolDurationMs ?? null,
			level: data.level,
			data: data.data ?? null,
		};

		const id = state.events.insert(event);
		return Response.json({ status: "recorded", eventId: id });
	}

	// GET /api/events/agent/:name
	const agentEventsMatch = pathname.match(/^\/api\/events\/agent\/([^/]+)$/);
	if (agentEventsMatch && method === "GET") {
		const name = agentEventsMatch[1];
		if (!name) {
			return Response.json({ error: "Agent name required" }, { status: 400 });
		}
		const events = state.events.getByAgent(name, { limit: 100 });
		return Response.json({ events });
	}

	// GET /api/events/run/:id
	const runEventsMatch = pathname.match(/^\/api\/events\/run\/([^/]+)$/);
	if (runEventsMatch && method === "GET") {
		const runId = runEventsMatch[1];
		if (!runId) {
			return Response.json({ error: "Run ID required" }, { status: 400 });
		}
		const events = state.events.getByRun(runId, { limit: 100 });
		return Response.json({ events });
	}

	// GET /api/events/errors
	if (pathname === "/api/events/errors" && method === "GET") {
		const errors = state.events.getErrors({ limit: 100 });
		return Response.json({ events: errors });
	}

	return Response.json({ error: "Not found" }, { status: 404 });
}
