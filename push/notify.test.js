import { test } from "node:test";
import assert from "node:assert/strict";
import { webcrypto, createECDH, randomBytes } from "node:crypto";
import webpush from "web-push";
import { messages, prepare } from "./notify.js";
test("duas fontes, preferências, repetição e expiração", () => {
  const before = { updated: 100, usd: [[10, 5.2]] };
  const after = {
    updated: 200,
    events: [{ symbol: "btc", score: 85, time: 190 }],
    usd: [[120, 5.1234]],
  };
  const prefs = { dollar: true, radar: true };
  assert.deepEqual(
    messages(before, after, prefs, 200).map((m) => m.route),
    ["dolar", "alertas"],
  );
  assert.match(messages(before, after, prefs, 200)[0].body, /5,1234/);
  assert.equal(messages(after, after, prefs, 300).length, 0);
  assert.equal(messages(before, after, { radar: true }, 2000000).length, 0);
  assert.equal(messages(before, after, { dollar: true }, 200).length, 1);
  assert.throws(() =>
    prepare({ subscription: { endpoint: "https://example.org/test" } }),
  );
});
test("assina e cifra com chaves WebCrypto, sem enviar", async () => {
  const keys = await webcrypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const privateKey = (await webcrypto.subtle.exportKey("jwk", keys.privateKey))
    .d;
  const publicKey = Buffer.from(
    await webcrypto.subtle.exportKey("raw", keys.publicKey),
  ).toString("base64url");
  const receiver = createECDH("prime256v1");
  const subscription = {
    endpoint: "https://fcm.googleapis.com/fcm/send/test",
    keys: {
      p256dh: receiver.generateKeys().toString("base64url"),
      auth: randomBytes(16).toString("base64url"),
    },
  };
  const options = prepare({ publicKey, privateKey, subscription });
  const request = webpush.generateRequestDetails(
    subscription,
    "mensagem de teste",
    options,
  );
  assert.match(request.headers.Authorization, /^vapid /);
  assert.equal(request.headers["Content-Encoding"], "aes128gcm");
  assert.ok(!request.body.includes("mensagem de teste"));
});
