import { copyFile, mkdir, readdir, writeFile, access } from "node:fs/promises";
import { createHash } from "node:crypto";

const wasm = "node_modules/@mediapipe/tasks-vision/wasm";
await mkdir("public/wasm", { recursive: true });
for (const name of await readdir(wasm)) {
  if (name.startsWith("vision_wasm"))
    await copyFile(wasm + "/" + name, "public/wasm/" + name);
}

// See README for model credits and non-commercial terms.
const base =
  "https://raw.githubusercontent.com/met4citizen/TalkingHead/7dfb8c08d76ade04d399c9f93347d606cfa426f1/avatars/";
for (const [name, file, hash] of [
  [
    "maya",
    "brunette.glb",
    "8864c504b5c11daa2f0037afffdc0815bb0fa2e6062e37a584746116a3c2f538",
  ],
  [
    "leo",
    "avatarsdk.glb",
    "193c07c351f1f94b12b499ece3f8813432dbe902afe0b5dd6957e788a9a36605",
  ],
]) {
  const path = "public/" + name + ".glb";
  if (
    await access(path).then(
      () => true,
      () => false,
    )
  )
    continue;
  try {
    console.log("Preparing " + name + " avatar…");
    const response = await fetch(base + file, {
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) throw Error("HTTP " + response.status);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (createHash("sha256").update(bytes).digest("hex") !== hash)
      throw Error("Unexpected asset checksum");
    await writeFile(path, bytes, { flag: "wx" });
  } catch (error) {
    console.warn(
      name + " unavailable; using voice mode. Restart to retry.",
      error.message,
    );
  }
}
