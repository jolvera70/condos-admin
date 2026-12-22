// components/auth-media-web.tsx
import { useApp } from "@/lib/store";
import React, { useEffect, useState } from "react";
import { Platform } from "react-native";
import { createBlobCache } from "@/lib/blobCache";

// S9-02 (ARQ-57): una descarga por URL y por sesión (caché en memoria), sin escribir URLs en la consola.
const blobs = createBlobCache({
  fetchBlob: async (url, token) => {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(url, { headers, credentials: "omit" });
    if (!res.ok) throw new Error(`GET ${res.status}`);
    // usa el content-type real; evita que el blob herede "text/html"
    const ct = res.headers.get("content-type") || "application/octet-stream";
    return new Blob([await res.arrayBuffer()], { type: ct });
  },
  create: (b) => URL.createObjectURL(b),
  revoke: (u) => URL.revokeObjectURL(u),
});

export function useBlobUrlWithAuth(url?: string) {
  const token = useApp((s) => s.token);
  const [blobUrl, setBlobUrl] = useState<string>();

  useEffect(() => {
    if (Platform.OS !== "web" || !url) return;
    let alive = true;
    blobs.acquire(url, token ?? undefined).then(
      (u) => { if (alive) setBlobUrl(u); },
      (e: unknown) => {
        // sin la URL: solo el estado HTTP o el tipo de error
        console.error("useBlobUrlWithAuth error:", e instanceof Error ? e.message : "desconocido");
        if (alive) setBlobUrl(undefined);
      },
    );
    return () => {
      alive = false;
      blobs.release(url);
    };
  }, [url, token]);

  return blobUrl;
}

export function AuthImgWeb(props: { url: string; width: number; height: number; style?: React.CSSProperties }) {
  const src = useBlobUrlWithAuth(props.url);
  return (
    <img
      src={src}
      alt="adjunto"
      width={props.width}
      height={props.height}
      style={{ objectFit: "cover", borderRadius: 10, cursor: "pointer", ...(props.style || {}) }}
    />
  );
}

export function AuthVideoWeb(props: {
  url: string; width: number; height: number;
  style?: React.CSSProperties; controls?: boolean;
}) {
  const src = useBlobUrlWithAuth(props.url);

  // Detectar si el navegador puede reproducir el MIME
  const [supported, setSupported] = React.useState<boolean | null>(null);

  React.useEffect(() => {
    if (!src) { setSupported(null); return; }
    // Intento ligero: confiar en extensión/MIME de la URL original
    const guess = props.url.toLowerCase().endsWith(".mp4") ? "video/mp4" :
                  props.url.toLowerCase().endsWith(".mov") ? "video/quicktime" : "";
    const v = document.createElement("video");
    const can = guess ? v.canPlayType(guess) : v.canPlayType("video/mp4");
    setSupported(!!can); // "probably"/"maybe" -> truthy
  }, [src, props.url]);

  if (!src) return null;

  if (supported === false) {
    return (
      <div style={{ ...props.style, width: props.width, height: props.height,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    borderRadius: 10, background: "#111", color: "#fff", fontSize: 12 }}>
        Video no soportado en este navegador. Usa “Descargar”.
      </div>
    );
  }

  return (
    <video
      src={src}
      width={props.width}
      height={props.height}
      muted
      playsInline
      controls={props.controls ?? true}
      style={{ borderRadius: 10, objectFit: "cover", ...(props.style || {}) }}
    />
  );
}

export function AuthPdfIframeWeb(props: { url: string; style?: React.CSSProperties }) {
  const src = useBlobUrlWithAuth(props.url);
  return <iframe src={src} style={{ border: "none", borderRadius: 12, ...(props.style || {}) }} title="preview" />;
}

export function useTextWithAuth(url?: string) {
  const token = useApp.getState().token;
  const [text, setText] = useState<string>();

  useEffect(() => {
    if (Platform.OS !== "web" || !url) return;
    let cancelled = false;

    (async () => {
      try {
        const res = await fetch(url, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) throw new Error(`GET ${res.status}`);
        const ct = res.headers.get("content-type") || "";
        // Solo intentamos como texto si parece texto
        if (!/^text\/|csv|json|xml|plain/i.test(ct)) {
          // forzamos igualmente a texto por si el backend manda octet-stream
          const t = await res.text();
          if (!cancelled) setText(t);
          return;
        }
        const t = await res.text();
        if (!cancelled) setText(t);
      } catch (e) {
        console.error("useTextWithAuth error:", e);
        if (!cancelled) setText(undefined);
      }
    })();

    return () => { cancelled = true; };
  }, [url, token]);

  return text;
}