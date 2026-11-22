import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { mergeUpload, packSet, unzipToSet } from "./uploadSet";

const enc = (s: string) => new TextEncoder().encode(s);
async function zipOf(files: Record<string, string>) {
  const z = new JSZip();
  for (const [n, c] of Object.entries(files)) z.file(n, c);
  return z.generateAsync({ type: "uint8array" });
}

describe("upload set", () => {
  it("a single corrected file replaces only its namesake, ignoring letter case", async () => {
    const first = await mergeUpload(new Map(), [{ name: "p.zip", data: await zipOf({ "proj/TOP.art": "old", "proj/BOTTOM.art": "b" }) }]);
    const next = await mergeUpload(first.set, [{ name: "top.ART", data: enc("new") }]);
    expect(next.set.size).toBe(2);
    expect(next.replaced).toEqual(["top.ART"]);
    expect(new TextDecoder().decode(next.set.get("top.art")!.data)).toBe("new");
  });
  it("a new ZIP replaces the whole set", async () => {
    const first = await mergeUpload(new Map(), [{ name: "a.drl", data: enc("x") }]);
    const next = await mergeUpload(first.set, [{ name: "p.zip", data: await zipOf({ "TOP.art": "t" }) }]);
    expect([...next.set.keys()]).toEqual(["top.art"]);
  });
  it("packed archive is flat and round-trips", async () => {
    const { set } = await mergeUpload(new Map(), [{ name: "DRILL.drl", data: enc("d") }, { name: "SMTOP.art", data: enc("m") }]);
    const back = await unzipToSet(await (await packSet(set)).arrayBuffer());
    expect([...back.keys()].sort()).toEqual(["drill.drl", "smtop.art"]);
  });
});
