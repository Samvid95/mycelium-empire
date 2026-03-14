/**
 * Local git provider — wraps git worktree operations.
 *
 * Delegates to existing src/worktree/manager.ts for worktree-based
 * agent isolation on the local filesystem.
 */

import type { MergeResult } from "../../types.ts";
import * as worktreeManager from "../../worktree/manager.ts";
import type { GitProvider } from "../types.ts";

export function createLocalGitProvider(): GitProvider {
	return {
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
			const proc = Bun.spawn(["git", "push", "origin", branch], {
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
			return worktreeManager.createWorktree(options);
		},

		async removeWorkspace(
			repoRoot: string,
			path: string,
			options?: { force?: boolean; forceBranch?: boolean },
		): Promise<void> {
			await worktreeManager.removeWorktree(repoRoot, path, options);
		},
	};
}
