import JSZip from "jszip";

/** One file of the student's working set, keyed by its base name (case-insensitive). */
export type SetFile = { name: string; data: Uint8Array };
export type UploadSet = Map<string, SetFile>;

const key = (n: string) => n.toLowerCase();
const base = (n: string) => n.split(/[\\/]/).pop() ?? n;
const junk = (n: string) => n.startsWith("__MACOSX") || base(n).startsWith(".") || base(n) === "Thumbs.db";

/** Flattens a ZIP into base-named files (folders inside the archive are ignored). */
export async function unzipToSet(data: Blob | ArrayBuffer | Uint8Array): Promise<UploadSet> {
  const zip = await JSZip.loadAsync(data);
  const out: UploadSet = new Map();
  for (const f of Object.values(zip.files)) {
    if (f.dir || junk(f.name)) continue;
    const name = base(f.name);
    out.set(key(name), { name, data: await f.async("uint8array") });
  }
  return out;
}

/**
 * Combines a new upload with the previous working set.
 * - one or more ZIPs → they replace the whole set (a complete new version);
 * - loose files → each replaces the file with the same name (any letter case), others are kept.
 */
export async function mergeUpload(prev: UploadSet, files: { name: string; data: Uint8Array }[]): Promise<{ set: UploadSet; replaced: string[]; added: string[]; fullArchive: boolean }> {
  const zips = files.filter((f) => /\.zip$/i.test(f.name));
  const loose = files.filter((f) => !/\.zip$/i.test(f.name) && !junk(f.name));
  const set: UploadSet = zips.length ? new Map() : new Map(prev);
  for (const z of zips) for (const [k, v] of await unzipToSet(z.data)) set.set(k, v);
  const replaced: string[] = [];
  const added: string[] = [];
  for (const f of loose) {
    const name = base(f.name);
    (set.has(key(name)) ? replaced : added).push(name);
    set.set(key(name), { name, data: f.data });
  }
  return { set, replaced, added, fullArchive: zips.length > 0 };
}

/** Packs the working set into a flat, deterministic ZIP (sorted names, fixed dates → stable SHA-256). */
export async function packSet(set: UploadSet): Promise<Blob> {
  const zip = new JSZip();
  const fixed = new Date(Date.UTC(2000, 0, 1));
  for (const f of [...set.values()].sort((a, b) => a.name.localeCompare(b.name))) zip.file(f.name, f.data, { date: fixed });
  return zip.generateAsync({ type: "blob", compression: "DEFLATE", mimeType: "application/zip" });
}
