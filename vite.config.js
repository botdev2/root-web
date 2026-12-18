import https from "node:https";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Pin the store IP so a filtered DNS answer for sslip.io cannot break local /v1.
const hamrinAgent = new https.Agent({
  servername: "ollama1.57.129.151.80.sslip.io",
  lookup: (_hostname, options, callback) => {
    const done = typeof options === "function" ? options : callback;
    if (options && typeof options === "object" && options.all) {
      done(null, [{ address: "57.129.151.80", family: 4 }]);
      return;
    }
    done(null, "57.129.151.80", 4);
  },
});

function contentSecurityPolicy(dev) {
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    dev ? "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'" : "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' https: wss: http://127.0.0.1:* http://localhost:* ws://127.0.0.1:* ws://localhost:*",
    "frame-src 'self' https:",
    "worker-src 'self' blob:",
    "form-action 'self'",
  ].join("; ");
}

function securityHeaders(dev) {
  return {
    "Content-Security-Policy": contentSecurityPolicy(dev),
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  };
}

function cspMetaPlugin() {
  const policy = contentSecurityPolicy(false);
  return {
    name: "root-csp-meta",
    apply: "build",
    transformIndexHtml(html) {
      const tag = `    <meta http-equiv="Content-Security-Policy" content="${policy}" />`;
      return html.replace("<head>", `<head>\n${tag}`);
    },
  };
}

export default defineConfig({
  appType: "spa",
  plugins: [react(), tailwindcss(), cspMetaPlugin()],
  server: {
    port: 5174,
    strictPort: true,
    headers: securityHeaders(true),
    proxy: {
      "/v1": {
        target: "https://ollama1.57.129.151.80.sslip.io",
        changeOrigin: true,
        secure: true,
        agent: hamrinAgent,
      },
      "/mail": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/mail/, ""),
      },
    },
  },
  preview: {
    host: true,
    port: 3000,
    allowedHosts: true,
    headers: securityHeaders(false),
  },
});
