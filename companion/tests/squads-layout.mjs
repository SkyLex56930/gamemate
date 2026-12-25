// Run from companion. Bundle the real component and styles without starting an HTTP server.
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { mkdtempSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const listings = process.argv.includes("--listings");
const search = process.argv.includes("--search");
const result = await build({
  configFile: false,
  // WebRTC reads import.meta.env as an object. Keep all app environment values out of this offline build.
  envPrefix: "SQUAD_FIXTURE_ONLY_",
  envDir: false,
  logLevel: "error",
  plugins: [
    react(),
    {
      name: "squads-offline",
      enforce: "pre",
      resolveId(id) {
        if (id === "../lib/supabase" || id === "../src/lib/supabase") return "virtual:squad-client";
      },
      load(id) {
        if (id === "virtual:squad-client") return "export const supabase = {}";
      },
    },
  ],
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    lib: {
      entry: listings ? "tests/listings-layout.tsx" : search ? "tests/search-layout.tsx" : "tests/squads-layout.tsx",
      formats: ["iife"],
      name: "TestSquads",
    },
    write: false,
  },
});
const out = [result].flat().flatMap((r) => r.output);
const css = out
  .filter((item) => item.fileName.endsWith(".css"))
  .map((item) => item.source)
  .join("\n");
const js = out.find((item) => item.type === "chunk").code;
if (!css.includes(listings ? ".lf-dialog" : search ? ".hs-dialog" : ".sq-banner") || !js) throw Error("Missing layout styles");
if (js.includes("Variables Supabase manquantes") || js.includes(".supabase.co"))
  throw Error("The offline fixture must not load a real Supabase client");
const html =
  '<!doctype html><meta charset="utf-8"><style>' +
  css +
  '</style><body><div class="gm-shell accent-violet" style="display:block"><div class="gm-content" style="overflow:auto"><div id="panel" style="max-width:none"></div></div></div><script>' +
  js.replaceAll("</script", "<\\/script") +
  "</script>";
const browser = [
  process.env.PROFILE_BROWSER,
  ...["ProgramFiles(x86)", "ProgramFiles"].flatMap((key) =>
    ["Microsoft/Edge/Application/msedge.exe", "Google/Chrome/Application/chrome.exe"].map((file) =>
      join(process.env[key] || "", file),
    ),
  ),
].find((file) => file && existsSync(file));
if (!browser) throw Error("A Chromium browser is required for squad layout tests");
const dir = mkdtempSync(join(tmpdir(), "squads-layout-"));
try {
  const file = join(dir, "test.html");
  writeFileSync(file, html);
  const dom = execFileSync(
    browser,
    [
      "--headless",
      "--virtual-time-budget=9000",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-networking",
      "--user-data-dir=" + join(dir, "data"),
      "--window-size=1440,940",
      "--dump-dom",
      pathToFileURL(file).href,
    ],
    {
      encoding: "utf8",
      timeout: 60000,
      maxBuffer: 16000000,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const status = dom.match(/<body[^>]*data-layout="([^"]+)"/)?.[1];
  if (status !== "passed") throw Error("Companion layout check failed: " + (status || "no result"));
  console.log(
    listings ? "Verified live listings, squad permissions, scheduling, preview, publication and duplicate recovery" :
    search ? "Verified Companion search, contacts, keyboard shortcuts, game aliases and navigation" :
    "Verified all seven squad tabs at four widths, appearance preview and save, schedule, member and channel dialogs, and voice view",
  );
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
