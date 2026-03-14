/**
 * Kubernetes git provider — remote-first git operations.
 *
 * In K8s, each agent pod gets a fresh clone (via init container).
 * Agents push to the remote (GitHub/GitLab) directly.
 * No local worktrees needed.
 */

import type { MergeResult } from "../../types.ts";
import type { GitProvider } from "../types.ts";

export function createK8sGitProvider(): GitProvider {
	const provider: GitProvider = {
		async createBranch(repo: string, branch: string, base: string): Promise<void> {
			const proc = Bun.spawn(["git", "checkout", "-b", branch, base], {
				cwd: repo,
				stdout: "pipe",
				stderr: "pipe",
			});
			const exitCode = await proc.exited;
			if (exitCode !== 0) {
				const stderr = await new Response(proc.stderr).text();
				throw new Error(`Failed to create branch ${branch}: ${stderr.trim()}`);
			}
		},

		async cloneForAgent(repo: string, branch: string, targetDir: string): Promise<void> {
			const proc = Bun.spawn(
				["git", "clone", "--branch", branch, "--single-branch", repo, targetDir],
				{ stdout: "pipe", stderr: "pipe" },
			);
			const exitCode = await proc.exited;
			if (exitCode !== 0) {
				const stderr = await new Response(proc.stderr).text();
				throw new Error(`Failed to clone for agent: ${stderr.trim()}`);
			}
		},

		async pushBranch(repo: string, branch: string): Promise<void> {
			const proc = Bun.spawn(["git", "push", "-u", "origin", branch], {
				cwd: repo,
				stdout: "pipe",
				stderr: "pipe",
			});
			const exitCode = await proc.exited;
			if (exitCode !== 0) {
				const stderr = await new Response(proc.stderr).text();
				throw new Error(`Failed to push branch ${branch}: ${stderr.trim()}`);
			}
		},

		async mergeBranch(repo: string, source: string, _target: string): Promise<MergeResult> {
			const proc = Bun.spawn(["git", "merge", "--no-ff", source], {
				cwd: repo,
				stdout: "pipe",
				stderr: "pipe",
			});
			const [stdout, stderr, exitCode] = await Promise.all([
				new Response(proc.stdout).text(),
				new Response(proc.stderr).text(),
				proc.exited,
			]);

			if (exitCode === 0) {
				return {
					entry: {
						branchName: source,
						taskId: "",
						agentName: "",
						filesModified: [],
						enqueuedAt: new Date().toISOString(),
						status: "merged",
						resolvedTier: "clean-merge",
					},
					success: true,
					tier: "clean-merge",
					conflictFiles: [],
					errorMessage: null,
					warnings: [],
				};
			}

			return {
				entry: {
					branchName: source,
					taskId: "",
					agentName: "",
					filesModified: [],
					enqueuedAt: new Date().toISOString(),
					status: "conflict",
					resolvedTier: null,
				},
				success: false,
				tier: "clean-merge",
				conflictFiles: [],
				errorMessage: stderr.trim() || stdout.trim(),
				warnings: [],
			};
		},

		async createWorkspace(options: {
			repoRoot: string;
			baseDir: string;
			agentName: string;
			baseBranch: string;
			taskId: string;
		}): Promise<{ path: string; branch: string }> {
			const targetDir = `${options.baseDir}/${options.agentName}`;
			const branchName = `mycelium/${options.agentName}/${options.taskId}`;

			await provider.cloneForAgent(options.repoRoot, options.baseBranch, targetDir);
			await provider.createBranch(targetDir, branchName, options.baseBranch);

			return { path: targetDir, branch: branchName };
		},

		async removeWorkspace(
			_repoRoot: string,
			path: string,
			_options?: { force?: boolean; forceBranch?: boolean },
		): Promise<void> {
			const proc = Bun.spawn(["rm", "-rf", path], {
				stdout: "pipe",
				stderr: "pipe",
			});
			await proc.exited;
		},
	};
	return provider;
}
