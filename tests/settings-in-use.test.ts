import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(__dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const isFile = (file: string) => existsSync(path.join(root, file)) && statSync(path.join(root, file)).isFile();

/** Pages, routes, middleware and scripts with everything they import. A file that nobody imports never runs. */
function filesThatRun(): Set<string> {
  const inside = (folder: string) => (readdirSync(path.join(root, folder), { recursive: true }) as string[])
    .map((file) => path.join(folder, file)).filter((file) => /\.(tsx?|[cm]?js)$/.test(file));
  const files = new Set(["middleware.ts", "next.config.js", "prisma/schema.prisma", ...inside("app"), ...inside("scripts")]);
  // The loop also visits the files that are added on the way.
  for (const file of files) {
    for (const [, target] of read(file).matchAll(/(?:from|import|require)\s*\(?\s*["']((?:@|\.{1,2})\/[^"']+)["']/g)) {
      const name = target.startsWith("@/") ? target.slice(2) : path.join(path.dirname(file), target);
      const found = ["", ".ts", ".tsx", ".js", "/index.ts", "/index.tsx"].map((ending) => name + ending).find(isFile);
      if (found) files.add(found);
    }
  }
  return files;
}

test("the store uses every value it asks its owner for", () => {
  const code = [...filesThatRun()].map(read).join("\n");
  const asked = [...read(".env.example").matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map((match) => match[1]);
  // next-auth reads NEXTAUTH_URL itself.
  const unused = asked.filter((name) => name !== "NEXTAUTH_URL" && !new RegExp(`process\\.env\\.${name}\\b|env\\("${name}"\\)`).test(code));
  assert.ok(asked.length > 10);
  assert.deepEqual(unused, []);
});
