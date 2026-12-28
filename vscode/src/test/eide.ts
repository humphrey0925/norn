// An IAR project as EIDE imports it: VS Code opens the folder EIDE made
// (`Blinky/Blinky/`, its `.code-workspace`), and the sources and the
// `.ewp` are one folder up; or the `.ewp` is, and the sources are beside
// that folder (`Blinky/EWARM/Blinky/`, `Blinky/src/`). And a Keil one, which
// EIDE opens the `.uvprojx`'s folder of (`Blinky/`, or `Blinky/MDK-ARM/`).
// `node out/test/runTest.js eide` runs this in each.
import * as fs from "fs";
import * as path from "path";
import * as vscode from "vscode";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function until<T>(what: string, f: () => Promise<T | undefined | false>): Promise<T> {
  for (let i = 0; i < 300; i++) {
    const v = await f();
    if (v) {
      return v;
    }
    await sleep(200);
  }
  throw new Error(`timed out waiting for ${what}`);
}

export async function run(): Promise<void> {
  const eide = vscode.workspace.workspaceFolders![0].uri.fsPath;
  let project = eide;
  while (!fs.existsSync(path.join(project, "src"))) {
    project = path.dirname(project);
  }
  console.log(`opened ${path.relative(path.dirname(project), eide)}`);
  const ext = vscode.extensions.all.find((e) => e.packageJSON.name === "norn-c")!;
  await ext.activate();
  // The sources, wherever they are, are indexed.
  const symbols = await until("led_pwm in the index", async () => {
    const found = await vscode.commands.executeCommand<vscode.SymbolInformation[]>("vscode.executeWorkspaceSymbolProvider", "led_pwm");
    return found?.some((s) => s.location.uri.fsPath === path.join(project, "src", "led.c")) && found;
  });
  console.log(`led_pwm: ${symbols.map((s) => path.relative(project, s.location.uri.fsPath)).join(", ")}`);
  // The project file's USE_PWM is in force: the #else branch is not compiled.
  const toggle = await vscode.commands.executeCommand<vscode.SymbolInformation[]>("vscode.executeWorkspaceSymbolProvider", "led_toggle");
  if (toggle?.some((s) => s.name === "led_toggle")) {
    throw new Error("led_toggle is indexed: the project file's defines were not followed");
  }
  // A call in main.c goes to its definition.
  const main = await vscode.workspace.openTextDocument(path.join(project, "src", "main.c"));
  await vscode.window.showTextDocument(main);
  const at = main.getText().indexOf("led_pwm(50)");
  const defs = await until("a definition for led_pwm", async () => {
    const d = await vscode.commands.executeCommand<(vscode.Location | vscode.LocationLink)[]>("vscode.executeDefinitionProvider", main.uri, main.positionAt(at + 2));
    return d?.length ? d : undefined;
  });
  const target = defs.map((d) => ("targetUri" in d ? d.targetUri : d.uri).fsPath);
  if (!target.includes(path.join(project, "src", "led.c"))) {
    throw new Error(`definition of led_pwm went to ${target.join(", ")}`);
  }
  console.log("definition of led_pwm: src/led.c");
  // The views follow the cursor there: Context shows the definition, and
  // Relation's answers come from the index of the sources.
  const position = main.positionAt(at + 2);
  vscode.window.activeTextEditor!.selection = new vscode.Selection(position, position);
  await vscode.commands.executeCommand("norn.context.focus");
  await until("led_pwm in Context", async () => {
    await vscode.commands.executeCommand("norn.context.sync");
    const shown = await vscode.commands.executeCommand<{ uri: string; line: number } | undefined>("norn.context.shown");
    return shown && vscode.Uri.parse(shown.uri).fsPath === path.join(project, "src", "led.c");
  });
  const refs = await vscode.commands.executeCommand<{ groups: { uri: string }[] }>("norn.relation.referencesAt", { textDocument: { uri: main.uri.toString() }, position });
  if (!refs?.groups.some((g) => vscode.Uri.parse(g.uri).fsPath === main.uri.fsPath)) {
    throw new Error("Relation has no reference to led_pwm in main.c");
  }
  console.log("Context and Relation follow led_pwm");
}
