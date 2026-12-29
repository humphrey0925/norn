// The `.clangd` Norn writes for an IAR project EIDE imported, without VS
// Code: `node out/test/eideClangd.js` (after `npx tsc -p ./`).
import * as assert from "assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { clangdBelow, clangdOwner, eideClangd, eideTargets, writeClangd, MARK } from "../eideClangd";

const made = fs.mkdtempSync(path.join(os.tmpdir(), "norn-eide-clangd-"));
const root = path.join(made, "Blinky");
const eide = path.join(root, "Blinky");
const put = (rel: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
};
try {
  // As EIDE imports Blinky.eww: two IAR targets, built to build/<target>.
  put("Blinky/.eide/eide.yml", "version: \"4.0\"\nname: Blinky\nvirtualFolder:\n  name: <virtual_root>\n  files: []\noutDir: build\ntargets:\n  Debug:\n    excludeList: []\n    toolchain: IAR_ARM\n    cppPreprocessAttrs:\n      defineList:\n        - USE_PWM\n  Release:\n    toolchain: IAR_ARM\n");
  assert.deepStrictEqual(eideTargets(eide), { outDir: "build", targets: [{ name: "Debug", toolchain: "IAR_ARM" }, { name: "Release", toolchain: "IAR_ARM" }] });

  // Nothing built yet: the first target's folder.
  let text = eideClangd(eide, root)!;
  assert.ok(text.startsWith(MARK));
  assert.match(text, /CompilationDatabase: "Blinky\/build\/Debug"/);
  assert.match(text, /- "-D__no_init="/);
  assert.match(text, /- "--\*"/);
  assert.match(text, /Suppress: "\*"/);

  // Release built last: its folder.
  put("Blinky/build/Debug/compile_commands.json", "[]");
  put("Blinky/build/Release/compile_commands.json", "[]");
  const old = new Date(Date.now() - 60_000);
  fs.utimesSync(path.join(eide, "build/Debug/compile_commands.json"), old, old);
  text = eideClangd(eide, root)!;
  assert.match(text, /CompilationDatabase: "Blinky\/build\/Release"/);

  // Written once; Norn's afterwards; someone else's left alone.
  assert.strictEqual(clangdOwner(root), "none");
  assert.strictEqual(writeClangd(root, text), true);
  assert.strictEqual(writeClangd(root, text), false);
  assert.strictEqual(clangdOwner(root), "norn");
  fs.writeFileSync(path.join(root, ".clangd"), "CompileFlags:\n  Add: [-DMINE]\n");
  assert.strictEqual(clangdOwner(root), "other");

  // One of Norn's between EIDE's folder and the sources' (from 0.26.0),
  // for the sources' folder further up; not someone else's, nor that one's.
  assert.deepStrictEqual(clangdBelow(eide, made), []);
  fs.writeFileSync(path.join(root, ".clangd"), text);
  assert.deepStrictEqual(clangdBelow(eide, made), [root]);
  assert.deepStrictEqual(clangdBelow(eide, root), []);

  // Not IAR (Keil's AC6): none.
  put("Blinky/.eide/eide.yml", "outDir: build\ntargets:\n  Target 1:\n    toolchain: AC6\n");
  assert.strictEqual(eideClangd(eide, root), undefined);

  // eide.json, as older EIDE projects have it.
  fs.rmSync(path.join(eide, ".eide/eide.yml"));
  put("Blinky/.eide/eide.json", JSON.stringify({ outDir: "out", targets: { App: { toolchain: "IAR_STM8" } } }));
  assert.match(eideClangd(eide, root)!, /CompilationDatabase: "Blinky\/out\/App"/);

  // No project file at all.
  fs.rmSync(path.join(eide, ".eide/eide.json"));
  assert.strictEqual(eideClangd(eide, root), undefined);
  console.log("eideClangd: all passed");
} finally {
  fs.rmSync(made, { recursive: true, force: true });
}
