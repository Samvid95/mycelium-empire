/**
 * Local storage provider — wraps filesystem operations.
 *
 * Stores artifacts in the .overstory/ directory on the local filesystem.
 * Keys are treated as relative paths under the storage root.
 */

import { mkdir, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { StorageProvider } from "../types.ts";

/**
 * Create a local StorageProvider backed by the filesystem.
 *
 * @param storageRoot - Base directory for artifact storage
 *   (e.g., `/path/to/project/.overstory/artifacts`)
 */
export function createLocalStorageProvider(storageRoot: string): StorageProvider {
	return {
		async putArtifact(key: string, data: Uint8Array): Promise<string> {
			const filePath = join(storageRoot, key);
			await mkdir(dirname(filePath), { recursive: true });
			await Bun.write(filePath, data);
			return key;
		},

		async getArtifact(key: string): Promise<Uint8Array> {
			const filePath = join(storageRoot, key);
			const file = Bun.file(filePath);
			const exists = await file.exists();
			if (!exists) {
				throw new Error(`Artifact not found: ${key}`);
			}
			const buffer = await file.arrayBuffer();
			return new Uint8Array(buffer);
		},

		async listArtifacts(prefix: string): Promise<string[]> {
			const dirPath = join(storageRoot, prefix);
			try {
				const entries = await readdir(dirPath, { recursive: true });
				return entries.map((entry: string) => join(prefix, entry));
			} catch {
				return [];
			}
		},
	};
}
