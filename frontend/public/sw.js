self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("push", (event) => {
  const m = event.data?.json() ?? {};
  event.waitUntil(
    self.registration.showNotification(m.title || "CryptoScope", {
      body: m.body,
      tag: m.tag,
      icon: new URL("icon-192.png", self.registration.scope).href,
      data: { route: m.route === "dolar" ? "dolar" : "alertas" },
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const link =
        self.registration.scope +
        (event.notification.data?.route === "dolar" ? "#dolar" : "#alertas");
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const win = windows.find((w) =>
        w.url.startsWith(self.registration.scope),
      );
      if (win) {
        await win.focus();
        win.postMessage({ navigate: link });
      } else await self.clients.openWindow(link);
    })(),
  );
});
