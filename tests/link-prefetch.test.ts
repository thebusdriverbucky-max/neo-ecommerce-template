import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { moduleLoader } from "./helpers/load-module";

const root = path.resolve(__dirname, "..");
const WRAPPER = "components/ui/Link.tsx";

function sourceFiles(directory: string): string[] {
  return readdirSync(path.join(root, directory), { withFileTypes: true }).flatMap((entry) => {
    const relative = `${directory}/${entry.name}`;
    if (entry.isDirectory()) return sourceFiles(relative);
    return /\.tsx?$/.test(entry.name) ? [relative] : [];
  });
}

test("links are not prefetched unless a link asks for it", () => {
  const seen: Array<Record<string, unknown>> = [];
  const NextLink = (props: Record<string, unknown>) => {
    seen.push(props);
    return null;
  };
  const Link = moduleLoader({ "next/link": { __esModule: true, default: NextLink } })(WRAPPER).default;
  renderToStaticMarkup(React.createElement(Link, { href: "/products" }));
  renderToStaticMarkup(React.createElement(Link, { href: "/products", prefetch: true }));
  assert.deepEqual(seen.map((props) => props.prefetch), [false, true]);
});

test("pages and components use the shared link", () => {
  // Every page is rendered per request, so a prefetch costs a server call and
  // returns nothing. One home page view used to trigger 23 of them.
  const direct = [...sourceFiles("app"), ...sourceFiles("components")]
    .filter((file) => file !== WRAPPER && /from\s+["']next\/link["']/.test(readFileSync(path.join(root, file), "utf8")));
  assert.deepEqual(direct, []);
});
