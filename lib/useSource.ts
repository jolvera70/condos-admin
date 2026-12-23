// lib/useSource.ts — UI-CONDOMINIOS / UI-USUARIOS: una fuente de datos con estados D-6 (carga / error / 403) y
// "Reintentar" que repite solo esa fuente. Mismo patrón que `useSource` de Reportes (S9-05). Conserva lo anterior
// mientras recarga y descarta respuestas viejas. Nunca traga el error: lo deja en consola sin datos sensibles.
import { useCallback, useEffect, useRef, useState } from "react";

export type SourceFail = "error" | "forbidden";
export type Source<T> = { data: T | null; loading: boolean; error: SourceFail | null; reload: () => Promise<void> };

/** Pide `load` cuando cambia `key` (null = todavía no). */
export function useSource<T>(key: string | null, load: () => Promise<T>, label: string): Source<T> {
  const [s, setS] = useState<{ data: T | null; loading: boolean; error: SourceFail | null }>({ data: null, loading: key !== null, error: null });
  const seq = useRef(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  const run = useCallback(async () => {
    const id = ++seq.current;
    setS((p) => ({ ...p, loading: true, error: null }));
    try {
      const data = await loadRef.current();
      if (id === seq.current) setS({ data, loading: false, error: null });
    } catch (e: any) {
      console.warn(`[useSource] falló ${label}`, e?.status ?? "", e?.message ?? e);
      if (id === seq.current) setS((p) => ({ data: p.data, loading: false, error: e?.status === 403 ? "forbidden" : "error" }));
    }
  }, [label]);
  // UI-CONDOMINO: con otra `key` (otra unidad, otro condominio, otro mes) los datos anteriores ya no son de lo que se
  // pide: se descartan y se muestra la carga. "Reintentar" (reload) sí los conserva mientras recarga.
  useEffect(() => {
    if (key === null) return;
    setS({ data: null, loading: true, error: null });
    run();
  }, [key, run]);
  return { ...s, reload: run };
}
