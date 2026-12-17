import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import webpush from "web-push";

export function messages(before, after, prefs, now = Date.now()) {
  const result = [];
  const fx = after.usd?.at(-1);
  if (prefs.dollar && fx && fx[0] > (before.usd?.at(-1)?.[0] || 0)) {
    const price = fx[1].toLocaleString("pt-BR", {
      minimumFractionDigits: 4,
      maximumFractionDigits: 4,
    });
    const day = new Date(fx[0]).toLocaleDateString("pt-BR", {
      timeZone: "America/Sao_Paulo",
    });
    result.push({
      title: "Dólar · USD/BRL",
      body: "Venda em " + day + " pelo BCB · R$ " + price,
      route: "dolar",
      tag: "usd-" + fx[0],
    });
  }
  const fresh = (after.events || []).filter(
    (e) => e.time > before.updated && now - e.time < 1800000,
  );
  if (prefs.radar && fresh.length) {
    const text = fresh
      .slice(0, 4)
      .map((e) => e.symbol.toUpperCase() + " " + e.score + "/100")
      .join(" · ");
    result.push({
      title: "CryptoScope · Radar",
      body: text + (fresh.length > 4 ? " e mais " + (fresh.length - 4) : ""),
      route: "alertas",
      tag: "radar-" + fresh[0].time,
    });
  }
  return result;
}

export function prepare(config) {
  const { subscription, publicKey, privateKey } = config;
  const target = new URL(subscription.endpoint);
  if (
    typeof subscription.endpoint !== "string" ||
    subscription.endpoint.length > 4096 ||
    target.href !== subscription.endpoint ||
    target.hash ||
    target.pathname === "/" ||
    target.protocol !== "https:" ||
    target.port ||
    target.username ||
    target.password ||
    !/^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/.test(
      target.hostname,
    )
  ) {
    throw new Error("Provedor de push incompatível");
  }
  return {
    TTL: 1800,
    timeout: 15000,
    vapidDetails: {
      subject: "https://otaviopgarcia.github.io/cryptoscope/",
      publicKey,
      privateKey,
    },
  };
}

async function run() {
  const config = JSON.parse(
    Buffer.from(process.env.CRYPTOSCOPE_PUSH.trim(), "base64url").toString(),
  );
  const test = process.argv[2] === "test";
  const options = prepare(config);
  const read = (path) => JSON.parse(readFileSync(path, "utf8"));
  const pending = test
    ? [
        {
          title: "CryptoScope",
          body: "Seu celular está conectado aos alertas.",
          route: "alertas",
          tag: "test",
        },
      ]
    : messages(read(process.argv[2]), read(process.argv[3]), config);
  for (const message of pending) {
    await webpush.sendNotification(
      config.subscription,
      JSON.stringify(message),
      options,
    );
  }
  console.log("Notificações aceitas pelo serviço de push:", pending.length);
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (!process.env.CRYPTOSCOPE_PUSH) {
    if (process.argv[2] === "test") {
      console.error("Configure CRYPTOSCOPE_PUSH nos secrets do repositório.");
      process.exitCode = 1;
    }
  } else
    run().catch((e) => {
      console.error(
        "Falha no envio. Confira o pareamento e a validade da inscrição.",
        Number(e.statusCode) || "",
      );
      process.exitCode = 1;
    });
}
