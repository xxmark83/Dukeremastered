export function inspectGrp(data: Uint8Array) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength),
    d = new TextDecoder("ascii");
  if (data.length < 16 || d.decode(data.subarray(0, 12)) !== "KenSilverman")
    throw Error("Choose a Duke Nukem 3D GRP archive.");
  const count = view.getUint32(12, true),
    files = new Map<string, { offset: number; length: number }>();
  let offset = 16 + count * 16;
  if (offset > data.length) throw Error("The GRP directory is incomplete.");
  for (let i = 0; i < count; i++) {
    const p = 16 + i * 16,
      name = d
        .decode(data.subarray(p, p + 12))
        .replace(/\0.*$/, "")
        .toUpperCase(),
      length = view.getUint32(p + 12, true);
    if (length > data.length - offset)
      throw Error("The GRP file is truncated.");
    files.set(name, { offset, length });
    offset += length;
  }
  if (!files.has("GAME.CON") || !files.has("E1L1.MAP"))
    throw Error("This archive does not contain the original campaign.");
  return [...files.keys()]
    .filter((k) => /^E1L\d+\.MAP$/.test(k))
    .sort((a, b) => parseInt(a.slice(3)) - parseInt(b.slice(3)));
}
export async function localData<T>(
  key: string,
  value?: T,
): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("duke-local", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("files");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result,
        t = db.transaction(
          "files",
          value === undefined ? "readonly" : "readwrite",
        ),
        s = t.objectStore("files"),
        r = value === undefined ? s.get(key) : s.put(value, key);
      t.oncomplete = () => {
        db.close();
        resolve(value === undefined ? r.result : value);
      };
      t.onerror = () => {
        db.close();
        reject(t.error);
      };
    };
  });
}
