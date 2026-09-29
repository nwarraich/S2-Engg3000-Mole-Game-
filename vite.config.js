import { defineConfig } from "vite";
import { resolve } from "path";
import { fileURLToPath } from "url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

// Multi-page setup so `npm run build`/`npm run preview` bundle BOTH the
// game (index.html) and the standalone sensor monitor (monitor.html), not
// just index.html. `npm run dev` already serves any root .html file with no
// config needed - this only matters for the production build step.
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        monitor: resolve(__dirname, "monitor.html"),
      },
    },
  },
});