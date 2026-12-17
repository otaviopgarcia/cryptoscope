import { createHash } from "node:crypto";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { url } from "./src/market";

export default defineConfig({
  base: "./",
  plugins: [
    viteSingleFile(),
    {
      name: "cryptoscope-csp",
      enforce: "post",
      generateBundle: {
        order: "post",
        handler(_, bundle) {
          const page = bundle["index.html"];
          if (page?.type !== "asset" || typeof page.source !== "string")
            throw Error("HTML ausente");
          const scripts = [
            ...page.source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi),
          ];
          if (scripts.length !== 1 || !scripts[0][1])
            throw Error("Esperado um único script incorporado");
          const hash = createHash("sha256")
            .update(scripts[0][1].replace(/\r\n?/g, "\n"))
            .digest("base64");
          const policy = [
            "default-src 'none'",
            "base-uri 'none'",
            "form-action 'none'",
            `script-src 'sha256-${hash}'`,
            "style-src 'unsafe-inline'",
            "worker-src 'self'",
            "manifest-src 'self'",
            "font-src data:",
            "img-src 'self' https://coin-images.coingecko.com/coins/images/",
            `connect-src ${url}`,
          ].join("; ");
          page.source = page.source.replace(
            /<meta charset="UTF-8"\s*\/?>/i,
            (charset) =>
              charset +
              `\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
          );
          if (!page.source.includes(policy)) throw Error("CSP ausente");
        },
      },
    },
  ],
});
