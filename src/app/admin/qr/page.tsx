"use client";

import QRCodeSVG from "react-qr-code";
import { useRef, useState } from "react";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

// URLs que se graban en los stickers NFC. Apuntan a Tangible, no a Google ni a
// nada externo: así el destino se puede cambiar sin volver a grabar el sticker.
// Nunca llevan datos de ninguna clienta: un sticker en el mostrador lo lee
// cualquiera que pase.
const REVIEW_TAG_URL = `${APP_URL}/review`;
const REWARDS_TAG_URL = `${APP_URL}/rewards`;

export default function QRPage() {
  const qrRef = useRef<HTMLDivElement>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const copyTagUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl(null), 2000);
    } catch {
      // Clipboard bloqueado (contexto no seguro): la URL está visible y se
      // puede seleccionar a mano, así que no hace falta molestar con un error.
    }
  };

  const downloadQR = () => {
    const svg = qrRef.current?.querySelector("svg");
    if (!svg) return;

    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const img = new Image();

    canvas.width = 400;
    canvas.height = 400;

    img.onload = () => {
      if (!ctx) return;
      ctx.fillStyle = "#FDFCF8";
      ctx.fillRect(0, 0, 400, 400);
      ctx.drawImage(img, 0, 0, 400, 400);
      const link = document.createElement("a");
      link.download = "tangible-qr.png";
      link.href = canvas.toDataURL("image/png");
      link.click();
    };

    img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svgData)));
  };

    return (
      <main className="mx-auto max-w-[760px] px-4 pt-1.5 pb-10 lg:mx-0 lg:max-w-[1100px] lg:px-7">
        <div className="max-w-sm lg:max-w-5xl mx-auto relative z-10">

        <header className="mb-8">
          <h1 className="ui-ptitle mt-1.5">
            qr de tarjeta
          </h1>
          <p className="ui-eyebrow">
              Para imprimir en el local
            </p>
        </header>

        <div className="lg:grid lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:items-start lg:gap-10">
        <div>
        {/* QR Card */}
        <div className="ui-ticket p-8 hand-drawn text-center mb-6">
          
          <p className="text-[13px] font-semibold text-salon-gray lowercase mb-6">
            Escanea para agendar
          </p>

          <div ref={qrRef} className="flex justify-center mb-6">
            <div className="ui-ticket p-4">
              <QRCodeSVG
                value={APP_URL}
                size={200}
                fgColor="#3E311D"
                bgColor="#FDFCF8"
                level="H"
              />
            </div>
          </div>

          <h2 className="font-title text-2xl font-semibold text-salon-brown lowercase mb-1">
            TANGIBLE
          </h2>
          <p className="text-xs text-salon-terracotta font-medium lowercase">
            Nails & Art Studio
          </p>
        </div>

        {/* Instrucciones */}
        <div className="bg-salon-blush/30 border-[1.5px] border-salon-pink/60 rounded-2xl p-5 hand-drawn mb-6">
          <p className="text-[13px] font-semibold text-salon-brown lowercase mb-3">
            Cómo usarlo
          </p>
          <div className="space-y-2 text-[13px] text-salon-gray">
            <p>1. Descarga la imagen con el botón de abajo</p>
            <p>2. Imprímela en tamaño carta o media carta</p>
            <p>3. Colócala en el mostrador, espejo o mesa</p>
            <p>4. Las clientas escanean y agendan directo</p>
          </div>
        </div>

        <button
          onClick={downloadQR}
          className="ui-btn ui-btn-block"
        >
          Descargar QR
        </button>

        </div>

        {/* STICKER NFC — Reseñas de Google */}
        <section className="mt-10 lg:mt-0">
          <h2 className="ui-sec mb-3">sticker nfc</h2>

          <div className="ui-ticket p-6 mb-4">
            <p className="text-xs font-semibold text-salon-lavender lowercase mb-1">
              Sticker 1
            </p>
            <p className="text-sm font-semibold text-salon-brown lowercase mb-1">
              Reseñas de Google
            </p>
            <p className="text-[13px] text-salon-gray mb-5 leading-relaxed">
              La clienta acerca su teléfono al sticker y se abre directo la ventana para
              dejar la reseña.
            </p>

            <p className="text-xs font-semibold text-salon-gray lowercase mb-2">
              URL a grabar en el sticker
            </p>
            <div className="flex items-center gap-2 mb-3">
              <code className="flex-1 min-w-0 truncate bg-salon-bg border-[1.5px] border-salon-olive/20 rounded-xl px-3 py-2.5 text-[13px] text-salon-brown font-medium">
                {REVIEW_TAG_URL}
              </code>
              <button
                onClick={() => copyTagUrl(REVIEW_TAG_URL)}
                className="ui-btn ui-btn-small shrink-0"
              >
                {copiedUrl === REVIEW_TAG_URL ? "Copiado" : "Copiar"}
              </button>
            </div>

            <a
              href="/review"
              target="_blank"
              rel="noopener noreferrer"
              className="ui-btn ui-btn-soft ui-btn-small block text-center ui-btn-block"
            >
              Probar el enlace →
            </a>
          </div>

          {/* Sticker 2 — tarjeta de recompensas */}
          <div className="ui-ticket p-6">
            <p className="text-xs font-semibold text-salon-terracotta lowercase mb-1">
              Sticker 2
            </p>
            <p className="text-sm font-semibold text-salon-brown lowercase mb-1">
              Tarjeta de sellos
            </p>
            <p className="text-[13px] text-salon-gray mb-5 leading-relaxed">
              Abre su tarjeta de recompensas. El sticker no guarda ningún dato de la
              clienta: solo abre la página, y ahí se identifica su propio teléfono.
            </p>

            <p className="text-xs font-semibold text-salon-gray lowercase mb-2">
              URL a grabar en el sticker
            </p>
            <div className="flex items-center gap-2 mb-3">
              <code className="flex-1 min-w-0 truncate bg-salon-bg border-[1.5px] border-salon-olive/20 rounded-xl px-3 py-2.5 text-[13px] text-salon-brown font-medium">
                {REWARDS_TAG_URL}
              </code>
              <button
                onClick={() => copyTagUrl(REWARDS_TAG_URL)}
                className="ui-btn ui-btn-small shrink-0"
              >
                {copiedUrl === REWARDS_TAG_URL ? "Copiado" : "Copiar"}
              </button>
            </div>

            <a
              href="/rewards"
              target="_blank"
              rel="noopener noreferrer"
              className="ui-btn ui-btn-soft ui-btn-small block text-center ui-btn-block"
            >
              Probar el enlace →
            </a>
          </div>

          {/* Instrucciones comunes a los dos stickers */}
          <div className="ui-ticket p-6 mt-4">
            <p className="text-xs font-semibold text-salon-gray lowercase mb-2">
              Cómo grabarlo
            </p>
            <div className="space-y-2 text-[13px] text-salon-gray leading-relaxed">
              <p>1. Instala la app <span className="font-medium text-salon-brown">NFC Tools</span> (gratis, iPhone y Android)</p>
              <p>2. Escribir → Añadir un registro → <span className="font-medium text-salon-brown">URL</span> → pega la URL del sticker que estés grabando</p>
              <p>3. Acerca el sticker al teléfono y mantenlo quieto hasta que confirme</p>
              <p>4. Pruébalo con un iPhone y con un Android antes de pegarlo</p>
              <p>5. Protégelo con contraseña (Otros → Definir contraseña). <span className="font-medium text-salon-terracotta">No uses el bloqueo permanente</span>: no tiene vuelta atrás</p>
            </div>

            <div className="mt-5 pt-5 border-t border-salon-gray/15 space-y-2 text-[13px] text-salon-gray leading-relaxed">
              <p>
                <span className="font-medium text-salon-brown">Stickers:</span> NTAG215 de 25–30 mm,
                en PET o epoxi (aguantan acetona y lavado). Compra al menos 6.
              </p>
              <p>
                <span className="font-medium text-salon-terracotta">Sobre metal o espejo</span> un
                sticker normal no funciona: necesitas stickers &quot;on-metal&quot;.
              </p>
            </div>
          </div>
        </section>
        </div>

      </div>
    </main>
  );
}