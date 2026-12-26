import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { cleanPageHtml } from "../lib/page-html";

const require = createRequire(import.meta.url);

test("page texts keep their formatting", () => {
  for (const text of [
    "First line\nSecond line\n\n  indented, 5 € and Παράδοση 🚚",
    '<h2 id="returns">Returns</h2>\n<ul>\n<li>30 days</li>\n</ul><ol start="3"><li>three</li></ol>',
    '<p style="text-align:center" class="lead"><strong>Bold</strong> <em>italic</em> <del>€10</del></p>',
    '<a href="https://example.com/a?b=1&amp;c=2" target="_blank" rel="noopener">site</a> <a href="mailto:a@b.com">mail</a> <a href="/shipping">shipping</a> <a href="#returns">up</a>',
    '<table><tbody><tr><th scope="col">Zone</th><td colspan="2">Cyprus</td></tr></tbody></table>',
    '<details open><summary>Question?</summary><p>Answer</p></details>',
    '<img src="https://example.com/a.jpg" alt="Shop" width="600" height="400" loading="lazy" />',
    '<video src="https://example.com/a.mp4" controls width="600"></video>',
  ]) assert.equal(cleanPageHtml(text).replace(/=""/g, ""), text);
  assert.equal(cleanPageHtml('5 > 3 & "so" <3'), '5 &gt; 3 &amp; "so" &lt;3');
});

test("page texts lose everything that can run code or restyle the store", () => {
  for (const attack of [
    "<script>alert(1)</script>",
    "<style>body{display:none}</style>",
    '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
    "<svg><script>alert(1)</script></svg>",
    '<object data="javascript:alert(1)"></object>',
    '<base href="http://evil.example/">',
    '<meta http-equiv="refresh" content="0;url=javascript:alert(1)">',
  ]) assert.equal(cleanPageHtml(`before ${attack}after`), "before after", attack);
  // Look at the result as a browser does: code that is only text is harmless.
  const { JSDOM } = require("jsdom");
  for (const attack of [
    "<img src=x onerror=alert(1)>",
    '<p onclick="alert(1)">x</p>',
    "<details open ontoggle=alert(1)>x</details>",
    '<a href="javascript:alert(1)">x</a>',
    '<a href="java\tscript:alert(1)">x</a>',
    '<a href=" &#106;avascript:alert(1)">x</a>',
    '<a href="data:text/html,<script>alert(1)</script>">x</a>',
    '<noscript><p title="</noscript><img src=x onerror=alert(1)>">',
    '<svg></p><style><a id="</style><img src=x onerror=alert(1)>">',
    '<form action="javascript:alert(1)"><button formaction="javascript:alert(1)">x</button></form>',
  ]) {
    const elements: Element[] = [...new JSDOM(cleanPageHtml(attack)).window.document.body.querySelectorAll("*")];
    const active = elements.filter((element) => /^(script|style|svg|form|button)$/.test(element.localName)
      || [...element.attributes].some(({ name, value }) => name.startsWith("on") || /^\W*(java\s*script|data):/i.test(value)));
    assert.equal(active.length, 0, attack);
  }
});

// Vercel switches off require() of ES modules. A package that is left out of the
// bundle and needs it works everywhere else, and there its pages answer 500.
test("packages left out of the bundle load on Vercel", () => {
  const external: string[] = require("../next.config.js")(PHASE_PRODUCTION_BUILD).serverExternalPackages ?? [];
  assert.ok(!external.includes("sanitize-html"), "sanitize-html needs an ES module, leave it in the bundle");
  for (const name of external) {
    const { status, stderr } = spawnSync(process.execPath, ["--no-experimental-require-module", "-e", `require("${name}")`], {
      cwd: new URL("..", import.meta.url), env: { ...process.env, NODE_OPTIONS: "" }, encoding: "utf8",
    });
    assert.equal(status, 0, `${name}: ${stderr.match(/ERR_\w+/)?.[0] ?? stderr.slice(0, 300)}`);
  }
});
