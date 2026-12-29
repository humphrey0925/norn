// The folder indexed for a project EIDE imported, without VS Code:
// `node out/test/eideRoot.js` (after `npx tsc -p ./`).
import * as assert from "assert";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { eideCarried, eideConfig, eideFolders, eideOthers, eideProjectFile, eideSourceRoot } from "../eide";

const made = fs.mkdtempSync(path.join(os.tmpdir(), "norn-eide-root-"));
const put = (rel: string, text = "") => {
  fs.mkdirSync(path.dirname(path.join(made, rel)), { recursive: true });
  fs.writeFileSync(path.join(made, rel), text);
};
/** A project EIDE has in `folder` (as `yaml.stringify` writes it, with
 *  EIDE's options), the files and include folders it lists. */
const project = (folder: string, dir: string | undefined, files: string[], incList: string[] = []) => {
  const list = (key: string, items: string[]) => (items.length ? `      ${key}:\n${items.map((i) => `        - ${i}\n`).join("")}` : `      ${key}: []\n`);
  put(`${folder}/.eide/eide.yml`, "version: \"4.0\"\nname: Demo\ntype: ARM\nsrcDirs: []\nvirtualFolder:\n  name: <virtual_root>\n  files: []\n  folders:\n    - name: App\n      files:\n"
    + files.map((f) => `        - path: ${f}\n`).join("") + "      folders: []\noutDir: build\ntargets:\n  Debug:\n    excludeList: []\n    toolchain: IAR_ARM\n    cppPreprocessAttrs:\n"
    + list("defineList", ["USE_PWM"]) + list("incList", incList) + "      libList: []\n      name: default\n");
  put(`${folder}/.eide/env.ini`, `####\n#   project environment variables\n####\n\nPROJ_NAME = Demo\n${dir === undefined ? "" : `PROJ_DIR = ${dir}\n`}`);
};
const root = (folder: string) => {
  const found = eideSourceRoot(path.join(made, folder));
  return found === undefined ? undefined : path.relative(made, found).split(path.sep).join("/");
};
try {
  // The sources beside or below the project file: its folder.
  put("a/src/main.c");
  put("a/Demo.ewp");
  project("a/Demo", "..", ["${PROJ_DIR}/src/main.c"], ["${PROJ_DIR}/inc"]);
  assert.strictEqual(root("a/Demo"), "a");

  // The project file in a folder beside the sources (STM32CubeMX): the
  // folder that holds both.
  put("b/Core/Src/main.c");
  put("b/Drivers/HAL/Src/hal.c");
  put("b/EWARM/startup.s");
  project("b/EWARM/Demo", "..", ["${PROJ_DIR}/startup.s", "${PROJ_DIR}/../Core/Src/main.c", "${PROJ_DIR}/../Drivers/HAL/Src/hal.c"]);
  assert.strictEqual(root("b/EWARM/Demo"), "b");

  // The paths as EIDE writes those of files added in it, and quoted.
  project("b/EWARM/Demo", "..", ["../../Core/Src/main.c"]);
  assert.strictEqual(root("b/EWARM/Demo"), "b");
  project("b/EWARM/Demo", "..", ["\"${PROJ_DIR}/../Core/Src/main.c\""]);
  assert.strictEqual(root("b/EWARM/Demo"), "b");

  // Only the headers beside it.
  fs.mkdirSync(path.join(made, "b/Core/Inc"));
  project("b/EWARM/Demo", "..", ["${PROJ_DIR}/startup.s"], ["${PROJ_DIR}", "${PROJ_DIR}/../Core/Inc"]);
  assert.strictEqual(root("b/EWARM/Demo"), "b");

  // A workspace whose project is in a folder of its own: EIDE makes none.
  project("b/EWARM", ".", ["${PROJ_DIR}/../Core/Src/main.c"]);
  assert.strictEqual(root("b/EWARM"), "b");
  project("b/EWARM", ".", ["${PROJ_DIR}/startup.s"]);
  assert.strictEqual(root("b/EWARM"), undefined);

  // The folder EIDE made, copied or cloned without the project it was
  // imported from: what is above it is not of this project.
  put("alone/other/main.c");
  put("alone/Demo/src/main.c");
  project("alone/Demo", "..", ["${PROJ_DIR}/../src/main.c", "src/main.c"], ["${PROJ_DIR}", "${PROJ_DIR}/../inc", "../../.."]);
  assert.strictEqual(root("alone/Demo"), undefined);
  put("alone/Demo.ewp");
  assert.strictEqual(root("alone/Demo"), "alone");

  // As EIDE wrote it in versions 2 (a list of folders, `\\`, the include
  // folders with what the project depends on) and 3 (in `custom_dep`).
  put("v2/Core/Src/main.c");
  put("v2/Core/Inc/main.h");
  put("v2/MDK-ARM/Demo.uvprojx");
  const old = (json: unknown) => put("v2/MDK-ARM/.eide/eide.json", JSON.stringify(json));
  const packs = ".\\..\\..\\..\\Keil_v5\\ARM\\ARMCC\\include";
  put("Keil_v5/ARM/ARMCC/include/stdio.h");
  const v2 = path.join(made, "v2/MDK-ARM");
  old({ name: "Demo", version: "2.0", srcDirs: [".\\.eide\\deps"], virtualFolder: [{ name: "App", files: [{ path: ".\\..\\Core\\Src\\main.c" }], folders: [] }], dependenceList: [{ groupName: "custom", depList: [{ name: "default", incList: [".\\..\\Core\\Inc", packs] }] }], targets: { Demo: {} } });
  assert.strictEqual(root("v2/MDK-ARM"), "v2");
  assert.deepStrictEqual(eideFolders(v2, path.join(made, "v2")), ["Core/Inc", "Core/Src", "MDK-ARM"]);
  old({ name: "Demo", version: "3.5", srcDirs: [], virtualFolder: { name: "<virtual_root>", files: [], folders: [{ name: "App", files: [{ path: "../Core/Src/main.c" }], folders: [] }] }, dependenceList: [], targets: { Demo: { custom_dep: { name: "default", incList: ["../Core/Inc"] } } } });
  assert.deepStrictEqual(eideFolders(v2, path.join(made, "v2")), ["Core/Inc", "Core/Src", "MDK-ARM"]);

  // Eclipse's project and Keil's in one folder: the one of its compiler.
  put("v2/MDK-ARM/.cproject");
  assert.strictEqual(eideProjectFile(v2, path.join(made, "v2")), "MDK-ARM/Demo.uvprojx");
  put("v2/MDK-ARM/.eide/eide.yml", "name: Demo\nvirtualFolder:\n  files: []\ndependenceList:\n  - groupName: custom\n    depList:\n      - name: default\n        incList:\n          - ../Core/Inc\n        libList: []\ntargets:\n  Demo:\n    toolchain: GCC\n");
  assert.strictEqual(eideProjectFile(v2, path.join(made, "v2")), "MDK-ARM/.cproject");
  assert.deepStrictEqual(eideFolders(v2, path.join(made, "v2")), ["Core/Inc", "MDK-ARM"]);

  // Two folders down, two up.
  put("c/Core/main.c");
  project("c/ide/iar/Demo", "..", ["${PROJ_DIR}/../../Core/main.c"]);
  assert.strictEqual(root("c/ide/iar/Demo"), "c");

  // Not for a file that is not there, a toolchain's, or an absolute path.
  put("elsewhere/x.c");
  project("a/Demo", "..", ["${PROJ_DIR}/src/main.c", "${PROJ_DIR}/../../../gone/x.c", "${ToolchainRoot}/../x.c", path.join(made, "elsewhere/x.c")]);
  assert.strictEqual(root("a/Demo"), "a");

  // Not up to the home folder, nor the whole disk.
  const home = process.platform === "win32" ? "USERPROFILE" : "HOME";
  const was = process.env[home];
  process.env[home] = made;
  project("a/Demo", "..", ["${PROJ_DIR}/../elsewhere/x.c"]);
  assert.strictEqual(root("a/Demo"), "a");
  process.env[home] = path.join(made, "b");
  assert.strictEqual(root("a/Demo"), "a");
  if (was === undefined) {
    delete process.env[home];
  } else {
    process.env[home] = was;
  }
  assert.strictEqual(root("a/Demo"), "");
  const top = path.parse(made).root;
  const file = fs.readdirSync(top, { withFileTypes: true }).find((e) => !made.startsWith(path.join(top, e.name)));
  if (file) {
    project("a/Demo", "..", [path.relative(path.join(made, "a/Demo"), path.join(top, file.name)).split(path.sep).join("/")]);
    assert.strictEqual(root("a/Demo"), "a");
  }

  // eide.json, as older EIDE projects have it.
  fs.rmSync(path.join(made, "b/EWARM/Demo/.eide/eide.yml"));
  put("b/EWARM/Demo/.eide/eide.json", JSON.stringify({ virtualFolder: { files: [], folders: [{ name: "App", files: [{ path: "${PROJ_DIR}/../Core/Src/main.c" }], folders: [] }] } }));
  assert.strictEqual(root("b/EWARM/Demo"), "b");

  // How the files may be written: CRLF and a mark first, quotes, `$(...)`
  // and another case for a variable, a variable of the user's in terms of
  // PROJ_DIR, spaces and Chinese in the names; one target's variables are
  // not the project's.
  put("控制 板/應用 層/主 程式.c");
  put("控制 板/it's/x.c");
  put("控制 板/EWARM/Demo/.eide/env.ini", "\uFEFFPROJ_NAME = Demo\r\n  proj_dir=\"..\"\r\nTOP = ${PROJ_DIR}/..\r\n[Debug]\r\nPROJ_DIR = nowhere\r\n");
  for (const file of ["\"${PROJ_DIR}/../應用 層/主 程式.c\"", "'${PROJ_DIR}/../it''s/x.c'", "$(proj_dir)/../應用 層/主 程式.c", "${TOP}/應用 層/主 程式.c", "\"\\u002e./../應用 層/主 程式.c\""]) {
    put("控制 板/EWARM/Demo/.eide/eide.yml", `\uFEFFversion: "4.0"\r\nvirtualFolder:\r\n  name: <virtual_root>\r\n  files:\r\n    - path: ${file}\r\n  folders: []\r\n`);
    assert.strictEqual(root("控制 板/EWARM/Demo"), "控制 板", file);
  }

  // Folders EIDE takes every file of.
  put("d/EWARM/Demo/.eide/eide.yml", "srcDirs:\n  - ../../lib\nvirtualFolder:\n  name: <virtual_root>\n  files: []\n  folders: []\n");
  put("d/EWARM/Demo/.eide/env.ini", "PROJ_DIR = ..\n");
  put("d/EWARM/Demo.ewp");
  assert.strictEqual(root("d/EWARM/Demo"), "d/EWARM");
  put("d/lib/x.c");
  assert.strictEqual(root("d/EWARM/Demo"), "d");

  // Files that say nothing, or are broken: as before.
  put("a/Demo/.eide/eide.yml", "");
  assert.strictEqual(root("a/Demo"), "a");
  put("a/Demo/.eide/eide.yml", "virtualFolder: [\n  - path:\n\t: :\n");
  assert.strictEqual(root("a/Demo"), "a");
  put("a/Demo/.eide/env.ini", "PROJ_DIR =\n");
  assert.strictEqual(root("a/Demo"), undefined);
  put("a/Demo/.eide/env.ini", "PROJ_DIR = ../../elsewhere\n");
  assert.strictEqual(root("a/Demo"), undefined);

  // An example in a package of many: the folders it is made of, and its
  // own IAR configuration, among the others'.
  for (const [n, chip] of [["one", "A"], ["two", "B"]]) {
    put(`p/Projects/${n}/Src/main.c`);
    put(`p/Projects/${n}/EWARM/Demo.ewp`, "<project><configuration><name>Debug</name></configuration><configuration><name>Again</name></configuration></project>");
    put(`p/Drivers/BSP/${chip}/bsp.c`);
    project(`p/Projects/${n}/EWARM/Demo`, "..", ["${PROJ_DIR}/../Src/main.c", `\${PROJ_DIR}/../../../Drivers/BSP/${chip}/bsp.c`], ["${PROJ_DIR}/../../../Drivers/HAL/Inc", "${PROJ_DIR}/../../../Drivers/HAL/Inc/Legacy", "${PROJ_DIR}/../gone"]);
  }
  fs.mkdirSync(path.join(made, "p/Drivers/HAL/Inc/Legacy"), { recursive: true });
  const [one, two, p] = ["p/Projects/one/EWARM/Demo", "p/Projects/two/EWARM/Demo", "p"].map((f) => path.join(made, f));
  assert.strictEqual(root("p/Projects/one/EWARM/Demo"), "p");
  const own = eideFolders(one, p);
  assert.deepStrictEqual(own, ["Drivers/BSP/A", "Drivers/HAL/Inc", "Projects/one/EWARM", "Projects/one/Src"]);
  assert.strictEqual(eideProjectFile(one, p), "Projects/one/EWARM/Demo.ewp");
  const config = eideConfig(one, p, {}, own);
  assert.deepStrictEqual(config, {
    include: own,
    exclude: [],
    configurations: { "Debug (Projects/one/EWARM)": { conditionFiles: ["Projects/one/EWARM/Demo.ewp#Debug"] } },
    activeConfiguration: "Debug (Projects/one/EWARM)",
  });
  assert.deepStrictEqual(eideConfig(one, p, {}, own, false), { include: own, exclude: [] });
  // The other one opened there after it; what is written by hand is kept.
  assert.strictEqual(eideOthers(one, p, config), false);
  assert.strictEqual(eideOthers(two, p, config), true);
  assert.strictEqual(eideOthers(two, p, { include: ["Drivers"] }), false);
  assert.strictEqual(eideOthers(two, p, { activeConfiguration: "Mine", configurations: { Mine: { conditionFiles: ["board.h"] } } }), false);
  const byHand = { ...config, configurations: { ...config.configurations, "Debug (Projects/two/EWARM)": { conditionFiles: ["mine.h"] } } };
  const next = eideConfig(two, p, byHand, eideFolders(two, p));
  assert.deepStrictEqual([next.activeConfiguration, next.configurations], ["Debug (Projects/two/EWARM)", byHand.configurations]);
  // The project file's folder above everything: all of it.
  assert.deepStrictEqual(eideFolders(path.join(made, "c/ide/iar/Demo"), path.join(made, "c")), ["Core", "ide/iar"]);
  project("e/Demo", "..", ["${PROJ_DIR}/src/main.c"]);
  assert.deepStrictEqual(eideFolders(path.join(made, "e/Demo"), path.join(made, "e")), ["."]);

  // Keil: `.eide` is in the project file's folder (or one picked), with no
  // PROJ_DIR, and the paths are from there.
  const keil = (folder: string, files: string[], incList: string[] = []) => {
    project(folder, undefined, files, incList);
    put(`${folder}/.eide/env.ini`, "[Demo A]\nKEIL_OUTPUT_DIR = Objects\n");
  };
  put("k/Core/Src/main.c");
  put("k/MDK-ARM/startup.s");
  put("k/MDK-ARM/Demo.uvprojx", "<Project><Targets><Target><TargetName>Z first</TargetName></Target><Target><TargetName>A</TargetName></Target></Targets></Project>");
  keil("k/MDK-ARM", ["startup.s", "../Core/Src/main.c"], ["../Core/Src", "../../../../../gone/Keil_v5/ARM/PACK/x"]);
  assert.strictEqual(root("k/MDK-ARM"), "k");
  const [mdk, k] = [path.join(made, "k/MDK-ARM"), path.join(made, "k")];
  assert.deepStrictEqual(eideFolders(mdk, k), ["Core/Src", "MDK-ARM"]);
  assert.strictEqual(eideProjectFile(mdk, k), "MDK-ARM/Demo.uvprojx");
  assert.deepStrictEqual(eideConfig(mdk, k, {}, []).configurations, { "Z first (MDK-ARM)": { conditionFiles: ["MDK-ARM/Demo.uvprojx#Z first"] } });
  // The same tree set up for its IAR project before.
  assert.strictEqual(eideOthers(mdk, k, { activeConfiguration: "i", configurations: { i: { conditionFiles: ["EWARM/Demo.ewp#Debug"] } } }), true);
  assert.strictEqual(eideOthers(mdk, k, { activeConfiguration: "i", configurations: { i: { conditionFiles: ["MDK-ARM/Demo.uvprojx#A"] } } }), false);
  // uVision 4's, a target with a `/` in its name.
  fs.renameSync(path.join(mdk, "Demo.uvprojx"), path.join(mdk, "Demo.uvproj"));
  put("k/MDK-ARM/Demo.uvproj", "<Project><Targets><Target><TargetName>F4/F7</TargetName></Target></Targets></Project>");
  assert.deepStrictEqual(eideConfig(mdk, k, {}, []).configurations, { "F4/F7 (MDK-ARM)": { conditionFiles: ["MDK-ARM/Demo.uvproj"] } });
  // Kept in a folder picked for it: no project file there.
  keil("k/eide", ["../Core/Src/main.c", "../MDK-ARM/startup.s"]);
  assert.strictEqual(root("k/eide"), "k");
  assert.strictEqual(eideProjectFile(path.join(made, "k/eide"), k), undefined);
  assert.deepStrictEqual(eideConfig(path.join(made, "k/eide"), k, {}, ["Core/Src"]), { include: ["Core/Src"], exclude: [] });

  // Conditions given by hand in the folder indexed before go along.
  assert.deepStrictEqual(eideCarried(mdk, k), {});
  put("k/MDK-ARM/.norn/config.json", JSON.stringify({ include: ["drv"], exclude: [], configurations: {} }));
  assert.deepStrictEqual(eideCarried(mdk, k), {});
  put("k/MDK-ARM/.norn/config.json", JSON.stringify({ include: ["drv"], exclude: [], configurations: { Mine: { defines: { X: "1" }, conditionFiles: ["../Core/b.h", "Demo.uvproj#A", path.join(made, "c.h")], notBuilt: ["old"] } }, activeConfiguration: "Mine" }));
  const mine = { configurations: { Mine: { defines: { X: "1" }, conditionFiles: ["Core/b.h", "MDK-ARM/Demo.uvproj#A", path.join(made, "c.h")], notBuilt: ["MDK-ARM/old"] } }, activeConfiguration: "Mine" };
  assert.deepStrictEqual(eideCarried(mdk, k), mine);
  assert.deepStrictEqual(eideConfig(mdk, k, eideCarried(mdk, k), [], false), { ...mine, include: [], exclude: [] });

  // Everything in the project's folder: as before.
  put("m/main.c");
  put("m/drv/uart.c");
  keil("m", ["main.c", "./drv/uart.c"], [".", "drv", "drv/../inc"]);
  assert.strictEqual(root("m"), undefined);
  // And with Keil's own headers and packs, wherever they are.
  for (const dir of ["Keil_v5/ARM/PACK/ARM/CMSIS/5.9.0/CMSIS/Core/Include", "keil/C51/INC", "AppData/Local/Arm/Packs/ARM/CMSIS"]) {
    put(`${dir}/x.h`);
    keil("m", ["main.c", `../${dir}/x.h`], [`../${dir}`]);
    assert.strictEqual(root("m"), undefined, dir);
  }

  // A project kept in Keil's folders itself.
  put("Keil_v5/ARM/Boards/b/Core/main.c");
  keil("Keil_v5/ARM/Boards/b/MDK", ["../Core/main.c"]);
  assert.strictEqual(root("Keil_v5/ARM/Boards/b/MDK"), "Keil_v5/ARM/Boards/b");

  // STM32CubeIDE's, by its `.cproject`: linked sources, source folders.
  put("s/Src/main.c");
  put("s/Drivers/x/x.c");
  put("s/STM32CubeIDE/Application/syscalls.c");
  put("s/STM32CubeIDE/.cproject", '<cproject><storageModule><cconfiguration id="1"><storageModule name="no"/><storageModule><configuration artifactName="a" name="Debug" x="y"><folderInfo name="/"/></configuration></storageModule></cconfiguration></storageModule></cproject>');
  put("s/STM32CubeIDE/.eide/eide.yml", "name: Demo\nsrcDirs:\n  - Application\nvirtualFolder:\n  name: <virtual_root>\n  files:\n    - path: ../Src/main.c\n    - path: ../Drivers/x/x.c\n  folders: []\n");
  assert.strictEqual(root("s/STM32CubeIDE"), "s");
  const [ide, top2] = [path.join(made, "s/STM32CubeIDE"), path.join(made, "s")];
  assert.deepStrictEqual(eideFolders(ide, top2), ["Drivers/x", "STM32CubeIDE", "Src"]);
  assert.deepStrictEqual(eideConfig(ide, top2, {}, []).configurations, { "Debug (STM32CubeIDE)": { conditionFiles: ["STM32CubeIDE/.cproject#Debug"] } });

  // No EIDE project.
  assert.strictEqual(root("a"), undefined);
  console.log("eideRoot: all passed");
} finally {
  fs.rmSync(made, { recursive: true, force: true });
}
