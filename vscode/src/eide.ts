// The folder an EIDE project's sources are in.
//
// EIDE (the Embedded IDE extension) has a project in a folder with `.eide/`
// and a `.code-workspace`, and that folder is what VS Code opens. Importing
// another IDE's project does not move its sources there:
//
// - IAR: a folder of EIDE's own inside the project's (`Blinky/Blinky/`).
//   The project file stays one folder up, which `.eide/env.ini` names as
//   `PROJ_DIR = ..`; the file list in `.eide/eide.yml` reaches the sources
//   from there, as `${PROJ_DIR}/src/main.c`.
// - Keil: the project file's folder, or one the user picks; Eclipse (and
//   STM32CubeIDE): the `.cproject`'s folder. The list has paths from there,
//   as `../Core/Src/main.c`.
//
// Neither need be where the sources are. STM32CubeMX, and most projects
// built with more than one IDE, keep each IDE's files in a folder beside
// the sources (`Demo/EWARM/`, `Demo/MDK-ARM/`, `Demo/Core/`, `Demo/Drivers/`).
// Indexing the folder VS Code opened would find none of them. So: that
// folder (or the one PROJ_DIR names), or the nearest one above it that holds
// what the list names. A project with everything in its folder keeps it.

import * as fs from "fs";
import * as os from "os";
import * as path from "path";

/** Is `file` the folder `dir` or in it? */
function within(dir: string, file: string): boolean {
  const rel = path.relative(dir, file);
  return rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel);
}

/** Is there a file of a name like `name` right in `dir`? */
function holds(dir: string, name: RegExp): boolean {
  try {
    return fs.readdirSync(dir).some((n) => name.test(n));
  } catch {
    return false;
  }
}

/** A YAML scalar on a line of its own, as the `yaml` package writes one:
 *  plain, or in quotes where it has to be. */
function scalar(text: string): string {
  const t = text.trim();
  if (t.startsWith("\"") && t.endsWith("\"")) {
    try {
      return JSON.parse(t);
    } catch {
      return t.slice(1, -1);
    }
  }
  return /^'.*'$/.test(t) ? t.slice(1, -1).replace(/''/g, "'") : t;
}

/** The text of a file, without the mark some editors put first; undefined
 *  where it cannot be read. */
function read(file: string): string | undefined {
  try {
    return fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  } catch {
    return undefined;
  }
}

/** The variables `.eide/env.ini` sets for every target (what follows a
 *  `[target]` is that one's), by name in capitals: EIDE takes any case. */
