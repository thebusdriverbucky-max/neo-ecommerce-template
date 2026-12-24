import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

const require = createRequire(import.meta.url);

/** The React inside Next.js as the browser gets it: after the loaders in next.config.js. */
function browserReact(mode: string) {
  const file = require.resolve(`next/dist/compiled/react-dom/cjs/react-dom-client.${mode}.js`);
  const { webpack, turbopack } = require("../next.config.js")(PHASE_PRODUCTION_BUILD);
  // The store is built with webpack, `npm run dev` uses Turbopack.
  const loaders: string[] = mode === "development" && require("../package.json").scripts.dev.includes("--turbopack")
    ? turbopack?.rules?.[path.basename(file)]?.loaders ?? []
    : (webpack?.({ module: { rules: [] } }).module.rules ?? [])
      .filter((rule: any) => rule.test.test(file)).map((rule: any) => rule.loader);
  const source = loaders.reduce((code, loader) => require(loader)(code), readFileSync(file, "utf8"));
  const loaded: any = new Module(file);
  loaded.paths = (Module as any)._nodeModulePaths(path.dirname(file));
  loaded._compile(source, file);
  return loaded.exports;
}

for (const mode of ["production", "development"]) {
  test(`a page that arrives while React attaches to the HTML around it is not drawn again (${mode})`, async (t) => {
    const { JSDOM } = require("jsdom");
    const html = "<div><nav>Menu</nav><main><p>Page</p></main><footer>Contacts</footer></div>";
    const dom = new JSDOM(`<div id="root">${html}</div>`);
    const before = { window: globalThis.window, document: globalThis.document };
    Object.assign(globalThis, { window: dom.window, document: dom.window.document });
    t.after(() => { Object.assign(globalThis, before); dom.window.close(); });

    const React = require("next/dist/compiled/react");
    const { hydrateRoot } = browserReact(mode);
    // The page is ready right after React asked for it: in the pause between two slices of its work.
    const page = React.lazy(() => new Promise((resolve) => {
      queueMicrotask(() => resolve({ default: React.createElement("p", null, "Page") }));
    }));
    const root = dom.window.document.getElementById("root");
    const paragraph = root.querySelector("p");
    const errors: string[] = [];
    React.startTransition(() => {
      hydrateRoot(root, React.createElement("div", null,
        React.createElement("nav", null, "Menu"),
        React.createElement("main", null, page),
        React.createElement("footer", null, "Contacts"),
      ), { onRecoverableError: (error: Error) => errors.push(error.message) });
    });
    await new Promise((resolve) => setTimeout(resolve, 200));

    assert.deepEqual(errors, []);
    assert.equal(root.innerHTML, html);
    assert.equal(root.querySelector("p"), paragraph, "the element sent by the server stays on the page");
  });
}
