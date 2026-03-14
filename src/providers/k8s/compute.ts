/**
 * Kubernetes compute provider — manages agent pods via K8s Jobs API.
 *
 * Uses the @kubernetes/client-node library (to be added as a dependency
 * when deploying in K8s mode). For now, this implementation uses the
 * K8s REST API via fetch to avoid adding a heavyweight dependency in
 * local mode.
 */

import type { AgentHandle, AgentSpawnOpts, AgentStatus, ComputeProvider } from "../types.ts";

interface K8sConfig {
	apiServerUrl: string;
	namespace: string;
	serviceAccountToken?: string;
}

function getK8sConfig(): K8sConfig {
	return {
		apiServerUrl:
			process.env.KUBERNETES_API_URL ??
			`https://${process.env.KUBERNETES_SERVICE_HOST ?? "localhost"}:${process.env.KUBERNETES_SERVICE_PORT ?? "443"}`,
		namespace: process.env.MYCELIUM_NAMESPACE ?? "default",
		serviceAccountToken: process.env.KUBERNETES_SERVICE_ACCOUNT_TOKEN,
	};
}

function buildHeaders(config: K8sConfig): Record<string, string> {
	const headers: Record<string, string> = {
		"Content-Type": "application/json",
	};
	if (config.serviceAccountToken) {
		headers.Authorization = `Bearer ${config.serviceAccountToken}`;
	}
	return headers;
}

function buildJobSpec(opts: AgentSpawnOpts, namespace: string): Record<string, unknown> {
	return {
		apiVersion: "batch/v1",
		kind: "Job",
		metadata: {
			name: opts.name,
			namespace,
			labels: {
				"mycelium/agent": opts.name,
				"mycelium/capability": opts.capability,
				"mycelium/runtime": opts.runtime,
			},
		},
		spec: {
			backoffLimit: 0,
			ttlSecondsAfterFinished: 3600,
			template: {
				metadata: {
					labels: {
						"mycelium/agent": opts.name,
					},
				},
				spec: {
					restartPolicy: "Never",
					initContainers: [
						{
							name: "git-clone",
							image: "alpine/git",
							command: ["sh", "-c"],
							args: [
								`git clone --branch ${opts.baseBranch} --single-branch $GIT_REPO_URL /workspace && cd /workspace && git checkout -b mycelium/${opts.name}/${opts.taskId}`,
							],
							volumeMounts: [{ name: "workspace", mountPath: "/workspace" }],
							envFrom: [{ secretRef: { name: "mycelium-empire-git" } }],
						},
					],
					containers: [
						{
							name: "agent",
							image: `ghcr.io/mycelium-empire/agent-${opts.runtime}:latest`,
							command: ["sh", "-c"],
							args: [opts.command],
							workingDir: "/workspace",
							env: Object.entries(opts.env).map(([name, value]) => ({
								name,
								value,
							})),
							volumeMounts: [
								{ name: "workspace", mountPath: "/workspace" },
								{
									name: "overlay",
									mountPath: "/workspace/.claude/CLAUDE.md",
									subPath: "CLAUDE.md",
								},
							],
							resources: {
								requests: { cpu: "500m", memory: "2Gi" },
								limits: { cpu: "2", memory: "8Gi" },
							},
						},
					],
					volumes: [
						{ name: "workspace", emptyDir: {} },
						{
							name: "overlay",
							configMap: { name: `overlay-${opts.name}` },
						},
					],
				},
			},
		},
	};
}

export function createK8sComputeProvider(): ComputeProvider {
	const config = getK8sConfig();
	const headers = buildHeaders(config);

	return {
		async spawnAgent(opts: AgentSpawnOpts): Promise<AgentHandle> {
			const jobSpec = buildJobSpec(opts, config.namespace);

			const response = await fetch(
				`${config.apiServerUrl}/apis/batch/v1/namespaces/${config.namespace}/jobs`,
				{
					method: "POST",
					headers,
					body: JSON.stringify(jobSpec),
				},
			);

			if (!response.ok) {
				const text = await response.text();
				throw new Error(`Failed to create K8s Job for ${opts.name}: ${response.status} ${text}`);
			}

			return {
				name: opts.name,
				pid: null,
				runtimeId: opts.name,
			};
		},

		async stopAgent(handle: AgentHandle): Promise<void> {
			const response = await fetch(
				`${config.apiServerUrl}/apis/batch/v1/namespaces/${config.namespace}/jobs/${handle.runtimeId}?propagationPolicy=Foreground`,
				{
					method: "DELETE",
					headers,
				},
			);

			if (!response.ok && response.status !== 404) {
				const text = await response.text();
				throw new Error(`Failed to delete K8s Job ${handle.runtimeId}: ${response.status} ${text}`);
			}
		},

		async getAgentStatus(handle: AgentHandle): Promise<AgentStatus> {
			const response = await fetch(
				`${config.apiServerUrl}/apis/batch/v1/namespaces/${config.namespace}/jobs/${handle.runtimeId}`,
				{ headers },
			);

			if (!response.ok) {
				return {
					alive: false,
					state: "completed",
					lastActivity: new Date().toISOString(),
				};
			}

			const job = (await response.json()) as {
				status?: {
					active?: number;
					succeeded?: number;
					failed?: number;
					startTime?: string;
				};
			};

			const active = job.status?.active ?? 0;
			const succeeded = job.status?.succeeded ?? 0;
			const failed = job.status?.failed ?? 0;

			if (active > 0) {
				return {
					alive: true,
					state: "working",
					lastActivity: job.status?.startTime ?? new Date().toISOString(),
				};
			}

			return {
				alive: false,
				state: succeeded > 0 || failed > 0 ? "completed" : "booting",
				lastActivity: new Date().toISOString(),
			};
		},

		async *streamLogs(handle: AgentHandle): AsyncIterable<string> {
			const podsResponse = await fetch(
				`${config.apiServerUrl}/api/v1/namespaces/${config.namespace}/pods?labelSelector=mycelium/agent=${handle.runtimeId}`,
				{ headers },
			);

			if (!podsResponse.ok) return;

			const pods = (await podsResponse.json()) as {
				items?: Array<{ metadata?: { name?: string } }>;
			};
			const podName = pods.items?.[0]?.metadata?.name;
			if (!podName) return;

			const logsResponse = await fetch(
				`${config.apiServerUrl}/api/v1/namespaces/${config.namespace}/pods/${podName}/log?tailLines=100&container=agent`,
				{ headers },
			);

			if (logsResponse.ok) {
				yield await logsResponse.text();
			}
		},
	};
}
