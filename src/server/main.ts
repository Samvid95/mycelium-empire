/**
 * Standalone entrypoint for the Mycelium Empire API server.
 *
 * Creates a local SQLite state provider (at /data/ or ./data/) and starts
 * the HTTP server. Used as the Docker container CMD.
 */

import { mkdirSync } from "node:fs";
import { createLocalStateProvider } from "../providers/local/state.ts";
import { startServer } from "./index.ts";

const dataDir = process.env.MYCELIUM_DATA_DIR ?? "/data";

try {
	mkdirSync(dataDir, { recursive: true });
} catch {
	// May already exist
}

const state = createLocalStateProvider(dataDir);
const port = Number(process.env.PORT ?? "8080");
const apiKey = process.env.MYCELIUM_API_KEY;

const server = startServer({ port, state, apiKey });

console.log(`Mycelium Empire API server listening on http://${server.hostname}:${server.port}`);

process.on("SIGTERM", () => {
	console.log("SIGTERM received, shutting down...");
	server.stop();
	state.close();
	process.exit(0);
});

process.on("SIGINT", () => {
	console.log("SIGINT received, shutting down...");
	server.stop();
	state.close();
	process.exit(0);
});
