/**
 * Mycelium Empire API server client for agent-side operations.
 *
 * When agents run in K8s pods, the ov CLI commands (log, mail, etc.) use this
 * HTTP client to communicate with the Mycelium Empire API server instead of directly
 * accessing local SQLite databases.
 *
 * Detection: if MYCELIUM_API_URL is set, use the API client.
 * Otherwise, fall back to direct local SQLite access.
 */

export interface ApiClientOptions {
	baseUrl: string;
	apiKey?: string;
	agentName?: string;
}

export class ApiClient {
	private readonly baseUrl: string;
	private readonly headers: Record<string, string>;
	readonly agentName: string;

	constructor(options: ApiClientOptions) {
		this.baseUrl = options.baseUrl.replace(/\/$/, "");
		this.agentName = options.agentName ?? "";
		this.headers = { "Content-Type": "application/json" };
		if (options.apiKey) {
			this.headers.Authorization = `Bearer ${options.apiKey}`;
		}
	}

	private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
		const response = await fetch(`${this.baseUrl}${path}`, {
			method,
			headers: this.headers,
			body: body ? JSON.stringify(body) : undefined,
		});

		if (!response.ok) {
			const text = await response.text();
			throw new Error(`API ${method} ${path} failed: ${response.status} ${text}`);
		}

		return response.json() as Promise<T>;
	}

	// === Agent Operations ===

	async heartbeat(): Promise<void> {
		await this.request("POST", `/api/agents/${this.agentName}/heartbeat`);
	}

	async complete(): Promise<void> {
		await this.request("POST", `/api/agents/${this.agentName}/complete`);
	}

	// === Event Operations ===

	async logEvent(event: {
		agentName: string;
		eventType: string;
		level: string;
		toolName?: string;
		toolArgs?: string;
		toolDurationMs?: number;
		sessionId?: string;
		runId?: string;
		data?: string;
	}): Promise<{ eventId: number }> {
		return this.request("POST", "/api/events", {
			agentName: event.agentName,
			eventType: event.eventType,
			level: event.level,
			toolName: event.toolName ?? null,
			toolArgs: event.toolArgs ?? null,
			toolDurationMs: event.toolDurationMs ?? null,
			sessionId: event.sessionId ?? null,
			runId: event.runId ?? null,
			data: event.data ?? null,
		});
	}

	// === Mail Operations ===

	async sendMail(msg: {
		from: string;
		to: string;
		subject: string;
		body: string;
		type?: string;
		priority?: string;
		threadId?: string;
		payload?: string;
	}): Promise<{ messageId: string }> {
		return this.request("POST", "/api/mail/send", msg);
	}

	async checkMail(agentName: string): Promise<{ messages: unknown[] }> {
		return this.request("GET", `/api/mail/${agentName}`);
	}

	async listMail(): Promise<{ messages: unknown[] }> {
		return this.request("GET", "/api/mail");
	}

	async markRead(messageId: string): Promise<void> {
		await this.request("POST", `/api/mail/${messageId}/read`);
	}

	async replyMail(messageId: string, body: string, from: string): Promise<{ messageId: string }> {
		return this.request("POST", `/api/mail/${messageId}/reply`, { body, from });
	}

	// === Merge Operations ===

	async enqueueMerge(entry: {
		branchName: string;
		taskId: string;
		agentName: string;
		filesModified: string[];
	}): Promise<void> {
		await this.request("POST", "/api/merge/enqueue", entry);
	}

	// === Status Operations ===

	async getStatus(): Promise<{
		status: string;
		activeAgents: number;
		activeRun: string | null;
	}> {
		return this.request("GET", "/api/status");
	}

	async health(): Promise<{ status: string }> {
		return this.request("GET", "/api/health");
	}
}

/**
 * Detect whether the agent should use the API server or local SQLite.
 */
export function isRemoteMode(): boolean {
	return (
		process.env.MYCELIUM_MODE === "k8s" ||
		process.env.MYCELIUM_MODE === "docker" ||
		process.env.MYCELIUM_API_URL !== undefined
	);
}

/**
 * Create an ApiClient from environment variables.
 * Returns null if not in remote mode.
 */
export function createApiClientFromEnv(): ApiClient | null {
	if (!isRemoteMode()) return null;

	const baseUrl = process.env.MYCELIUM_API_URL ?? "http://localhost:8080";
	const apiKey = process.env.MYCELIUM_API_KEY;
	const agentName = process.env.MYCELIUM_AGENT_NAME;

	return new ApiClient({ baseUrl, apiKey, agentName });
}
