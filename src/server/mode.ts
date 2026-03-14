/**
 * Agent mode detection for dual-mode (local/k8s) CLI commands.
 *
 * Provides helpers for ov CLI commands to detect whether they're running
 * in local mode (direct SQLite access) or remote mode (API server access).
 *
 * Detection order:
 * 1. MYCELIUM_MODE env var (explicit: "local", "docker", "k8s")
 * 2. MYCELIUM_API_URL env var (implies remote mode)
 * 3. KUBERNETES_SERVICE_HOST env var (auto-detect K8s)
 * 4. Default to "local"
 */

export type AgentMode = "local" | "remote";

/**
 * Detect the agent's operating mode.
 */
export function detectAgentMode(
	env: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): AgentMode {
	const explicit = env.MYCELIUM_MODE;
	if (explicit === "k8s" || explicit === "docker") {
		return "remote";
	}
	if (explicit === "local") {
		return "local";
	}

	if (env.MYCELIUM_API_URL !== undefined) {
		return "remote";
	}

	if (env.KUBERNETES_SERVICE_HOST !== undefined) {
		return "remote";
	}

	return "local";
}

/**
 * Get the API server URL from environment.
 * Returns null if not in remote mode.
 */
export function getApiUrl(
	env: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): string | null {
	if (detectAgentMode(env) !== "remote") return null;
	return env.MYCELIUM_API_URL ?? "http://mycelium-empire-api:8080";
}

/**
 * Get the agent name from environment.
 * Returns null if not set.
 */
export function getAgentName(
	env: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): string | null {
	return env.MYCELIUM_AGENT_NAME ?? null;
}

/**
 * Get the task ID from environment.
 * Returns null if not set.
 */
export function getTaskId(
	env: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): string | null {
	return env.MYCELIUM_TASK_ID ?? null;
}
