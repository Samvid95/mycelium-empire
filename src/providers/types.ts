/**
 * Provider abstraction layer for Mycelium Empire infrastructure.
 *
 * Defines interfaces that decouple the orchestration engine from specific
 * infrastructure implementations (local tmux/SQLite, Docker Compose, Kubernetes).
 * Each provider interface maps to a concern that differs between environments.
 */

import type { AgentState, EventStore, MergeResult, RunStore } from "../types.ts";

// === Compute Provider ===

/** Handle returned by ComputeProvider.spawnAgent for tracking a running agent. */
export interface AgentHandle {
	/** Agent name (unique within a run). */
	name: string;
	/** Process ID (when available). Null for K8s Jobs before pod scheduling. */
	pid: number | null;
	/** Runtime-specific identifier (tmux session name, K8s Job name, Docker container ID). */
	runtimeId: string;
}

/** Status of a running agent as reported by the compute provider. */
export interface AgentStatus {
	/** Whether the agent process is alive. */
	alive: boolean;
	/** Current agent state. */
	state: AgentState;
	/** ISO timestamp of last observed activity. */
	lastActivity: string;
}

/** Options for spawning an agent via the compute provider. */
export interface AgentSpawnOpts {
	name: string;
	capability: string;
	taskId: string;
	runtime: string;
	/** Shell command string or argv to execute. */
	command: string;
	/** Working directory for the agent process. */
	cwd: string;
	/** Environment variables for the agent process. */
	env: Record<string, string>;
	/** Base branch to create the feature branch from. */
	baseBranch: string;
}

/**
 * Manages agent process lifecycle.
 * Local: tmux sessions or headless Bun.spawn processes.
 * K8s: Kubernetes Jobs via the Jobs API.
 */
export interface ComputeProvider {
	spawnAgent(opts: AgentSpawnOpts): Promise<AgentHandle>;
	stopAgent(handle: AgentHandle): Promise<void>;
	getAgentStatus(handle: AgentHandle): Promise<AgentStatus>;
	streamLogs(handle: AgentHandle): AsyncIterable<string>;
}

// === Messaging Provider ===

/** A message envelope for the messaging provider. */
export interface ProviderMessage {
	id: string;
	from: string;
	to: string;
	subject: string;
	body: string;
	type: string;
	priority: string;
	threadId: string | null;
	payload: string | null;
}

/**
 * Inter-agent messaging.
 * Local: SQLite mail store (poll model via hooks).
 * K8s: NATS JetStream (push model via subscriptions).
 */
export interface MessagingProvider {
	publish(channel: string, message: ProviderMessage): Promise<void>;
	subscribe(channel: string): AsyncIterable<ProviderMessage>;
	/** Request-response pattern (publish and wait for reply). */
	request(channel: string, message: ProviderMessage, timeoutMs: number): Promise<ProviderMessage>;
}

// === State Provider ===

export type { MailClient } from "../mail/client.ts";
export type { MailStore } from "../mail/store.ts";
export type { MergeQueue } from "../merge/queue.ts";
export type { MetricsStore } from "../metrics/store.ts";
export type { SessionStore } from "../sessions/store.ts";
/** Re-exports existing store interfaces under a single provider. */
export type { EventStore, RunStore } from "../types.ts";

/**
 * Aggregated state management.
 * Local: 5 SQLite databases (sessions.db, mail.db, events.db, metrics.db, merge-queue.db).
 * K8s: Single Postgres instance behind the API server.
 */
export interface StateProvider {
	sessions: import("../sessions/store.ts").SessionStore;
	runs: RunStore;
	mail: import("../mail/store.ts").MailStore;
	mailClient: import("../mail/client.ts").MailClient;
	events: EventStore;
	metrics: import("../metrics/store.ts").MetricsStore;
	mergeQueue: import("../merge/queue.ts").MergeQueue;
	/** Gracefully close all underlying connections. */
	close(): void;
}

// === Storage Provider ===

/**
 * Artifact and file storage.
 * Local: filesystem (.overstory/ directory).
 * K8s: S3/GCS/MinIO (optional), or emptyDir volumes.
 */
export interface StorageProvider {
	putArtifact(key: string, data: Uint8Array): Promise<string>;
	getArtifact(key: string): Promise<Uint8Array>;
	listArtifacts(prefix: string): Promise<string[]>;
}

// === Git Provider ===

/**
 * Git operations for agent isolation.
 * Local: git worktrees on local disk.
 * K8s: per-pod clones pushing to remote (GitHub/GitLab).
 */
export interface GitProvider {
	createBranch(repo: string, branch: string, base: string): Promise<void>;
	cloneForAgent(repo: string, branch: string, targetDir: string): Promise<void>;
	pushBranch(repo: string, branch: string): Promise<void>;
	mergeBranch(repo: string, source: string, target: string): Promise<MergeResult>;
	/** Create an isolated workspace for an agent (worktree locally, clone in K8s). */
	createWorkspace(options: {
		repoRoot: string;
		baseDir: string;
		agentName: string;
		baseBranch: string;
		taskId: string;
	}): Promise<{ path: string; branch: string }>;
	/** Remove an agent's workspace. */
	removeWorkspace(
		repoRoot: string,
		path: string,
		options?: { force?: boolean; forceBranch?: boolean },
	): Promise<void>;
}

// === Provider Bundle ===

/** All providers bundled together for dependency injection. */
export interface ProviderBundle {
	compute: ComputeProvider;
	messaging: MessagingProvider;
	state: StateProvider;
	storage: StorageProvider;
	git: GitProvider;
}

/** Provider mode identifier. */
export type ProviderMode = "local" | "docker" | "k8s";
