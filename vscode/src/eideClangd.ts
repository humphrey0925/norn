// A `.clangd` for an IAR project EIDE imported (#11).
//
// EIDE writes a `.clangd` of its own that points clangd at the
// `compile_commands.json` it builds, but writes it in the folder it made
// for the project (`Blinky/Blinky/`), and clangd reads a `.clangd` only
// from the folders above the file it opens: the sources, one folder up in
// `Blinky/src/`, never get it, and clangd finds no compile command for
// them, whichever folder VS Code opened. Even with one, clangd is no IAR
// compiler: the command's IAR options (`--cpu`, `-On`, `-e`) and IAR's
// extended keywords (`__no_init`, `__ramfunc`, `int x @ 0x20000000;`) are
// errors to it. EIDE quiets clangd so for Keil's AC5 and for SDCC, not for
// IAR.
//
// So a `.clangd` in the folder the sources are in, for clangd to find:
// the compilation database EIDE built, the IAR options left out of its
// commands, IAR's keywords defined away so that declarations still parse,
// and its diagnostics, which an IAR project cannot pass, kept back. Norn
// keeps the file in step while its first line is Norn's, and leaves any
// other `.clangd` alone.

import * as fs from "fs";
import * as path from "path";

/** The first line of a `.clangd` that Norn wrote and keeps in step. */
export const MARK = "# Written by Norn for the EIDE project";

/** IAR's extended keywords (ARM and STM8): nothing to clang. */
const KEYWORDS = [
  "__no_init", "__ramfunc", "__root", "__weak", "__packed", "__intrinsic", "__noreturn",
  "__interrupt", "__irq", "__fiq", "__swi", "__nested", "__task", "__monitor", "__stackless",
  "__arm", "__thumb", "__big_endian", "__little_endian", "__no_alloc", "__no_alloc16",
  "__ro_placement", "__cmse_nonsecure_entry", "__cmse_nonsecure_call",
  "__near", "__far", "__huge", "__tiny", "__eeprom",
];

/** IAR compiler options clang does not take (each value after one is left
 *  as an extra input file, which clangd drops itself). */
const REMOVE = ["--*", "-e", "-O*", "-l*", "-r", "-S", "-s+", "-s-", "-w+", "-w-", "-n", "-f"];

/** The project's targets and where EIDE builds them, from `.eide/eide.yml`
 *  (or `eide.json`): its `outDir` and the names and toolchains under
 *  `targets`. */
export function eideTargets(eideFolder: string): { outDir: string; targets: { name: string; toolchain?: string }[] } | undefined {
  const dir = path.join(eideFolder, ".eide");
  try {
    const json = JSON.parse(fs.readFileSync(path.join(dir, "eide.json"), "utf8"));
    const targets = Object.entries(json.targets ?? {}).map(([name, t]: [string, any]) => ({ name, toolchain: typeof t?.toolchain === "string" ? t.toolchain : undefined }));
    return { outDir: typeof json.outDir === "string" ? json.outDir : "build", targets };
  } catch {
    // eide.yml, then.
  }
  let text: string;
  try {
    text = fs.readFileSync(path.join(dir, "eide.yml"), "utf8");
  } catch {
    return undefined;
  }
  const unquote = (s: string) => s.trim().replace(/^(["'])(.*)\1$/, "$2");
  let outDir = "build";
  const targets: { name: string; toolchain?: string }[] = [];
  // Only the few keys wanted, by their indent: `targets:` at the top, a
  // target's name two spaces in, its `toolchain:` four.
  let inTargets = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\S/.test(line)) {
      const top = /^(\w+):\s*(.*?)\s*$/.exec(line);
      inTargets = top?.[1] === "targets";
      if (top?.[1] === "outDir" && top[2]) {
        outDir = unquote(top[2]);
      }
      continue;
    }
    if (!inTargets) {
      continue;
    }
    const target = /^ {2}([^\s#][^:]*):\s*$/.exec(line);
    if (target) {
      targets.push({ name: unquote(target[1]) });
      continue;
    }
    const toolchain = /^ {4}toolchain:\s*(.*?)\s*$/.exec(line);
    if (toolchain && targets.length) {
      targets[targets.length - 1].toolchain = unquote(toolchain[1]);
    }
  }
  return { outDir, targets };
}

/** The `.clangd` for the EIDE project in `eideFolder`, whose sources are in
 *  `sourceRoot` above it; undefined where it builds with no IAR toolchain.
 *  Its compilation database is the build folder of the target built last
 *  (EIDE keeps which target is chosen to itself), else of the first. */
export function eideClangd(eideFolder: string, sourceRoot: string): string | undefined {
  const project = eideTargets(eideFolder);
  const iar = project?.targets.filter((t) => t.toolchain?.startsWith("IAR_"));
  if (!project || !iar?.length) {
    return undefined;
  }
  const built = (t: { name: string }) => fs.statSync(path.join(eideFolder, project.outDir, t.name, "compile_commands.json"), { throwIfNoEntry: false })?.mtimeMs ?? -1;
  const target = iar.reduce((a, b) => (built(b) > built(a) ? b : a));
  const database = path.relative(sourceRoot, path.join(eideFolder, project.outDir, target.name)).split(path.sep).join("/");
  const q = (s: string) => JSON.stringify(s);
  const folder = path.relative(sourceRoot, eideFolder).split(path.sep).join("/");
  return [
    `${MARK} in ${folder}/ (${target.toolchain}, target ${target.name}).`,
    "# Norn rewrites this file while it starts with the line above; delete that line to keep your own changes.",
    "CompileFlags:",
    `  CompilationDatabase: ${q(database)}`,
    "  Remove:",
    ...REMOVE.map((f) => `    - ${q(f)}`),
    "  Add:",
    ...KEYWORDS.map((k) => `    - ${q(`-D${k}=`)}`),
    "Diagnostics:",
    `  Suppress: ${q("*")}`,
    "",
  ].join("\n");
}

/** Whose the `.clangd` in `folder` is: none there, Norn's, or someone else's. */
export function clangdOwner(folder: string): "none" | "norn" | "other" {
  let text: string;
  try {
    text = fs.readFileSync(path.join(folder, ".clangd"), "utf8");
  } catch {
    return "none";
  }
  return text.startsWith(MARK) ? "norn" : "other";
}

/** The folders below `sourceRoot`, down to EIDE's, that have a `.clangd` of
 *  Norn's: 0.26.0 wrote it beside the project file, which need not be the
 *  sources' folder. clangd takes it over the one above for what is in that
 *  folder, so it is kept in step too. */
export function clangdBelow(eideFolder: string, sourceRoot: string): string[] {
  const found: string[] = [];
  for (let dir = path.dirname(eideFolder); dir !== sourceRoot && dir !== path.dirname(dir); dir = path.dirname(dir)) {
    if (clangdOwner(dir) === "norn") {
      found.push(dir);
    }
  }
  return found;
}

/** Write `text` as `folder`'s `.clangd` unless it is that already: whether it wrote. */
export function writeClangd(folder: string, text: string): boolean {
  const file = path.join(folder, ".clangd");
  try {
    if (fs.readFileSync(file, "utf8") === text) {
      return false;
    }
  } catch {
    // Not there yet.
  }
  fs.writeFileSync(file, text);
  return true;
}
