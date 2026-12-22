// lib/blobCache.ts — S9-02 (ARQ-57): caché en memoria de archivos protegidos (blob: URLs) por key.
// Evita volver a pedir a /files la misma foto en cada montaje (galería, visor, reporte). Una entrada por URL:
// las peticiones simultáneas de la misma URL comparten una sola descarga. Se vacía al cambiar el token
// (otra sesión nunca reutiliza blobs de la anterior) y solo revoca un blob cuando nadie lo usa.
// Nunca escribe URLs ni keys en la consola.

export type BlobCacheDeps = {
  fetchBlob: (url: string, token?: string) => Promise<Blob>;
  create: (b: Blob) => string;
  revoke: (u: string) => void;
};

type Entry = { promise: Promise<string>; url?: string; refs: number };

export function createBlobCache(deps: BlobCacheDeps, max = 80) {
  const entries = new Map<string, Entry>();
  let owner: string | undefined;

  function evict() {
    if (entries.size <= max) return;
    for (const [k, e] of entries) {
      if (entries.size <= max) break;
      if (e.refs === 0 && e.url) {
        deps.revoke(e.url);
        entries.delete(k);
      }
    }
  }

  function clear() {
    for (const e of entries.values()) if (e.url && e.refs === 0) deps.revoke(e.url);
    entries.clear();
  }

  /** Reserva el blob de `url` (lo descarga una vez). Llamar `release(url)` al dejar de usarlo. */
  function acquire(url: string, token?: string): Promise<string> {
    if (token !== owner) {
      clear();
      owner = token;
    }
    const hit = entries.get(url);
    if (hit) {
      hit.refs += 1;
      entries.delete(url); // reinsertar = más reciente (LRU)
      entries.set(url, hit);
      return hit.promise;
    }
    const entry: Entry = { refs: 1, promise: Promise.resolve("") };
    entry.promise = deps.fetchBlob(url, token).then(
      (blob) => {
        const u = deps.create(blob);
        if (entries.get(url) === entry) entry.url = u;
        else deps.revoke(u); // se vació mientras descargaba (cambio de sesión)
        evict();
        return u;
      },
      (err) => {
        if (entries.get(url) === entry) entries.delete(url); // permite reintentar
        throw err;
      },
    );
    entries.set(url, entry);
    return entry.promise;
  }

  function release(url: string) {
    const e = entries.get(url);
    if (!e) return;
    e.refs = Math.max(0, e.refs - 1);
    evict();
  }

  return { acquire, release, clear, size: () => entries.size };
}
