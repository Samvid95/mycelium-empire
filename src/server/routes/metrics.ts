/**
 * Prometheus metrics endpoint.
 *
 * GET /metrics — Prometheus-compatible metrics in text exposition format
 *
 * Exposes operational metrics for monitoring the Mycelium Empire control plane:
 * - mycelium_active_agents: Number of currently active agents
 * - mycelium_total_sessions: Total sessions recorded
 * - mycelium_active_runs: Number of active runs
 * - mycelium_merge_queue_pending: Pending entries in merge queue
 * - mycelium_mail_unread_total: Total unread messages
 * - mycelium_api_info: Build/version info gauge
 */

import type { StateProvider } from "../../providers/types.ts";

function formatMetric(name: string, help: string, type: string, value: number): string {
	return `# HELP ${name} ${help}\n# TYPE ${name} ${type}\n${name} ${value}\n`;
}

function formatLabeledMetric(
	name: string,
	help: string,
	type: string,
	entries: Array<{ labels: Record<string, string>; value: number }>,
): string {
	const lines: string[] = [];
	lines.push(`# HELP ${name} ${help}`);
	lines.push(`# TYPE ${name} ${type}`);
	for (const entry of entries) {
		const labelStr = Object.entries(entry.labels)
			.map(([k, v]) => `${k}="${v}"`)
			.join(",");
		lines.push(`${name}{${labelStr}} ${entry.value}`);
	}
	lines.push("");
	return lines.join("\n");
}

export function handleMetricsRoutes(
	pathname: string,
	method: string,
	_body: unknown,
	state: StateProvider,
): Response {
	if (pathname === "/metrics" && method === "GET") {
		const lines: string[] = [];

		// Active agents by state
		try {
			const all = state.sessions.getAll();
			const byState = new Map<string, number>();
			for (const s of all) {
				const count = byState.get(s.state) ?? 0;
				byState.set(s.state, count + 1);
			}
			lines.push(
				formatLabeledMetric(
					"mycelium_agents",
					"Number of agents by state",
					"gauge",
					Array.from(byState.entries()).map(([stateVal, count]) => ({
						labels: { state: stateVal },
						value: count,
					})),
				),
			);

			const active = all.filter(
				(s) => s.state === "booting" || s.state === "working" || s.state === "stalled",
			);
			lines.push(
				formatMetric(
					"mycelium_active_agents",
					"Number of currently active agents",
					"gauge",
					active.length,
				),
			);
		} catch {
			lines.push(
				formatMetric("mycelium_active_agents", "Number of currently active agents", "gauge", 0),
			);
		}

		// Total sessions
		try {
			const count = state.sessions.count();
			lines.push(
				formatMetric("mycelium_total_sessions", "Total number of agent sessions", "gauge", count),
			);
		} catch {
			lines.push(
				formatMetric("mycelium_total_sessions", "Total number of agent sessions", "gauge", 0),
			);
		}

		// Active runs
		try {
			const runs = state.runs.listRuns({ status: "active" });
			lines.push(
				formatMetric("mycelium_active_runs", "Number of active runs", "gauge", runs.length),
			);
		} catch {
			lines.push(formatMetric("mycelium_active_runs", "Number of active runs", "gauge", 0));
		}

		// Merge queue
		try {
			const pending = state.mergeQueue.list("pending");
			lines.push(
				formatMetric(
					"mycelium_merge_queue_pending",
					"Number of pending entries in merge queue",
					"gauge",
					pending.length,
				),
			);
		} catch {
			lines.push(
				formatMetric(
					"mycelium_merge_queue_pending",
					"Number of pending entries in merge queue",
					"gauge",
					0,
				),
			);
		}

		// Metrics session count
		try {
			const metricsCount = state.metrics.countSessions();
			lines.push(
				formatMetric(
					"mycelium_completed_sessions",
					"Total completed sessions with metrics",
					"counter",
					metricsCount,
				),
			);
		} catch {
			lines.push(
				formatMetric(
					"mycelium_completed_sessions",
					"Total completed sessions with metrics",
					"counter",
					0,
				),
			);
		}

		// Version info (read from package.json at build time)
		const version = process.env.npm_package_version ?? "unknown";
		lines.push(
			formatLabeledMetric("mycelium_info", "Mycelium Empire build information", "gauge", [
				{ labels: { version }, value: 1 },
			]),
		);

		return new Response(lines.join("\n"), {
			headers: { "Content-Type": "text/plain; version=0.0.4; charset=utf-8" },
		});
	}

	return Response.json({ error: "Not found" }, { status: 404 });
}
