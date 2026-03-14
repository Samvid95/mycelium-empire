/**
 * Mail routes for inter-agent messaging.
 *
 * POST /api/mail/send      — Send a message
 * GET  /api/mail/:agent     — Get unread messages for an agent
 * GET  /api/mail            — List messages with optional filters
 * POST /api/mail/:id/read   — Mark a message as read
 * POST /api/mail/:id/reply  — Reply to a message
 */

import type { StateProvider } from "../../providers/types.ts";

export function handleMailRoutes(
	pathname: string,
	method: string,
	body: unknown,
	state: StateProvider,
): Response {
	// POST /api/mail/send
	if (pathname === "/api/mail/send" && method === "POST") {
		const data = body as {
			from?: string;
			to?: string;
			subject?: string;
			body?: string;
			type?: string;
			priority?: string;
			threadId?: string;
			payload?: string;
		} | null;

		if (!data?.from || !data?.to || !data?.subject || !data?.body) {
			return Response.json(
				{ error: "Missing required fields: from, to, subject, body" },
				{ status: 400 },
			);
		}

		const messageId = state.mailClient.send({
			from: data.from,
			to: data.to,
			subject: data.subject,
			body: data.body,
			type: (data.type as "status") ?? "status",
			priority: (data.priority as "normal") ?? "normal",
			threadId: data.threadId,
			payload: data.payload,
		});

		return Response.json({ status: "sent", messageId });
	}

	// GET /api/mail (with query filters)
	if (pathname === "/api/mail" && method === "GET") {
		const messages = state.mailClient.list();
		return Response.json({ messages });
	}

	// GET /api/mail/:agent (unread messages)
	const agentMailMatch = pathname.match(/^\/api\/mail\/([^/]+)$/);
	if (agentMailMatch && method === "GET") {
		const agent = agentMailMatch[1];
		if (!agent) {
			return Response.json({ error: "Agent name required" }, { status: 400 });
		}
		const messages = state.mailClient.check(agent);
		return Response.json({ messages });
	}

	// POST /api/mail/:id/read
	const readMatch = pathname.match(/^\/api\/mail\/([^/]+)\/read$/);
	if (readMatch && method === "POST") {
		const id = readMatch[1];
		if (!id) {
			return Response.json({ error: "Message ID required" }, { status: 400 });
		}
		try {
			const result = state.mailClient.markRead(id);
			return Response.json({ status: "ok", alreadyRead: result.alreadyRead });
		} catch {
			return Response.json({ error: `Message not found: ${id}` }, { status: 404 });
		}
	}

	// POST /api/mail/:id/reply
	const replyMatch = pathname.match(/^\/api\/mail\/([^/]+)\/reply$/);
	if (replyMatch && method === "POST") {
		const id = replyMatch[1];
		if (!id) {
			return Response.json({ error: "Message ID required" }, { status: 400 });
		}
		const data = body as { body?: string; from?: string } | null;
		if (!data?.body || !data?.from) {
			return Response.json({ error: "Missing required fields: body, from" }, { status: 400 });
		}
		try {
			const replyId = state.mailClient.reply(id, data.body, data.from);
			return Response.json({ status: "sent", messageId: replyId });
		} catch {
			return Response.json({ error: `Message not found: ${id}` }, { status: 404 });
		}
	}

	return Response.json({ error: "Not found" }, { status: 404 });
}
