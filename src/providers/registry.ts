/**
 * Provider registry — factory for creating provider bundles from config.
 *
 * Resolves the provider mode (local, docker, k8s) from environment or config,
 * and instantiates the appropriate provider implementations.
 */

import { join } from "node:path";
import type { OverstoryConfig } from "../types.ts";
import { createDockerComputeProvider } from "./docker/compute.ts";
import { createK8sComputeProvider } from "./k8s/compute.ts";
import { createK8sGitProvider } from "./k8s/git.ts";
import { createNatsMessagingProvider } from "./k8s/messaging.ts";
import { createK8sStateProvider } from "./k8s/state.ts";
import { createLocalComputeProvider } from "./local/compute.ts";
import { createLocalGitProvider } from "./local/git.ts";
import { createLocalMessagingProvider } from "./local/messaging.ts";
import { createLocalStateProvider } from "./local/state.ts";
import { createLocalStorageProvider } from "./local/storage.ts";
import type { ProviderBundle, ProviderMode } from "./types.ts";

/**
 * Detect the provider mode from environment variables.
 *
 * Lookup order:
 * 1. MYCELIUM_MODE env var (explicit: "local", "docker", "k8s")
 * 2. KUBERNETES_SERVICE_HOST env var (auto-detect K8s)
 * 3. Default to "local"
 */
export function detectProviderMode(
	env: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): ProviderMode {
	const explicit = env.MYCELIUM_MODE;
	if (explicit === "k8s" || explicit === "docker" || explicit === "local") {
		return explicit;
	}

	if (env.KUBERNETES_SERVICE_HOST !== undefined) {
		return "k8s";
	}

	return "local";
}

/**
 * Create a provider bundle for the given mode.
 */
export function createProviders(mode: ProviderMode, config: OverstoryConfig): ProviderBundle {
	switch (mode) {
		case "local":
			return createLocalProviders(config);
		case "docker":
			return createDockerProviders(config);
		case "k8s":
			return createK8sProviders();
		default: {
			const _exhaustive: never = mode;
			throw new Error(`Unknown provider mode: ${String(_exhaustive)}`);
		}
	}
}

function createLocalProviders(config: OverstoryConfig): ProviderBundle {
	const overstoryDir = join(config.project.root, ".overstory");

	const state = createLocalStateProvider(overstoryDir);
	const compute = createLocalComputeProvider();
	const messaging = createLocalMessagingProvider(state.mail);
	const storage = createLocalStorageProvider(join(overstoryDir, "artifacts"));
	const git = createLocalGitProvider();

	return { compute, messaging, state, storage, git };
}

function createDockerProviders(config: OverstoryConfig): ProviderBundle {
	const overstoryDir = join(config.project.root, ".overstory");

	const state = createLocalStateProvider(overstoryDir);
	const compute = createDockerComputeProvider();
	const messaging = createNatsMessagingProvider();
	const storage = createLocalStorageProvider(join(overstoryDir, "artifacts"));
	const git = createK8sGitProvider();

	return { compute, messaging, state, storage, git };
}

function createK8sProviders(): ProviderBundle {
	const state = createK8sStateProvider();
	const compute = createK8sComputeProvider();
	const messaging = createNatsMessagingProvider();
	const storage = createLocalStorageProvider("/tmp/overstory-artifacts");
	const git = createK8sGitProvider();

	return { compute, messaging, state, storage, git };
}
