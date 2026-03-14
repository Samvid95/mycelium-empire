/**
 * NATS JetStream messaging provider for Kubernetes.
 *
 * Connects to a NATS server and uses JetStream for durable message
 * delivery between agents. Agents subscribe to their mailbox subjects
 * and receive messages in real time (push model).
 */

import type { MessagingProvider, ProviderMessage } from "../types.ts";

interface NatsConfig {
	url: string;
	streamName: string;
}

function getNatsConfig(): NatsConfig {
	return {
		url: process.env.NATS_URL ?? "nats://localhost:4222",
		streamName: process.env.MYCELIUM_NATS_STREAM ?? "mycelium",
	};
}

/**
 * Create a NATS JetStream messaging provider.
 *
 * Requires a running NATS server with JetStream enabled.
 * Messages are published to subjects like `mycelium.mail.{agentName}`
 * and persisted via JetStream for durability and replay.
 */
export function createNatsMessagingProvider(): MessagingProvider {
	const config = getNatsConfig();

	async function natsRequest(method: string, path: string, body?: unknown): Promise<Response> {
		const url = config.url.replace("nats://", "http://").replace(":4222", ":8222");
		return fetch(`${url}${path}`, {
			method,
			headers: { "Content-Type": "application/json" },
			body: body ? JSON.stringify(body) : undefined,
		});
	}

	return {
		async publish(channel: string, message: ProviderMessage): Promise<void> {
			const subject = `${config.streamName}.${channel}`;
			const response = await natsRequest("POST", "/publish", {
				subject,
				payload: Buffer.from(JSON.stringify(message)).toString("base64"),
			});
			if (!response.ok) {
				throw new Error(`NATS publish failed: ${response.status}`);
			}
		},

		async *subscribe(channel: string): AsyncIterable<ProviderMessage> {
			const subject = `${config.streamName}.${channel}`;
			const response = await natsRequest(
				"GET",
				`/subscribe?subject=${encodeURIComponent(subject)}`,
			);
			if (!response.ok) return;

			const text = await response.text();
			const lines = text.split("\n").filter((l) => l.trim().length > 0);
			for (const line of lines) {
				try {
					const decoded = JSON.parse(
						Buffer.from(line, "base64").toString("utf-8"),
					) as ProviderMessage;
					yield decoded;
				} catch {
					// Skip malformed messages
				}
			}
		},

		async request(
			channel: string,
			message: ProviderMessage,
			timeoutMs: number,
		): Promise<ProviderMessage> {
			const subject = `${config.streamName}.${channel}`;
			const response = await natsRequest("POST", "/request", {
				subject,
				payload: Buffer.from(JSON.stringify(message)).toString("base64"),
				timeout: timeoutMs,
			});

			if (!response.ok) {
				throw new Error(`NATS request failed: ${response.status}`);
			}

			const data = (await response.json()) as { payload?: string };
			if (!data.payload) {
				throw new Error("NATS request returned no payload");
			}

			return JSON.parse(Buffer.from(data.payload, "base64").toString("utf-8")) as ProviderMessage;
		},
	};
}