function eideEnv(eide: string): Map<string, string> {
  const env = new Map<string, string>();
  for (const line of read(path.join(eide, "env.ini"))?.split(/\r?\n/) ?? []) {
    if (/^\s*\[/.test(line)) {
      break;
    }
    const m = /^\s*(\w+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m) {
      env.set(m[1].toUpperCase(), m[2].replace(/^(["'])(.*)\1$/, "$2"));
    }
  }
  return env;
}

/** The source files the project lists, and the folders it takes sources
 *  and headers from, as written: `virtualFolder`, `srcDirs`, and the
 *  `incList` of each target and of what it depends on. */
function eideListed(eide: string): { files: string[]; folders: string[] } {
  const files: string[] = [], folders: string[] = [];
  const text = read(path.join(eide, "eide.yml"));
  if (text === undefined) {
    // eide.json, as EIDE wrote it before.
    try {
      const json = JSON.parse(read(path.join(eide, "eide.json")) ?? "");
      const each = (f: any) => {
        files.push(...(f?.files ?? []).map((file: any) => file?.path));
        (f?.folders ?? []).forEach(each);
      };
      // (Version 2 had a list of folders, and the include folders with
      // what the project depends on; 3 had a target's in `custom_dep`.)
      [json.virtualFolder].flat().forEach(each);
      folders.push(...(json.srcDirs ?? []));
      const groups = [json.dependenceList ?? []].flat().flatMap((group: any) => group?.depList ?? []);
      for (const target of Object.values<any>(json.targets ?? {})) {
        groups.push(target?.cppPreprocessAttrs, target?.custom_dep);
      }
      for (const group of groups) {
        folders.push(...(group?.incList ?? []));
      }
    } catch {
      // Not to be read: what was read of it.
    }
    const written = (p: unknown): p is string => typeof p === "string";
    return { files: files.filter(written), folders: folders.filter(written) };
  }
  // Only the lists wanted: `- path:` anywhere under the top's
  // `virtualFolder:`, and the items under `srcDirs:` and under an
  // `incList:` below `targets:` or `dependenceList:`.
  let top = "", list = -1;
  for (const line of text.split(/\r?\n/)) {
    const key = /^(\w+):/.exec(line);
    if (key) {
      top = key[1];
      list = top === "srcDirs" ? 0 : -1;
      continue;
    }
    if (top === "virtualFolder") {
      const file = /^\s*(?:- )?path:\s+(.+)$/.exec(line);
      if (file) {
        files.push(scalar(file[1]));
      }
    } else if (top === "srcDirs" || top === "targets" || top === "dependenceList") {
      const indent = line.search(/\S/);
      const item = /^\s*- (.+)$/.exec(line);
      if (list >= 0 && item && indent >= list) {
        folders.push(scalar(item[1]));
      } else if (indent >= 0) {
        list = /^\s*incList:\s*$/.test(line) ? indent : -1;
      }
    }
  }
  return { files, folders };
}

/** Keil's own folders, and the packs it keeps: EIDE lists the headers of
 *  the packs a project uses, by a path from the project's folder where they
 *  are on the same disk. (A project kept in there is not told from them.) */
const KEIL = /[\\/](?:keil[^\\/]*[\\/](?:arm|c51|c166|c251|uv\d)|arm[\\/]packs?)(?:[\\/]|$)/i;

/** What `written` in the project's file list names, from the folder EIDE
 *  has the project in; undefined where it is not the project's own: under
 *  a variable EIDE keeps elsewhere (`${ToolchainRoot}`), or a library's, by
 *  an absolute path or in Keil's folders. */
function eidePath(folder: string, env: Map<string, string>, written: string): string | undefined {
  const variable = /\$\{(\w+)\}|\$\((\w+)\)/g;
  // (As Windows writes it, in projects of older versions.)
  let file = written.replace(/\\/g, "/");
  for (let i = 0; i < 3; i++) {
    file = file.replace(variable, (all, a, b) => env.get((a ?? b).toUpperCase()) ?? all);
  }
  const absolute = path.isAbsolute(file) && !(path.isAbsolute(env.get("PROJ_DIR") ?? "") && /^\$[{(]\w+[)}]/.test(written));
  const at = path.resolve(folder, file);
  return absolute || file.search(variable) >= 0 || (KEIL.test(at) && !KEIL.test(folder)) ? undefined : at;
}

/** The folder above `folder` that the EIDE project opened there keeps its
 *  sources in; undefined where `folder` is no EIDE project, or its
 *  sources are in it. */
export function eideSourceRoot(folder: string): string | undefined {
  const eide = path.join(folder, ".eide");
  if (!fs.existsSync(path.join(eide, "eide.yml")) && !fs.existsSync(path.join(eide, "eide.json"))) {
    return undefined;
  }
  const env = eideEnv(eide);
  // (From `folder` up, for its own names' case: Windows takes any.)
  let root = path.resolve(folder, path.relative(folder, path.resolve(folder, env.get("PROJ_DIR") || ".")));
  // Only a folder this one is in, with IAR's project still there: anything
  // else is not where the sources of the folder opened are. (Where that was
  // copied or cloned without the rest, what is above it is not this
  // project's. What the list names there counts below all the same.)
  if (!within(root, folder) || !holds(root, /\.ew[pw]$/i)) {
    root = folder;
  }
  const { files, folders } = eideListed(eide);
  for (const written of [...files, ...folders]) {
    const at = eidePath(folder, env, written);
    // (An include folder this one is in says nothing: it is always there,
    // and what is taken from it is not told.)
    if (at === undefined || within(root, at) || within(at, folder)) {
      continue;
    }
    let up = root;
    while (!within(up, at) && path.dirname(up) !== up) {
      up = path.dirname(up);
    }
    // Never the whole disk or the home folder for one file, nor for one
    // that is not there (a path left from where the project was copied from).
    if (path.dirname(up) !== up && !within(up, os.homedir()) && fs.existsSync(at)) {
      root = up;
    }
  }
  return path.relative(root, folder) ? root : undefined;
}

/** The folders under `root` that the EIDE project opened at `folder` is
 *  made of: those of the files it lists, its include folders, and its
 *  project file's. None that is in another; relative to `root`, with `/`. */
export function eideFolders(folder: string, root: string): string[] {
  const eide = path.join(folder, ".eide");
  const env = eideEnv(eide);
  const { files, folders } = eideListed(eide);
  const at = (written: string) => eidePath(folder, env, written);
  const all = new Set<string>();
  for (const dir of [at(env.has("PROJ_DIR") ? "${PROJ_DIR}" : "."), ...folders.map(at), ...files.map((f) => at(f)).map((f) => f && path.dirname(f))]) {
    if (dir !== undefined && !all.has(dir) && within(root, dir) && fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
      all.add(dir);
    }
  }
  const dirs = [...new Set([...all].map((dir) => onDisk(root, path.relative(root, dir))))];
  return dirs.filter((d) => !dirs.some((o) => o !== d && (o === "" || d.startsWith(o + "/")))).map((d) => d || ".").sort();
}

/** The project file EIDE imported the project at `folder` from, relative
 *  to `root` with `/`: IAR's, by the name `.eide/env.ini` has; Keil's, by the
 *  project's; Eclipse's `.cproject`. Undefined where it is not there (a Keil
 *  project EIDE was told to keep in another folder, one made in EIDE). */
export function eideProjectFile(folder: string, root: string): string | undefined {
  const eide = path.join(folder, ".eide");
  const env = eideEnv(eide);
  const iar = env.get("PROJ_NAME");
  const name = eideName(eide);
  const keil = (name ? [`${name}.uvprojx`, `${name}.uvproj`] : []).map((f) => path.join(folder, f)), eclipse = path.join(folder, ".cproject");
  // (With both there, as RT-Thread's boards have: the one of its compiler.)
  const gcc = /\btoolchain"?:\s*"?(?:\w+_)?GCC\b/.test(read(path.join(eide, "eide.yml")) ?? read(path.join(eide, "eide.json")) ?? "");
  const files = [iar && eidePath(folder, env, `\${PROJ_DIR}/${iar}.ewp`), ...(gcc ? [eclipse, ...keil] : [...keil, eclipse])];
  const file = files.find((f) => f && within(root, f) && fs.existsSync(f));
  return file && onDisk(root, path.relative(root, file));
}

/** The project's name, as `eide.yml` (or `eide.json`) has it. */
function eideName(eide: string): string | undefined {
  const text = read(path.join(eide, "eide.yml"));
  if (text !== undefined) {
    const name = /^name:[ \t]+(.+?)\r?$/m.exec(text);
    return name ? scalar(name[1]) : undefined;
  }
  try {
    const name = JSON.parse(read(path.join(eide, "eide.json")) ?? "").name;
    return typeof name === "string" ? name : undefined;
  } catch {
    return undefined;
  }
}

/** The first configuration in a project file, by the name it has there. */
function firstConfiguration(file: string): string | undefined {
  const text = read(file) ?? "";
  const name = /\.ewp$/i.test(file) ? /<configuration>\s*<name>([^<]*)</ : /\.uvprojx?$/i.test(file) ? /<TargetName>([^<]*)</ : /<configuration\s[^>]*?\bname="([^"]*)"/;
  return name.exec(text)?.[1].trim() || undefined;
}

/** `rel` under `root` as the disk has its names, with `/`: Windows finds
 *  `..\\core\\src` where the folder is `Core/Src`, but the index's paths,
 *  and the scope's rules on them, are as the disk has them. */
function onDisk(root: string, rel: string): string {
  let at = root;
  const parts: string[] = [];
  for (const part of rel.split(path.sep).filter((p) => p)) {
    let names: string[] = [];
    try {
      names = fs.readdirSync(at);
    } catch {
      // As written, then.
    }
    const name = names.includes(part) ? part : names.find((n) => n.toLowerCase() === part.toLowerCase()) ?? part;
    parts.push(name);
    at = path.join(at, name);
  }
  return parts.join("/");
}

/** `.norn/config.json`, as far as it is read here. */
type Config = {
  include?: string[];
  exclude?: string[];
  configurations?: Record<string, { conditionFiles?: string[]; notBuilt?: string[]; includeFirst?: string[] }>;
  activeConfiguration?: string | null;
};

/** The conditions given by hand where Norn indexed the EIDE project opened
 *  at `folder` before, that folder or one below `root` (up to 0.26.0), for
 *  `root`'s `.norn/config.json`: their files are named from there. Which
 *  folders were indexed is not taken over: there are others now. */
export function eideCarried(folder: string, root: string): Config {
  for (let dir = folder; dir !== root && dir !== path.dirname(dir); dir = path.dirname(dir)) {
    let config: Config;
    try {
      config = JSON.parse(read(path.join(dir, ".norn", "config.json")) ?? "");
    } catch {
      continue;
    }
    const sets = Object.entries(config?.configurations ?? {});
    if (sets.length) {
      const from = (list?: string[]) => list && list.map((f) => (path.isAbsolute(f) ? f : path.posix.join(path.relative(root, dir).split(path.sep).join("/"), f.replace(/\\/g, "/"))));
      const moved = sets.map(([name, set]) => {
        const lists = { conditionFiles: from(set.conditionFiles), notBuilt: from(set.notBuilt), includeFirst: from(set.includeFirst) };
        return [name, { ...set, ...Object.fromEntries(Object.entries(lists).filter(([, l]) => l)) }];
      });
      return { configurations: Object.fromEntries(moved), activeConfiguration: config.activeConfiguration ?? null };
    }
  }
  return {};
}

/** The conditions of the EIDE project's own configuration, the first in
 *  the project file it was imported from: the name Norn gives such a build
 *  configuration, and the entry that follows it. The tree above may have
 *  other projects' (each example of an STM32Cube package its own), and
 *  other IDEs' of this one. */
function eideConditions(folder: string, root: string): { name: string; entry: string } | undefined {
  const file = eideProjectFile(folder, root), target = file && firstConfiguration(path.join(root, file));
  if (!file || !target) {
    return undefined;
  }
  const dir = path.posix.dirname(file);
  // (An entry with no name follows the first too; a `/` in one cannot be written.)
  return { name: dir === "." ? target : `${target} (${dir})`, entry: /[\\/]/.test(target) ? file : `${file}#${target}` };
}

/** `config` for the EIDE project opened at `folder`: indexed the folders
 *  of `include` (all, for none), under its own conditions; whatever else
 *  is in it kept. */
export function eideConfig(folder: string, root: string, config: Config, include: string[], conditions = true): Config {
  const own = conditions ? eideConditions(folder, root) : undefined;
  const set = own && { configurations: { ...config.configurations, [own.name]: config.configurations?.[own.name] ?? { conditionFiles: [own.entry] } }, activeConfiguration: own.name };
  return { ...config, include, exclude: [], ...set };
}

/** Is `config`, at the `root` of the EIDE project opened at `folder`, set
 *  up for another project there: the conditions in force are of a project
 *  file that is not this one's? (Which folders are indexed does not tell:
 *  leaving some of one's own out is a choice.) */
export function eideOthers(folder: string, root: string, config: Config): boolean {
  const own = eideProjectFile(folder, root);
  const active = config.activeConfiguration ? config.configurations?.[config.activeConfiguration]?.conditionFiles ?? [] : [];
  const files = active.map((f) => f.replace(/#[^#]*$/, "")).filter((f) => /\.(?:ewp|uvprojx?|cproject)$/i.test(f));
  return !!own && files.length > 0 && !files.includes(own);
}
