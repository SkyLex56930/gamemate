// Run from companion. Bundle the real component and styles without starting an HTTP server.
import { build } from "vite";
import react from "@vitejs/plugin-react";
import {
  readFileSync,
  mkdtempSync,
  writeFileSync,
  rmSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

for (const file of ["Desk.tsx", "staff.css"]) {
  if (
    readFileSync("src/staff/" + file, "utf8").replaceAll("\r\n", "\n") !==
    readFileSync("../src/app/moderation/" + file, "utf8").replaceAll(
      "\r\n",
      "\n",
    )
  )
    throw Error(
      "The web and Companion moderation views have diverged: " + file,
    );
}
const result = await build({
  configFile: false,
  logLevel: "error",
  plugins: [
    react(),
    {
      name: "support-offline",
      enforce: "pre",
      resolveId(id) {
        if (id === "../lib/supabase" || id === "../src/lib/supabase")
          return "virtual:ticket-client";
      },
      load(id) {
        if (id === "virtual:ticket-client") return "export const supabase = {}";
      },
    },
  ],
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    lib: {
      entry: "tests/staff-tickets.tsx",
      formats: ["iife"],
      name: "TestStaff",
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
if (!css.includes(".md-ticket-feed") || !js)
  throw Error("Missing moderation assets");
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
    [
      "Microsoft/Edge/Application/msedge.exe",
      "Google/Chrome/Application/chrome.exe",
    ].map((file) => join(process.env[key] || "", file)),
  ),
].find((file) => file && existsSync(file));
if (!browser)
  throw Error("A Chromium browser is required for staff layout tests");
const dir = mkdtempSync(join(tmpdir(), "staff-tickets-"));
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
  if (status !== "passed")
    throw Error("Companion layout check failed: " + (status || "no result"));
  console.log(
    "Verified one active ticket per player, archived threads, concurrent requests, moderation, access, replies and layout",
  );
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
