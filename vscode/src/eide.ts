// The folder an EIDE project's sources are in.
//
// EIDE (the Embedded IDE extension) imports an IAR or Keil project by
// making a folder of its own inside the project's (`Blinky/Blinky/`, with
// `.eide/` and a `.code-workspace`), and opening that. The sources and the
// project file stay one folder up, which `.eide/env.ini` names as
// `PROJ_DIR = ..`; the file list in `.eide/eide.yml` reaches them as
// `${PROJ_DIR}/src/main.c`. Indexing the folder VS Code opened would find
// none of them: the folder that holds them is the one to index.

import * as fs from "fs";
import * as path from "path";

/** The folder above `folder` that the EIDE project opened there keeps its
 *  sources in; undefined where `folder` is no EIDE project, or its
 *  sources are in it. */
export function eideSourceRoot(folder: string): string | undefined {
  const eide = path.join(folder, ".eide");
  if (!fs.existsSync(path.join(eide, "eide.yml")) && !fs.existsSync(path.join(eide, "eide.json"))) {
    return undefined;
  }
  let text: string;
  try {
    text = fs.readFileSync(path.join(eide, "env.ini"), "utf8");
  } catch {
    return undefined;
  }
  const line = text.split(/\r?\n/).map((l) => /^\s*PROJ_DIR\s*=\s*(.*?)\s*$/.exec(l)).find((m) => m);
  const value = line?.[1].replace(/^(["'])(.*)\1$/, "$2");
  if (!value) {
    return undefined;
  }
  const dir = path.resolve(folder, value);
  // Only a folder above this one: anything else is not where the
  // sources of the folder opened are.
  const up = path.relative(dir, folder);
  if (!up || up.startsWith("..") || path.isAbsolute(up) || !fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
    return undefined;
  }
  return dir;
}
