import { type ReactNode, useEffect, useState } from "react";
import QRCode from "qrcode";
import { api, type Info } from "../api";

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="row spread"><h2>{title}</h2><button className="btn ghost sm" onClick={onClose} aria-label="Cerrar">✕</button></div>
        {children}
      </div>
    </div>
  );
}

export function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3C9 3 3.4 8.6 3.4 15.5c0 2.3.6 4.4 1.7 6.3L3 29l7.4-2c1.8 1 3.800 1.500 5.600 1.500 6.900 0 12.600-5.600 12.600-12.500S22.900 3 16 3zm0 22.900c-1.800 0-3.600-.5-5.100-1.400l-.4-.2-4.400 1.200 1.200-4.300-.3-.4a10.400 10.400 0 1 1 9 5.100zm5.700-7.800c-.3-.2-1.900-.9-2.200-1s-.5-.2-.7.200-.8 1-1 1.200-.4.200-.7.100a8.500 8.500 0 0 1-4.200-3.700c-.3-.6.3-.5.900-1.700.1-.2 0-.4 0-.5l-1-2.300c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.5.100-.8.400s-1 1-1 2.500 1.100 2.900 1.200 3.100c.2.200 2.100 3.300 5.200 4.600 1.900.8 2.700.9 3.600.7.600-.1 1.900-.8 2.200-1.600s.3-1.400.2-1.600-.3-.2-.6-.4z"/></svg>
  );
}

/** Código QR con el logo al centro; permite descargar PNG y SVG. */
export function QrCode({ text, size = 240, label }: { text: string; size?: number; label?: string }) {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!canvas) return;
    QRCode.toCanvas(canvas, text, { width: size, margin: 1, errorCorrectionLevel: "H", color: { dark: "#7d3a52", light: "#ffffff" } }).then(() => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const img = new Image();
      img.onload = () => {
        const s = canvas.width * 0.22, x = (canvas.width - s) / 2;
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(canvas.width / 2, canvas.height / 2, s * 0.62, 0, Math.PI * 2); ctx.fill();
        ctx.drawImage(img, x, x, s, s);
      };
      img.src = "/logo.svg";
    });
  }, [canvas, text, size]);
  const slug = (label ?? "qr").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const download = (href: string, ext: string) => { const a = document.createElement("a"); a.href = href; a.download = `${slug}.${ext}`; a.click(); };
  return (
    <div className="stack">
      <div className="qr-box"><canvas ref={setCanvas} aria-label={`Código QR: ${label ?? text}`} /></div>
      <div className="row no-print">
        <button className="btn sm" onClick={() => canvas && download(canvas.toDataURL("image/png"), "png")}>Descargar PNG</button>
        <button className="btn sm ghost" onClick={async () => {
          const svg = await QRCode.toString(text, { type: "svg", margin: 1, errorCorrectionLevel: "H", color: { dark: "#7d3a52", light: "#ffffff" } });
          download(URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })), "svg");
        }}>Descargar SVG</button>
      </div>
    </div>
  );
}

export function useInfo() {
  const [info, setInfo] = useState<Info | null>(null);
  useEffect(() => { api<Info>("/api/public/info").then(setInfo).catch(() => {}); }, []);
  return info;
}

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    fn().then((d) => live && (setData(d), setError(""))).catch((e) => live && setError(e.message));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { data, error, reload: () => setTick((t) => t + 1) };
}
