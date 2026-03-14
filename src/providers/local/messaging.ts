/**
 * Local messaging provider — wraps SQLite-backed mail store.
 *
 * Implements the MessagingProvider interface using the existing
 * MailStore for persistence and polling for subscription.
 * In local mode, messaging is synchronous and poll-based (via hooks).
 */

import type { MailStore } from "../../mail/store.ts";
import type { MessagingProvider, ProviderMessage } from "../types.ts";

function mailToProviderMessage(msg: {
	id: string;
	from: string;
	to: string;
	subject: string;
	body: string;
	type: string;
	priority: string;
	threadId: string | null;
	payload: string | null;
}): ProviderMessage {
	return {
		id: msg.id,
		from: msg.from,
		to: msg.to,
		subject: msg.subject,
		body: msg.body,
		type: msg.type,
		priority: msg.priority,
		threadId: msg.threadId,
		payload: msg.payload,
	};
}

/**
 * Create a local messaging provider backed by a MailStore.
 *
 * publish() inserts a message into the SQLite mail store.
 * subscribe() polls for unread messages (suitable for hook-driven usage).
 * request() publishes and polls for a reply (with timeout).
 */
export function createLocalMessagingProvider(store: MailStore): MessagingProvider {
	return {
		async publish(_channel: string, message: ProviderMessage): Promise<void> {
			store.insert({
				id: message.id,
				from: message.from,
				to: message.to,
				subject: message.subject,
				body: message.body,
				type: message.type as "status",
				priority: message.priority as "normal",
				threadId: message.threadId,
				payload: message.payload,
			});
		},

		async *subscribe(channel: string): AsyncIterable<ProviderMessage> {
			const agentName = channel.replace(/^mycelium\.mail\./, "");
			const messages = store.getUnread(agentName);
			for (const msg of messages) {
				store.markRead(msg.id);
				yield mailToProviderMessage(msg);
			}
		},

		async request(
			channel: string,
			message: ProviderMessage,
			timeoutMs: number,
		): Promise<ProviderMessage> {
			store.insert({
				id: message.id,
				from: message.from,
				to: message.to,
				subject: message.subject,
				body: message.body,
				type: message.type as "status",
				priority: message.priority as "normal",
				threadId: message.threadId,
				payload: message.payload,
			});

			const deadline = Date.now() + timeoutMs;
			const pollIntervalMs = 500;
			const threadId = message.id;

			while (Date.now() < deadline) {
				const replies = store.getByThread(threadId);
				const reply = replies.find((r) => r.id !== message.id && r.to === message.from);
				if (reply) {
					store.markRead(reply.id);
					return mailToProviderMessage(reply);
				}
				await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
			}

			throw new Error(`Messaging request timed out after ${timeoutMs}ms on channel ${channel}`);
		},
	};
}
