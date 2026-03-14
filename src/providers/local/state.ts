/**
 * Local state provider — wraps all SQLite-backed stores.
 *
 * Aggregates SessionStore, RunStore, MailStore, MailClient, EventStore,
 * MetricsStore, and MergeQueue under a single StateProvider interface.
 * All stores use bun:sqlite with WAL mode on the local filesystem.
 */

import { join } from "node:path";
import { createEventStore } from "../../events/store.ts";
import { createMailClient } from "../../mail/client.ts";
import { createMailStore } from "../../mail/store.ts";
import { createMergeQueue } from "../../merge/queue.ts";
import { createMetricsStore } from "../../metrics/store.ts";
import { createRunStore, createSessionStore } from "../../sessions/store.ts";
import type { StateProvider } from "../types.ts";

/**
 * Create a local StateProvider backed by SQLite databases in the .overstory/ directory.
 *
 * @param overstoryDir - Path to the .overstory/ directory (e.g., `/path/to/project/.overstory`)
 */
export function createLocalStateProvider(overstoryDir: string): StateProvider {
	const sessionsDbPath = join(overstoryDir, "sessions.db");
	const mailDbPath = join(overstoryDir, "mail.db");
	const eventsDbPath = join(overstoryDir, "events.db");
	const metricsDbPath = join(overstoryDir, "metrics.db");
	const mergeQueueDbPath = join(overstoryDir, "merge-queue.db");

	const sessions = createSessionStore(sessionsDbPath);
	const runs = createRunStore(sessionsDbPath);
	const mailStore = createMailStore(mailDbPath);
	const mailClient = createMailClient(mailStore);
	const events = createEventStore(eventsDbPath);
	const metrics = createMetricsStore(metricsDbPath);
	const mergeQueue = createMergeQueue(mergeQueueDbPath);

	return {
		sessions,
		runs,
		mail: mailStore,
		mailClient,
		events,
		metrics,
		mergeQueue,

		close(): void {
			sessions.close();
			runs.close();
			mailClient.close();
			events.close();
			metrics.close();
			mergeQueue.close();
		},
	};
}
