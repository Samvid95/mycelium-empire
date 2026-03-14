/**
 * Merge queue routes.
 *
 * POST /api/merge/enqueue    — Add a branch to the merge queue
 * GET  /api/merge/queue      — List merge queue entries
 * POST /api/merge/dequeue    — Dequeue the next pending entry
 * POST /api/merge/:branch/status — Update merge status
 */

import type { StateProvider } from "../../providers/types.ts";

export function handleMergeRoutes(
	pathname: string,
	method: string,
	body: unknown,
	state: StateProvider,
): Response {
	// POST /api/merge/enqueue
	if (pathname === "/api/merge/enqueue" && method === "POST") {
		const data = body as {
			branchName?: string;
			taskId?: string;
			agentName?: string;
			filesModified?: string[];
		} | null;

		if (!data?.branchName || !data?.taskId || !data?.agentName) {
			return Response.json(
				{ error: "Missing required fields: branchName, taskId, agentName" },
				{ status: 400 },
			);
		}

		const entry = state.mergeQueue.enqueue({
			branchName: data.branchName,
			taskId: data.taskId,
			agentName: data.agentName,
			filesModified: data.filesModified ?? [],
		});

		return Response.json({ status: "enqueued", entry });
	}

	// GET /api/merge/queue
	if (pathname === "/api/merge/queue" && method === "GET") {
		const entries = state.mergeQueue.list();
		return Response.json({ entries });
	}

	// POST /api/merge/dequeue
	if (pathname === "/api/merge/dequeue" && method === "POST") {
		const entry = state.mergeQueue.dequeue();
		if (!entry) {
			return Response.json({ status: "empty", entry: null });
		}
		return Response.json({ status: "dequeued", entry });
	}

	// POST /api/merge/:branch/status
	const statusMatch = pathname.match(/^\/api\/merge\/([^/]+)\/status$/);
	if (statusMatch && method === "POST") {
		const branch = statusMatch[1];
		if (!branch) {
			return Response.json({ error: "Branch name required" }, { status: 400 });
		}
		const data = body as {
			status?: string;
			tier?: string;
		} | null;
		if (!data?.status) {
			return Response.json({ error: "Missing required field: status" }, { status: 400 });
		}
		try {
			state.mergeQueue.updateStatus(
				decodeURIComponent(branch),
				data.status as "pending",
				data.tier as "clean-merge" | undefined,
			);
			return Response.json({ status: "updated" });
		} catch {
			return Response.json({ error: `Branch not found in queue: ${branch}` }, { status: 404 });
		}
	}

	return Response.json({ error: "Not found" }, { status: 404 });
}
