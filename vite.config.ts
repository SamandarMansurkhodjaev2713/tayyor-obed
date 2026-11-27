import { defineConfig } from "vite";

export default defineConfig(({ isSsrBuild }) => {
  const path = (process.env.PAGES_BASE_PATH ?? "").replace(/^\/+|\/+$/g, "");
  return {
    base: path ? `/${path}/` : "/",
    server: { host: "127.0.0.1" },
    preview: { host: "127.0.0.1" },
    build: isSsrBuild ? {
      outDir: ".build",
      copyPublicDir: false,
      rollupOptions: { output: { entryFileNames: "render.mjs" } },
    } : undefined,
  };
});
