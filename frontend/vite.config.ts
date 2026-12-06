import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/** Long-lived vendor chunks: app deploys change only the app chunk, so browsers keep these cached. */
const VENDOR_CHUNKS: Array<[name: string, test: RegExp]> = [
  ["react", /node_modules[\\/](react|react-dom|scheduler)[\\/]/],
  ["charts", /node_modules[\\/](recharts|d3-[^\\/]+|victory-vendor|internmap|decimal\.js-light)[\\/]/],
  ["query", /node_modules[\\/]@tanstack[\\/]/],
];

export default defineConfig({
  plugins: [react()],
  build: {
    target: "es2022",
    rolldownOptions: {
      output: {
        advancedChunks: {
          groups: VENDOR_CHUNKS.map(([name, test]) => ({ name, test })),
        },
      },
    },
  },
});
