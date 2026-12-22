// S9-02 (ARQ-57): caché de blobs protegidos — una descarga por URL, se vacía al cambiar la sesión, no revoca en uso.
import { createBlobCache } from "../blobCache";

function setup(max = 80) {
  const fetched: string[] = [];
  const revoked: string[] = [];
  let n = 0;
  let fail = false;
  const cache = createBlobCache(
    {
      fetchBlob: async (url) => {
        fetched.push(url);
        if (fail) throw new Error("GET 403");
        return { size: 1 } as unknown as Blob;
      },
      create: () => `blob:${++n}`,
      revoke: (u) => revoked.push(u),
    },
    max,
  );
  return { cache, fetched, revoked, setFail: (v: boolean) => (fail = v) };
}

describe("blobCache", () => {
  it("descarga una sola vez la misma URL aunque se pida varias veces a la vez", async () => {
    const { cache, fetched } = setup();
    const [a, b] = await Promise.all([cache.acquire("/f/1", "tok"), cache.acquire("/f/1", "tok")]);
    expect(a).toBe(b);
    cache.release("/f/1");
    cache.release("/f/1");
    expect(await cache.acquire("/f/1", "tok")).toBe(a); // re-montaje: sin nueva petición
    expect(fetched).toEqual(["/f/1"]);
  });

  it("al cambiar el token se vacía y se vuelve a descargar", async () => {
    const { cache, fetched, revoked } = setup();
    const a = await cache.acquire("/f/1", "tok-1");
    cache.release("/f/1");
    const b = await cache.acquire("/f/1", "tok-2");
    expect(b).not.toBe(a);
    expect(revoked).toContain(a);
    expect(fetched).toEqual(["/f/1", "/f/1"]);
  });

  it("un error no se guarda: el siguiente intento vuelve a pedir", async () => {
    const { cache, fetched, setFail } = setup();
    setFail(true);
    await expect(cache.acquire("/f/x", "tok")).rejects.toThrow("GET 403");
    setFail(false);
    await expect(cache.acquire("/f/x", "tok")).resolves.toMatch(/^blob:/);
    expect(fetched).toEqual(["/f/x", "/f/x"]);
  });

  it("con el tope, desaloja lo más viejo que nadie usa y nunca un blob en uso", async () => {
    const { cache, revoked } = setup(2);
    const a = await cache.acquire("/f/a", "tok"); // en uso (sin release)
    const b = await cache.acquire("/f/b", "tok");
    cache.release("/f/b");
    await cache.acquire("/f/c", "tok");
    expect(revoked).toEqual([b]);
    expect(revoked).not.toContain(a);
    expect(cache.size()).toBe(2);
  });
});
