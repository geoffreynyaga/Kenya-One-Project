import { defineConfig } from "vitest/config";

// Standalone package tests need no DOM or Ostrich application setup.
export default defineConfig({ test: { environment: "node" } });
