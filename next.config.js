// File: next.config.js

const { PHASE_PRODUCTION_BUILD } = require("next/constants");

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: {
    // Netlify sets NETLIFY only while building, but lib/request-identity.ts
    // needs to recognise it while serving visitors.
    BUILD_PLATFORM: process.env.NETLIFY === "true" ? "netlify" : "",
  },
  // JSDOM reads assets relative to its installed files. Externalize the
  // whole sanitizer so nested JSDOM versions are not bundled into .next.
  serverExternalPackages: ["isomorphic-dompurify"],
  // Next.js switches this off when there is a webpack function; it saves memory.
  experimental: { webpackBuildWorker: true },
  webpack: (config) => {
    config.module.rules.push({
      test: /react-dom-client\.(production|development)\.js$/,
      loader: require.resolve("./scripts/react-hydration-fix.cjs"),
    });
    return config;
  },
  // The same for `npm run dev`, which uses Turbopack.
  turbopack: {
    // Otherwise Next.js looks for lock files and takes the topmost folder with one, for example your home folder.
    root: __dirname,
    rules: {
      "react-dom-client.development.js": {
        loaders: [require.resolve("./scripts/react-hydration-fix.cjs")],
      },
    },
  },
  images: {
    // Hosts served through the built-in image optimizer (also read by
    // lib/image-hosts.ts). Images from any other HTTPS host still work:
    // StoreImage loads them directly (unoptimized), so /_next/image never
    // becomes an open proxy for arbitrary URLs. To optimize another host,
    // add it to lib/image-hosts.json and restart the server.
    remotePatterns: require("./lib/image-hosts.json"),
  },
  headers: async () => {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
};

module.exports = (phase) => {
  if (phase === PHASE_PRODUCTION_BUILD) {
    // The build downloads the Inter font from Google. Node.js gives up on an
    // address after 250 ms: too short while the bundler keeps the process busy,
    // and then the whole build fails.
    require("node:net").setDefaultAutoSelectFamilyAttemptTimeout(5_000);
  }
  return nextConfig;
};
