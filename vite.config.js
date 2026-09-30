import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const API_TARGET = "http://127.0.0.1:5000";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Same-origin requests in dev, matching the nginx proxy used in production
    proxy: {
      "/api": API_TARGET,
      "/uploads": API_TARGET,
    },
  },
  test: {
    globals: true,
    environment: "jsdom", // Simulates a browser-like environment for tests
    setupFiles: "./src/test/setupTests.ts", // Configure the testing setup file
    coverage: {
      all: true, // Include all files in the source directory in coverage
      // The project requires 85% coverage. Branches are reported but not enforced (MUI conditional rendering makes them noisy).
      thresholds: {
        statements: 85,
        lines: 85,
        functions: 85,
      },
      include: ["src/**/*.{ts,tsx,js,jsx}"],
      exclude: [
        "src/main.jsx", // Entry point file
        "src/test/**", // Test files and setup
        "src/**/*.test.{js,jsx,ts,tsx}",
        "src/**/*.stories.{ts,tsx}", // Storybook files, if any
        "src/**/*.mock.{ts,tsx}", // Mock files for tests
        "**/*.d.ts", // TypeScript declaration files
        "node_modules/**", // Dependencies
        "dist/**", // Build output
      ],
    },
  },
});
