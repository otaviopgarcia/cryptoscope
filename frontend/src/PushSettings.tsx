import { useEffect, useState } from "react";
const root = "https://github.com/otaviopgarcia/cryptoscope";
const supported =
  window.self === window.top &&
  typeof navigator !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window &&
  window.isSecureContext;
const ios =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const install =
  ios &&
  !matchMedia("(display-mode: standalone)").matches &&
  !(navigator as Navigator & { standalone?: boolean }).standalone;
export const worker =
  "serviceWorker" in navigator && window.isSecureContext
    ? navigator.serviceWorker
        .register("./sw.js", { scope: "./" })
        .then(() => navigator.serviceWorker.ready)
        .catch(() => null)
    : Promise.resolve(null);
navigator.serviceWorker?.addEventListener("message", (event) => {
  const base = new URL("./", location.href).href;
  if ([base + "#dolar", base + "#alertas"].includes(event.data?.navigate))
    location.href = event.data.navigate;
});
const encode = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
export default function PushSettings() {
  const [ready, setReady] = useState(false),
    [subscribed, setSub] = useState(false),
    [code, setCode] = useState(""),
    [feedback, tell] = useState(""),
    [busy, setBusy] = useState(false);
  const [radar, setRadar] = useState(true),
    [dollar, setDollar] = useState(true);
  useEffect(() => {
    if (supported && !install)
      worker
        .then(async (reg) => {
          if (!reg) throw Error();
          setSub(!!(await reg.pushManager.getSubscription()));
          setReady(true);
        })
        .catch(() =>
          tell(
            "Não foi possível iniciar o serviço. Reabra a página ou confira as permissões.",
          ),
        );
  }, []);
  useEffect(() => {
    if (!code) return;
    const clear = () => setCode("");
    const timer = window.setTimeout(clear, 300000);
    window.addEventListener("pagehide", clear);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", clear);
    };
  }, [code]);
  async function pair() {
    setBusy(true);
    tell("");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        tell(
          "Permita notificações nas configurações do navegador ou do aparelho e tente novamente.",
        );
        return;
      }
      const reg = await worker;
      if (!reg) throw Error();
      const keys = await crypto.subtle.generateKey(
        { name: "ECDSA", namedCurve: "P-256" },
        true,
        ["sign", "verify"],
      );
      const publicKey = await crypto.subtle.exportKey("raw", keys.publicKey);
      const privateKey = (await crypto.subtle.exportKey("jwk", keys.privateKey))
        .d;
      if (!privateKey) throw Error();
      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: publicKey,
      });
      const config = {
        subscription: subscription.toJSON(),
        publicKey: encode(new Uint8Array(publicKey)),
        privateKey,
        radar,
        dollar,
      };
      setCode(encode(new TextEncoder().encode(JSON.stringify(config))));
      setSub(true);
      try {
        localStorage.setItem("notify", "no");
      } catch {}
      window.dispatchEvent(new Event("pushpaired"));
    } catch {
      tell(
        "Falha no pareamento. Confira as permissões e tente de novo em um navegador com suporte a Web Push.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    setBusy(true);
    try {
      const reg = await worker;
      if (!reg) throw Error();
      const s = await reg.pushManager.getSubscription();
      if (s && !(await s.unsubscribe())) throw Error();
      setCode("");
      setSub(false);
      tell(
        "Inscrição removida. Exclua também o secret antigo no GitHub ou substitua pelo novo.",
      );
    } catch {
      tell("Não foi possível remover. Verifique a conexão e tente novamente.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel pairing">
      <h2>Notificações no celular</h2>
      <p>
        Receba avisos com o painel fechado. O pareamento é exclusivo para o
        responsável pelo repositório e conecta um aparelho por vez.
      </p>
      {window.self !== window.top ? (
        <p>Abra o CryptoScope diretamente para parear um aparelho.</p>
      ) : install ? (
        <p>
          No Safari, toque em Compartilhar e escolha Adicionar à Tela de Início.
          Abra o CryptoScope pelo ícone e volte a Alertas.
        </p>
      ) : !supported ? (
        <p>
          Web Push indisponível. Use Chrome no Android ou adicione o site à Tela
          de Início no iPhone com iOS 16.4 ou posterior.
        </p>
      ) : (
        <>
          {!subscribed ? (
            <>
              <div className="prefs">
                <label>
                  <input
                    type="checkbox"
                    checked={dollar}
                    disabled={busy}
                    onChange={(e) => setDollar(e.target.checked)}
                  />
                  Nova cotação diária do dólar
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={radar}
                    disabled={busy}
                    onChange={(e) => setRadar(e.target.checked)}
                  />
                  Sinais confirmados do radar
                </label>
              </div>
              <button
                className="action primary"
                disabled={!ready || busy || (!dollar && !radar)}
                onClick={pair}
              >
                {busy ? "Conectando…" : "Parear este aparelho"}
              </button>
              <small>
                Depois de autorizar, salve a credencial privada no GitHub para
                concluir.
              </small>
            </>
          ) : (
            <>
              {code ? (
                <>
                  <p>
                    A credencial inclui uma chave privada. Copie uma única vez
                    em até cinco minutos, antes de sair desta tela. Não envie
                    por mensagem nem coloque no código.
                  </p>
                  <button
                    className="action primary"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(code);
                        setCode("");
                        tell(
                          "Credencial copiada. Cole somente no campo Secret do GitHub e limpe a área de transferência.",
                        );
                      } catch {
                        tell(
                          "Cópia bloqueada. Autorize a área de transferência e tente novamente.",
                        );
                      }
                    }}
                  >
                    Copiar credencial privada
                  </button>
                </>
              ) : (
                <p>
                  Este navegador tem uma inscrição. Para gerar outra credencial
                  ou mudar os avisos, remova a inscrição e faça o pareamento
                  novamente.
                </p>
              )}
              <ol>
                <li>
                  Em{" "}
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={root + "/settings/secrets/actions"}
                  >
                    Secrets do GitHub
                  </a>
                  , crie ou atualize <code>CRYPTOSCOPE_PUSH</code>. Cole a
                  credencial no campo Secret e salve.
                </li>
                <li>
                  Abra{" "}
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={root + "/actions/workflows/push.yml"}
                  >
                    Testar Web Push
                  </a>{" "}
                  e escolha Run workflow na branch main. Confira se o aviso
                  chegou.
                </li>
              </ol>
              <button className="action" disabled={busy} onClick={remove}>
                Remover inscrição deste aparelho
              </button>
            </>
          )}
        </>
      )}
      {feedback && <p role="status">{feedback}</p>}
    </section>
  );
}
