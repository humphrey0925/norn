# Changelog

## Unreleased

### VS Code

- A project that EIDE imported is indexed from the folder that holds all its sources, also where the IDE's own files are in a folder beside them, as STM32CubeMX makes it (`EWARM/`, `MDK-ARM/` or `STM32CubeIDE/` next to `Core/` and `Drivers/`): the nearest folder above with the files and folders EIDE lists. For IAR, Keil and Eclipse (STM32CubeIDE) projects, and EIDE's own that use files from elsewhere. Before, the project file's folder was indexed at most (IAR), or EIDE's (the others), and Relation, Context and Index Scope had nothing for the sources ([#11](https://github.com/humphrey0925/norn/issues/11)). A project with everything in its folder is indexed as before, and Keil's own headers and packs do not count. Projects of older EIDE versions (`eide.json`, with `\` in its paths) are read too. A folder EIDE made for an IAR project, copied or cloned without that project, is indexed by itself; before, the folder above was, with whatever else is in it.
- Such a project is asked about once more, as its `.norn` is now in that folder. Conditions given by hand where it was before are taken over; the old `.norn` is left as it is.
- For such a project the first-time question has **Only This Project's Folders** too: the folders EIDE lists, for an example inside a whole STM32Cube package (237 files instead of 14,467 in STM32CubeF4, and `BSP_LED_Init` is the example's own board's). The configuration of the project file EIDE imported is the one in force, rather than the first found in the tree. Another project opened there afterwards is offered the same.
- The `.clangd` Norn writes for an IAR project goes to that folder, where clangd finds it for all the sources; one 0.26.0 wrote beside the `.eww` is kept in step.

### Fixed

- The language server stopped when asked about a file outside the folder indexed whose path has Chinese (or other non-ASCII) characters at the wrong place.

## 0.26.0

**For AI agents, C++ as clang reads it, macros as the build defines them, and saving after an `#if` in seconds**

### For AI agents

- `norn mcp`: a Model Context Protocol server, for Claude Code, VS Code's Copilot, Cursor and other agents. Its tools find definitions, callers and callees (through macros and function pointers stored in members or variables, as the rest of Norn), references, call trees, a definition's source, and which lines the build compiles, answered as text for the agent to read. It watches the tree as the extension does: only the files an agent edits are read again, a changed build configuration has the whole tree looked at, and with nothing changed an answer reads nothing. The index is kept between runs as `live` keeps it. See [the command line](https://github.com/humphrey0925/norn/blob/master/docs/cli.md#mcp).
- One project, one index: the agents' `norn mcp`s of a project and VS Code's language server share the index the first of them makes (the language server taking it over when it starts), instead of each making its own. Who holds which project is kept in `~/.norn/run`; the others are answered from it on this machine only. If the holder ends, another takes over from the index kept on disk.
- `norn setup`: the agents on this machine set up in one go. It puts the server at `~/.norn/bin`, a path that does not move, and sets up Claude Code (through `claude mcp add --scope user`), Codex (`~/.codex/config.toml`) and OpenCode (`~/.config/opencode/opencode.json`) to start it; only Norn's own entry is written, comments and the rest left as they were. `--remove` takes it out again. In VS Code: **Norn: Connect AI Agents**, and each start of the extension brings `~/.norn/bin`'s copy up to date, if there is one.
- Two more tools: `list_configurations` (the build configurations, which is in force, what it defines) and `switch_configuration` (another in force, as **Switch Compile Configuration…** does, and the index in line with it). Calls whose line is under an `#if` the configuration does not settle are marked `[maybe not compiled: under the #if at line N]` in every list.
- `read_file` and `search_code`: reading and searching C/C++ as the build sees it. `read_file` numbers a file's lines and says on a line of its own where a stretch the configuration does not compile begins (`>>> not compiled under X (lines a–b)`) and ends (`<<< end of not compiled`): the code is there, this build does not have it. The same for a stretch under an `#if` it does not settle; `hide_inactive` folds what is not compiled into that line. `search_code` is grep over the project's C/C++ files that leaves out matches where the configuration does not compile them, says how many it left out, and gives each match the function it is in. `read_symbol` shows its code the same way. A tool given a file takes it as `file` or as `path`, the name agents try first.
- A skill, `norn` ([`skills/norn/SKILL.md`](https://github.com/humphrey0925/norn/blob/master/skills/norn/SKILL.md)), that tells an agent to set the build configuration first and use the tools rather than grep for C and C++ symbols. `norn setup` puts it where Claude Code (`~/.claude/skills`), Codex, OpenCode and VS Code's Copilot (`~/.agents/skills`) read skills; tried with Claude Code 2.1.309, Codex CLI 0.164.0 and OpenCode 1.19.4.
- VS Code offers it: a little after it starts, if Claude Code, Codex or OpenCode is on the machine without Norn, it asks once (**Connect** / **Not Now**), and not again about that agent. `norn setup --status` says which agents are there and which are set up, reading their settings only.
- One line installs it without VS Code: `curl -fsSL https://norn-c.com/install.sh | sh` (Linux, macOS) or `irm https://norn-c.com/install.ps1 | iex` (Windows) downloads `norn` from the latest release, checks it against the release's `SHA256SUMS`, puts it at `~/.norn/bin`, and runs `norn setup` (`NORN_DOWNLOAD_URL` for a mirror of the release's files). CI runs both, Windows PowerShell 5.1 included.
- The website has a section for AI agents, in English and Traditional Chinese.
- A guide: [Norn for AI agents](https://github.com/humphrey0925/norn/blob/master/docs/agents.md) ([繁體中文](https://github.com/humphrey0925/norn/blob/master/docs/agents.zh-TW.md)): setting the agents up, how they should use the tools, build configurations, and what to do when something is wrong.
- Which project: the folder given, else the one the client says it has open (MCP roots), else the current folder, but never the home folder or the root of the file system, where a desktop app starts a server: there each tool says how to name the project instead of the server indexing the home folder.
- In VS Code, nothing to set up: the extension offers the same tools to Copilot's agent mode and the other agents VS Code serves MCP servers to, answered by the language server it already runs (`si/mcp`), from the index the editor has, kept up to date as the editor keeps it: no second index, nothing more in memory. VS Code 1.101 or later; `norn.mcp.enabled` turns it off.

### More accurate

- A function stored in a struct's initializer under an `#elif` is stored: `{ #if A fa, #elif B fb, #else fc #endif }` had only `fa` and `fc` (each `#if` group of an initializer was read by its first branch and its `#else`; now by each of its branches). And under a configuration, a branch it switches off in an initializer stores nothing, as anywhere else.
- `find_callees` (MCP) lists, at a macro a function uses, what the macro calls there, through members and variables too: for `LOG("x")` that is `con.send("x")`, the functions `send` can hold, marked `— via macro LOG`, as `find_callers` of those functions already listed the function.
- An include from a source file is looked up first from the outermost folder it is in that holds the name (`<rpc/util.h>` in Bitcoin Core's `src/rpc/mempool.cpp` is `src/rpc/util.h`, not `src/wallet/rpc/util.h`), as the build's `-I` would have it.
- An include is not looked up in another program's copy of the tree (Linux's `tools/include/`, a copy of `include/`) where the tree has the file itself: through `tools/include/asm/barrier.h`, the copies of the kernel's headers came into every compilation, and `list_for_each_entry` had two definitions everywhere.
- A macro the build's configuration defines and code uses, with a name or a call for a value (`-DLOG=uart_log`, `-DWRAP(f,x)=f##_impl(x)`, a `#define` in a condition file, `defines` in `.norn/config.json`), is expanded where no file's own definition of it is there, as the compiler has it from its command line. Before, such a macro was not expanded at all: `LOG("x")` reached nothing, a macro of the sources calling it reached nothing, and `-Dmy_open=my_open64` left `my_open(4)` on `my_open`. A header's `#ifndef LOG` default the configuration switches off is not used instead, nor a header that is not included. On 4244 files of system headers, settings whose values are numbers (as a Kconfig `.config`'s) give the same graph byte for byte; with `-Dfopen=fopen64` and others, 10 more call edges, all to `fopen64`.
- A condition on a macro whose value names a switch a source file changes before it includes the header (`#define DBGV DEBUGX`, `#if DBGV`, and a file that does `#undef DEBUGX` first) is read per compilation, as one naming the switch itself already was.
- A source file that defines or undefines, before it includes a header, a name the build's files settle (a `.config` that says `# CONFIG_FOO is not set`, a compilation database's `-D`, an IDE project) is read as the compiler reads it: in that file's compilation the header's `#ifdef CONFIG_FOO` is taken the other way, and the macro it defines there is the one used. Before, the build's value was taken in every compilation, and a call through the macro had one definite, wrong target. A header the compilations then read differently is left open at the conditions that name such a name, and each compilation takes the definition it reads. What is written in `.norn/config.json`'s `defines` and `undefines` still has the last word. On 4244 files of system headers the 6,011,810 call edges come out the same, with one more conditional `#define` (php.h's `#ifndef NDEBUG`).

### VS Code

- On a function's own name, the Relation view, the call hierarchy and `si/relation` take that function, not another file's of the same name: asked from where a `static` function is defined, they answered for the first of its name anywhere (`helper` of `s2.c` for `helper` of `s1.c`), with no sign of it. In U-Boot, 2,856 function names are defined in more than one file.
- `si/relation` with `"excluded": true` also lists, apart, the callers in branches the build's configuration switches off (with `c_cpp_properties.json` or an Eclipse `.cproject`, an `#ifdef` of a name it does not define), each with the `#if` that does: "no callers" under one configuration need not be none under another. See [the language server protocol](https://github.com/humphrey0925/norn/blob/master/docs/lsp-api.md#sirelation).
- The **Norn** output is there from the start (before, it appeared only once something was written to it, a new one at each restart, so it was missing from the Output list). Each start of the indexer is written to it: the executable, its arguments, and the variables below.
- `norn.server.env`: environment variables the indexer runs with, for its diagnostics (`SI_COND_WHY`, `SI_EDGE_WHY`, `NORN_TRACE` and the others), without starting VS Code from a shell that sets them. The indexer restarts when it changes.
- `norn.trace.server` is in the settings (`off`, `messages`, `verbose`): each request between VS Code and the indexer, in the **Norn** output.
- The user guide says how to find out why Norn does what it does, and [the command line](https://github.com/humphrey0925/norn/blob/master/docs/cli.md#diagnostics) lists the diagnostics.
- An IAR project that EIDE imported is indexed from the folder above the one EIDE opens (`PROJ_DIR` in `.eide/env.ini`), where its sources and `.ewp` are; before, Norn indexed EIDE's folder and found nothing ([#11](https://github.com/humphrey0925/norn/issues/11)).
- With the clangd extension, Norn offers once to write a `.clangd` where such a project's sources are, since clangd never reads the one EIDE writes in its own folder below them. It points clangd at EIDE's `compile_commands.json`, leaves out IAR's options and keywords, and follows EIDE's builds; a `.clangd` Norn did not write is left alone ([#11](https://github.com/humphrey0925/norn/issues/11)).

### C++

- What macros write in a class's body is the class's: gmock's `MOCK_METHOD`, gtest's `TEST` and `TEST_F` classes, gmock's `MATCHER_P` and `ACTION_P`; a constructor's initializers are calls of its bases' constructors. gmock's preprocessor loops (`GMOCK_PP_FOR_EACH`) expand in full, and an argument a macro only pastes onto another name (`EXPECT_CALL (mock, OnScalar (...))`, which makes `gmock_OnScalar`) is no reference of its own.
- `__LINE__` is the line of its use, and `__COUNTER__` counts a file's uses in order, as clang does (Catch2's `TEST_CASE` makes `CATCH2_INTERNAL_TEST_0`, `_2`, ...).
- A macro written as a whole template parameter (`template <class T, REQUIRES (...)>`) no longer loses the class around it; a function an expansion defines may return a template or a reference (`::testing::MockSpec<F> gmock_OnScalar (...) const`).
- A member a macro calls is called on what the expansion says: an object it declares, a local of the function, a member of the method's class, a class template's argument it derives from (`StrictMock<MockHandler>`).
- Fewer calls to the wrong method: a plain call in a method is of its class, its bases, the free functions, or a `static` method (only where a macro writes the call); a call only another source file's classes have a method for is none of them; an overload only declared beside inline ones is the one defined in a source file; an alias or a free operator a source file does not see is none of its; a method of a class that is an alias in another reading is one reading, not a certain call.
- Measured against clang on six more C++ projects: Ninja, GoogleTest, Abseil, yaml-cpp, spdlog and Cppcheck. Against clang: Cppcheck definitions 94.6% → 99.7%, calls found 62.9% → 84.2%; yaml-cpp calls found 65.6% → 86.7%, certain calls 62.9% → 83.9%; GoogleTest definitions 83.8% → 94.7%, calls found 79.2% → 85.3%; spdlog calls found 50.9% → 77.1%; LevelDB definitions 88.2% → 96.9%. C projects unchanged or better.

### Callers of a name called everywhere

- `callers printk` on Linux killed `norn live` (out of memory on a 15 GB machine): the answer listed a row once per definition and macro it was reached through, 11.2 million rows for `printk`'s 0.6 million. Each row is now listed once (`pr_err` 402,036, `WARN_ON` 232,066), the answer is written as it is found, and it lists at most 1,000,000 rows: `count` is of all, `"truncated": true` says some were left out, and a request can ask for fewer with `"limit"`. On the kernel, `printk` answers in 3.7 s.
- In VS Code, the call hierarchy and the Relation view of such a name answer in under a second (158 s, and none in 180 s, before).

### Saving a file

On the Linux kernel, measured on a 4-core, 15 GB Linux VM (not the machine of [the benchmarks](https://github.com/humphrey0925/norn/blob/master/docs/benchmarks/README.md)), each against the version before it:

- An edit that puts code under an `#ifdef` or takes it out, configured kernel (x86_64 defconfig): about 70 s → 7.6 s. What each compilation's conditions come to is worked out again from the compilations that read the file alone, where no definition or include moved into or out of a branch; and the link resolves again only the file and the files that name what it defines.
- A `#define`'s value changed, kernel without a configuration: 37 s → 9–11 s (the macro sets are kept when the definitions they read are as they were, and only the files told otherwise are read again).
- An edit that changes no definition: the link resolves again only what the edit can change, 12–13 s → 3–4.5 s.
- A start after files changed while nothing had the tree open (a `git pull`): the link at the start 19.2 s → 8.3 s, ready 43.7 s → 31.0 s; what the last link leaves for the next is saved with the graph.
- `norn live` saves the graph, and what is left to save, when its input closes, so the next start reads it instead of linking in full.

### Memory

- A file's references are kept packed (about 5 bytes each instead of 16), and a macro expansion's copy of a file's facts shares what it leaves as it was. On the kernel without a configuration (4-core VM): the language server ready 4.7 GB → 4.0 GB (−15%), the peak while indexing 5.4 GB → 4.5 GB (−17%).

### Benchmarks

- [The benchmarks](https://github.com/humphrey0925/norn/blob/master/docs/benchmarks/README.md) are on 21 projects, C and C++, each against clang's view of a real build, and the website's charts are a row per project. Norn is given the build's configuration on FreeRTOS, spdlog and Linux; clangd's C++ answers are matched as C++ (its figures were far too low before).

The first opening after the upgrade builds the index again.

## 0.25.0

**Kconfig builds read as they are configured, and saving a file of the kernel in seconds**

### Linux and U-Boot, as their configuration builds them

- U-Boot's configuration names its architecture and board (`CONFIG_SYS_ARCH`, `CONFIG_SYS_BOARD`, `CONFIG_SYS_VENDOR`): the other architectures' and boards' folders are taken as not built, and `__UBOOT__` is defined.
- Headers a build reads before every file (Kbuild's `-include include/linux/kconfig.h`) are read first; any project can name its own with `"includeFirst": [...]`. With it, `CONFIG_IS_ENABLED` is worked out as U-Boot has it (`CONFIG_<prefix>X`, the prefix none outside SPL, TPL and VPL).
- The makefiles say which source files the configuration builds (`obj-$(CONFIG_X) += foo.o`, `ifdef`, `ifeq` and the like): a file or folder they list only where it is not built is taken as not built (U-Boot's `tiny-printf.c` beside `vsprintf.c`). What they do not name, or name in a way Norn does not work out, is left alone, and so are headers. `"notBuilt"` now takes files as well as folders.
- Configured U-Boot (sandbox), against clang: certain calls 78.3% → 91.6%, calls found 97.5% → 98.8%, definitions precision 98.2% → 99.7%. Configured Linux (x86_64 defconfig): definitions precision 98.2% → 99.4%, certain calls 95.6% → 95.9%.

### More accurate

- A definition on a line a compilation does not compile is not there for it: FreeRTOS's `tasks.c` defines `MPU_WRAPPERS_INCLUDED_FROM_API_FILE` before including `mpu_wrappers.h`, so its `xTaskCreate` is not renamed `MPU_xTaskCreate`. FreeRTOS definitions precision 68.8% → 98.2%.
- A called name may have up to 128 definitions, not 32 (FreeRTOS defines `vPortEnterCritical` in 86 ports): FreeRTOS calls found 80.0% → 98.6%.
- `_Pragma (...)`, `__asm__ __volatile__ (...)` and the like in a macro's body are no calls; a `typedef` of a function pointer type (the kernel's `BPF_CALL_x`) declares no function. On the configured kernel, 28.76 million edges → 28.25 million, accuracy unchanged or better.
- Measured against clang on six more projects: curl, SQLite, Mbed TLS, FreeRTOS, lwIP and U-Boot.

### Saving a file

- On the configured kernel, saving `kernel/sched/core.c` after an edit that changes no macro takes 4.6 s (48 s before); after new macros in `include/linux/sched.h`, about 10 s (48 s). On binutils, 0.12 s (1.0–1.4 s).
- How it gets there: definitions are compared as the index has them, by the file's path; what the sources settle of a file is moved with its directives when lines are put in above them; when only definitions change, of names no `#if` tests, what the sources settle is worked out from where it stood instead of from nothing; and only the files whose expansion asked for a macro that changed are expanded again.
- Fixed: what the sources settle of a file's `#if`s was kept for its old text after an edit that left every `#define` as it was. After a start from the save with a file edited meanwhile, or after edits while running, a branch could be indexed under the wrong answer until the conditions were set again.
- Indexing the configured kernel from nothing: 82 s → 73 s (which compilations read each file is worked out once).

### VS Code

- `norn.conditions.followBuildConfig`: off, a workspace with no configuration of its own is indexed with no compile conditions instead of following the first build configuration found. The configuration switch also offers **No configuration**; on the command line, `norn --no-build-config`.
- `norn.relation.click`: what one click on a row of the Relation view does. `auto` (as before): a reference is shown in Context, a caller or callee opens; `context`: every row is shown in Context first, a double click opens it; `editor`: every row opens.
- Editing the configuration in force keeps the settings it does not touch (`notBuilt`, `includeFirst`, `kbuild` of a Kconfig configuration found in the tree).
- `si/setConditions` with parameters that do not read answers an error instead of saving an empty configuration.

### Documentation

- [The language server protocol](https://github.com/humphrey0925/norn/blob/master/docs/lsp-api.md): the standard LSP methods, every `si/*` request and notification, `.norn/config.json` and the extension's commands, for other editors, front ends and tools; the server learns of changed files from its client.

The first opening after the upgrade builds the index again.

## 0.24.0

**C++ and the Linux kernel more accurate**

### C++

- Implicit conversions of arguments (a `std::string` where a `Slice` is taken, format strings through `LogInfo` or `strprintf`), `T x(a);` and `T{...}` making a `T`, `return s;` calling the copy or move constructor, and overloads in several files narrowed by the number of arguments.
- gtest and Boost.Test: `ASSERT_*`/`EXPECT_*`, `TEST_F` fixtures and their bases, `ASSERT_THAT`'s `operator()`, `name_invoker`.
- Parsing: a macro alone in a class or function body, `extern "C" {` split across `#ifdef __cplusplus`, a header whose C++ part defines a class.
- Against clang: fmt calls found 75.0% → 89.7% (certain 62.6% → 79.6%), leveldb 86.8% → 95.9% (68.2% → 87.8%), bitcoin 86.1% → 93.9% (78.5% → 89.6%); certain precision up a little on each. The first opening after the upgrade builds the index again.

### C, and the Linux kernel

- A Kconfig configuration of Linux says which architecture it is for. The other architectures' folders, and `tools/` and `scripts/` (programs the host runs), are taken as not built: still indexed and searched, but where a name or an `#include` could mean what is there or what the build compiles, it means what the build compiles. The setting is `"notBuilt": [...]`, for any project to use.
- With it, what Kbuild and the compiler it names define for C: `__KERNEL__`, the compiler's own macros (`__clang__` and its version, or `__GNUC__`), the architecture's (`__x86_64__`); `__ASSEMBLY__` and `__CHECKER__` not defined.
- `__ASSEMBLER__` is never defined in C: the many headers inside `#ifndef __ASSEMBLER__` are no longer undecided.
- A macro defined in a source file is not taken as a meaning of a name in another source file that does not include it (`kfree` from `lib/decompress_unxz.c`).
- Told its architecture, the kernel's compilations are each read through (they were too many to read before), and what they compile of a file is asked once per file, not once per call.
- A call inside a function a macro makes is there whenever the function is: that the macro may not be defined (the kernel's `TRACE_EVENT`, read again and again under other definitions) no longer makes the call uncertain.
- Macros of folders the build does not compile are not seen from those it does (`READ_ONCE` from `samples/bpf`), neither where macros are expanded nor where code is read (m68k's `#define clear_bit_unlock clear_bit` turned x86's `clear_bit_unlock` into a second `clear_bit`).
- In a macro's body, a name its own file defined just before it means that definition: the kernel's `trace_events.h` redefines its macros stage after stage, and its `do_trace_event_raw_event_*` functions were never made.
- A macro defined further down the file a use is in is not there yet at the use (the kernel's `mutex.h` makes `class_mutex_constructor`, then a macro of that name): the functions its guards make were read as declarations, and every `guard(mutex)` call missed.
- A call through a macro that wraps the function of its own name (`#define error(...) (error(__VA_ARGS__), const_error())`, or the kernel's guard constructors, whose bodies come back to the name through another macro) reaches that function for certain. A macro that does without the function (`#define htab_size(h) ((h)->size)`) is still another reading.
- Where every compilation was read, every definition of a macro met is expanded once, and a name first met under another choice of definition is read under it (the kernel's `TRACE_EVENT`, then each stage of `DECLARE_EVENT_CLASS`).
- On the Linux kernel (x86_64 defconfig, against clang), with the build's configuration in the tree: calls found and certain 69.9% → 95.6%, all calls found 90.3% → 98.4%, definitions found 92.8% → 99.7%, precision of certain calls 98.7% → 99.2%. Without a configuration: certain 59.7% → 64.2%, though their precision 98.5% → 98.1%.
- Indexing the kernel with its configuration takes about 75 s and 5.2 GB at most on the machine measured: each expansion is recognised once, what a use's expansions find is kept once, and what was read already is known by a hash.
- git's certain calls 99.4% → 99.6%; Redis, binutils, STM32F4 HAL and nrfx unchanged.

## 0.23.2

**On the Visual Studio Marketplace, with complete third-party notices**

- Third-party notices are complete: each release has `THIRD_PARTY_NOTICES-<platform>.txt` beside the server executables (0.23.0 and 0.23.1 shipped them without); and the notices now include the Rust standard library, musl (in the static Linux servers), and the MIT license of tree-sitter-cpp, whose crate ships none.

## 0.23.1

**Renamed norn-c for the Marketplace**

- The extension's identifier is now `humphrey0925.norn-c`: the Marketplace already has another extension named `norn`, which kept 0.23.0 off it. The name shown, the commands, the settings (`norn.*`) and the `.norn` folder are unchanged. If 0.23.0 was installed from a `.vsix`, Norn says so, so that the old one can be uninstalled and the folder is not indexed twice.
- The user guide is in English too ([docs/norn-guide.md](docs/norn-guide.md)); the Traditional Chinese one is now [docs/norn-guide.zh-TW.md](docs/norn-guide.zh-TW.md). Both describe the present version.
- For the C/C++ extension the setting is now `"C_Cpp.default.configurationProvider": "humphrey0925.norn-c"`: a folder whose settings name `humphrey0925.norn` needs it changed.
- The changelog is in English.

## 0.23.0

**Kconfig projects with nothing to set, an index reused across folders, a manual for the command line**

- The `norn` command line has a manual ([docs/cli.md](docs/cli.md), [Traditional Chinese](docs/cli.zh-TW.md)), and `--help` describes every argument. Given a folder with no index, or a tree with no C sources, it now says so and exits with 2 instead of crashing.
- With nothing set, the configuration a Kconfig build (Linux, U-Boot, Buildroot, BusyBox) leaves is followed: `include/generated/autoconf.h` or `.config`, in the tree or in a build folder (`make O=build`). Every `CONFIG_` name it does not set is taken as not set.
- Opening a folder inside or around one already indexed takes that index's facts for every file read the same way, instead of parsing it again.
- **Fixed**: a request arriving while the saved index was still being read (opening a header, say) made the next request after the index was ready crash the server, and VS Code restarted it until it gave up.
- **Fixed**: until the cursor moved after a workspace was opened, Context said "Nothing the index knows here".
- Hover shows a function's documentation comment also when a blank line separates it from the definition (GNU style).
- With `NORN_TRACE` set, a server crash is written to the trace file too.

## 0.22.0

**Editing C in full without the C/C++ extension**

Without the C/C++ extension, or with its IntelliSense turned off (`C_Cpp.intelliSenseEngine: disabled`), Norn provides the following; with IntelliSense on, it leaves them to it.

- Hover: functions, variables and types show their declaration as written and the documentation comment above it (the header prototype's when the definition has none); parameters and locals show their declaration.
- Signature help: on `(` and `,`, the declaration with the current parameter marked.
- Completion: members after `.` and `->` (down `a.b->`, through typedefs); the parameters and locals of the function; C keywords; `#include` paths.
- Highlighting by what a name is: macro, function, type, global, parameter, local, member, enumerator; static and declarations marked as well.
- Folding: braces, each branch of an `#if`, comments of several lines, runs of `#include`.
- Rename: every spelling of the same thing, from the index; a static function or variable only in its own file, and macros and global names also in `#if` branches the conditions in force switch off.
- Parameter names before the arguments of a call (inlay hints; not when the argument is already that name). Turn off `editor.inlayHints.enabled` to hide them.
- Formatting with clang-format when it is installed: the project's `.clang-format`, or else the Visual Studio style the C/C++ extension uses.

**Always there**

- Where a name is used that no header read declares, the light bulb offers "Add #include", written the way the project's other files write it.
- `#include` lines are links and F12 opens the file; the other uses of a name in the file are highlighted; Alt+O switches between header and source (without the C/C++ extension).
- Lines the conditions in force do not compile are dimmed (when the C/C++ extension does not).

**Decided more accurately**

- The compiler is recognised from the build description (GCC, Arm Compiler 5 and 6, IAR and others), and the macros it defines decide `#if`.
- Calls written in a macro's argument that the expansion drops are not counted as calls.

## 0.21.1

**More macro values worked out**

- Worked out with the project's actual conditions and build files, so that a macro depending on the configuration (`CHIP_B_EN = BOARD_KIND == BOARD_KIND_B`) has a value too.
- When a type is itself a macro (`#define U32 unsigned long`), casts such as `(U32)0x10` are dropped correctly; a cast to a type of known width cuts the value to that width.
- For a macro defined in the headers of several chips, the definition read by the compilation units that read this file is chosen; failing that, the nearest folder.
- Where a variable or member is used and there is no single value, what can be worked out is, and the rest is left as an expression, such as `(void *)(0x400800 + ((U32)(gRing.Used[2] & 3) << 4))`. Expansion follows the C preprocessor's rules, `##` included.
- When there is no value, it says why: which name has several definitions, which macro has the wrong number of arguments.
- Alongside the C/C++ extension, IntelliSense shows the definition and its expansion, and Norn adds only a line with the value.

**What the conditions in force do not read is left out**

A header no compilation unit reads under the conditions in force (one included only from an `#if SOC == 2` that is certainly false, say) has its symbols left out of Project Symbols, symbol search, completion, Relation and the call hierarchy; Go to Definition and macro values use it only when there is nothing else. Under another set of conditions that reads it, they come back.

**Decided as IntelliSense decides**

When the conditions come from the build's own description (a DS-5 `.cproject`, the C/C++ extension's `c_cpp_properties.json`), a name it does not define and the sources do not define is taken as not defined, as the compiler and IntelliSense take it: `#ifdef _FEATURE_X_` takes the `#else` instead of being undecided. The macros a compiler defines itself (`__CC_ARM`, `__GNUC__`, `_WIN32` and the like) stay undecided.

**Headers chosen by compiler or chip no longer interfere**

When the branches of one `#if` each include a header (CMSIS choosing `cmsis_gcc.h` or `cmsis_iccarm.h` by compiler), the macros of one branch no longer apply to the other's header. STM32F4 HAL (with CMSIS) joins the projects checked against clang: definitions right went from 93.73% to 99.55%, calls found from 91.44% to 96.54%. git, Redis and binutils are unchanged.

**Faster completion**

Completion looks names up by prefix in a sorted list, and lets VS Code filter a complete result itself instead of asking again at every key.

## 0.21.0

**Macro values**

Hover over a macro or an enum constant to see its definition and its value: beside `#define BUF_Q3 BUF_Q(3)`, `= 4108 (0x100C)`, as for an enum constant.

- The macros it uses are expanded in turn, and worked out by the rules that decide `#if`.
- Casts such as `(U32)` are dropped; enum constants are counted as C counts them (one more than the one before, when no value is written).
- On a call of a macro with parameters (`BUF_Q(3)`), the arguments there are put in.
- For a macro with several conditional definitions, each is listed with its own value, marked when it holds only if an undecided `#if` is true.
- Where `sizeof`, a variable or a name with no definition is used, only the definition is shown.

**Completion**

As you type a name, the functions, macros, types and variables of Norn's index that match are offered beside the C/C++ extension's suggestions. Nothing needs building and no include path needs setting.

**Calls marked certain more accurately**

Most calls of macros reached through layers of macros are no longer marked uncertain; what is left depends on whether the build defines a switch, which the sources really cannot tell.

Among the cases fixed:

- The definitions in a header's own `#else`, when the header is included under an undecided `#if`, were taken as uncertain.
- Include guards not recognised: `#if !defined(G)`, something after the `#endif`, an `#include` before the guard; and the guard after a header the build generates and the project does not have.
- When an include could be one of several files of the same name, the folder the project's other files include from most is chosen, as an `-I` path would.
- A call and the macro's definition in the same undecided `#if`, or a call and the include of the header in the same undecided `#if` (a whole `.c` inside `#if FEATURE_EN`), are now certain.
- A call in a header is certain when no compilation unit reading it says the macro does not exist, instead of becoming uncertain everywhere because a few units cannot tell.

Against clang's view of the real builds, certain calls went from 99.23% to 99.29% on git and from 95.45% to 95.49% on binutils, Redis unchanged; the precision of certain calls stays above 99.6%. Indexing time and memory are unchanged.

**Other**

- Project Symbols lists prototypes and declarations apart from definitions.
- Go to Definition (context menu and F12) uses Norn's answer: on a variable, its declaration; on a function, its definition; on the definition, its prototype. Ctrl+F12 and Shift+F12 are Implementations and References.
- Fixed an occasional problem: two indexes built at once in the same process could disturb each other's condition results.

## 0.20.0

**C++**

C++ files (`.cpp`, `.cc`, `.cxx`, `.hpp`, `.hh` and the like) are indexed too, with the C files. Classes, methods, namespaces, templates, overrides, constructors, operator overloads, lambdas, `auto` and structured bindings are found, and members are shown with their class. Projects of C alone are unaffected: what only C++ needs is kept only when there are C++ symbols.

Against clang's view of the real builds:

| Project | Calls found | Certain | Certain and right |
|---|---|---|---|
| fmt | 74.96% | 61.06% | 96.44% |
| leveldb | 86.78% | 67.86% | 93.09% |
| bitcoin | 86.17% | 78.42% | 95.44% |

C++ is still less accurate than C, mostly missing constructors called through an implicit conversion and the chains of `operator<<` of test frameworks.

**Faster indexing**

- The first index of a large project is several times faster. Every compilation unit decided the `#if` of the same headers again, expanding macros that refer to each other again and again; a result is now reused while the macros its condition uses stay as they were.
- The Linux kernel about 5% faster (58 s to 55 s).
- Other C projects: speed, memory, index size and accuracy unchanged.

**`#if` worked out by C99's rules**

- Octal (`010` is 8; it was read as 10), hexadecimal, binary, the `u`/`l`/`ll` suffixes, and numbers out of range becoming unsigned.
- Character constants (`'A'`, `'\n'`, `'\x41'`), every operator at its precedence, `?:`, comparisons of signed with unsigned (`-1 > 0u` is true), short-circuit evaluation.
- Macros with parameters (`GIT_GNUC_PREREQ(4, 5)`) are worked out with their arguments.
- What C leaves undefined (division by zero, signed overflow, shifts out of range) and multi-character constants stay undecided.

## 0.19.12

- **References from Relation show in Context**: click a reference and Context shows the code around that line while the editor stays where it is. Double-click or Enter opens it; Ctrl+click opens it in the editor group beside.
- **Faster References**: the list comes straight from Norn's index (`si/references`), with each line's text. It used to go through every reference provider VS Code has, which with the C/C++ extension also searched the whole folder, and each file had to be opened in an editor to get its line's text.
- With the cursor in code the conditions switch off, References says why that code is not compiled, as the other views do.

## 0.19.11

- **Third-party notices**: `THIRD_PARTY_NOTICES.txt`, in the release and in the extension, covers all the software of others Norn contains: the 71 Rust crates the server links, the 10 npm packages the extension bundles, and the codicons icon font of the views (CC-BY-4.0). Each with its name, version, license, source and the authors' license text.
- Otherwise the same as 0.19.10.

## 0.19.10

**The kernel more accurate again**

Against clang's view of the real build (x86_64 defconfig), on the kernel:

| | 0.19.9 | 0.19.10 |
|---|---|---|
| Definitions found | 88.30% | **91.99%** |
| Calls found | 84.62% | **90.62%** |
| Certain and right | 96.59% | **98.62%** |

Redis, binutils and git the same or a little better; the kernel's indexing time and memory no worse.

**What changed**

- **Loop macros**: `for_each_online_cpu(i)`, `list_for_each_entry(...)` and the like, which expand to a `for`, confused the parser and lost much of the function after them (`schedule()` in `kernel/sched/core.c`, say). They are now read as loops.
- **`SYSCALL_DEFINEx(...)`**: the body after the macro belongs to the right function (`__do_sys_xxx`), and the wrappers `__x64_sys_xxx → __se_sys_xxx → __do_sys_xxx` are linked.
- **Macros with several definitions**: each definition is read at least once, none skipped for coming later (the `trace_xxx()` that tracepoints' `DEFINE_EVENT` makes, say).
- **Stubs and the real definition**: the real definition is now listed too when
  - the declaration and a stub are in the same header (`percpu_counter.h`);
  - the stub is in a header only some configurations include (`rcutiny.h`);
  - the stub is made by a macro (`pci_read_config_*` in `pci.h`).
- **Include paths**: of several architecture headers of the same name, the copies under `tools/` for other programs are no longer chosen (they linked `msleep` to the small C library there).

**Note**: the first opening after the upgrade builds the index again.

## 0.19.9

**Functions made by macros linked more accurately (checked on the Linux kernel)**

Against clang's view of the real build (x86_64 defconfig), on the kernel:

| | 0.19.8 | 0.19.9 |
|---|---|---|
| Definitions found | 85.83% | **88.30%** |
| Calls found | 81.82% | **84.62%** |
| Certain and right | 96.11% | **96.59%** |

**What changed**

- **Tracepoints**: functions such as `trace_xxx()`, made through several layers of `TRACE_EVENT`, are found and their calls linked. The kernel reads the same header several times under different `TRACE_EVENT` definitions, and Norn used to drop the one that makes `trace_xxx()`.
- **Macros like `guard(mutex)(m)`**: a macro that expands to a function's name, with the call's parentheses outside it, is a call (to `class_mutex_constructor`, say).
- **Header stubs and the real definition**: when the real definition is under an `#if` too (`_dev_info` under `#ifdef CONFIG_PRINTK`), both are listed. Every `dev_info()` used to lead to the stub alone.

**Fixed**

- When the extension restarted without the window reloading (after an update, say), the lock buttons of Relation and Context could still show "locked" when they were not. They now always start unlocked, as the buttons say.

## 0.19.8

**Closer to what is really compiled (checked on the Linux kernel)**

Against clang's view of the real build (x86_64 defconfig), on the kernel:

| | 0.19.7 | 0.19.8 |
|---|---|---|
| Calls found | 79.22% | **81.82%** |
| Found and certain | 56.10% | **59.03%** |
| Certain and right | 94.35% | **96.11%** |

**What changed**

- A declaration under `#ifdef CONFIG_X` in a header with a stub under `#else`: when the condition cannot be decided, the real definition in the `.c` is listed beside the stub. For functions and macros alike.
- Other programs' headers are no longer taken as the project's own. The kernel's `tools/` are separate user-space programs, and were mistaken for it, linking calls such as `kfree` wrongly.
- A `static` function in a header is seen only by the files that include it.
- A macro holds only where it is seen:
  - one defined in a `.c` only in that file;
  - one in a header only in the files that include it, after its definition.

**Note**: the first opening after the upgrade builds the index again.

## 0.19.7

- **Fixed**: a macro whose value is an expression was not worked out. `#define ENABLE_SELF_TEST (0 && ENABLE_OPT && ...)` now comes to 0 by the rules of `#if`, the code under it is taken as not compiled, and it no longer shows in Relation.
- **Fixed**: macro values longer than 120 characters were not kept; any length is now kept whole.
- **New setting** `"undecided": "off"` (optional, off by default): every macro with no known value is taken as not defined. By default a branch that cannot be decided is kept both ways.

## 0.19.6

- **New**: a call inside an `#if` the conditions cannot decide is marked in orange in Relation, "under #if (OPTION_A)", naming the `#if` it depends on. Set that macro in Compile Conditions to settle it.
- **New**: the line above a function says how many callers depend on an undecided `#if`: "3 callers (1 only if an undecided #if)".
- **Note**: the first opening after the upgrade builds the index again.

## 0.19.5

- **Fixed**: with the cursor in code an `#if` switches off, the name under it was looked up where it is compiled, as if the switched-off code had calls. Now:
  - Relation and Context say "Not compiled: line N switched off by the compile conditions in force";
  - Go to Definition and Find References find nothing.
- **Note**: the first opening after the upgrade builds the index again.

## 0.19.4

- **Fixed**: the icons of Project Symbols, Relation and Context were missing. Since the packaging changed in 0.19.0 the icon font was left out of the package, in 0.19.0 to 0.19.3.
- Two checks before a release: the package's contents are checked, and the unpacked package is run in VS Code. A package missing a file it needs is not released.

## 0.19.3

- **Faster start**: starting from the saved index no longer works out the macro sets again or reads every source file. The kernel, from start to a complete index: 8.7–9.2 s to 5.6–6.2 s.
- **Fixed**: on Windows, reading a file updates its last access time, which VS Code reported as a change, so unchanged files were parsed again (458 on first opening git). Files whose content has not changed are no longer read again.
- **Fixed**: files other than .c/.h brought in only by `#include` (`.def`, say) were not added or removed in a sync.

## 0.19.2

- **New** command **Norn: Search Symbols…**: search by fragments of a name or its initials, with the name under the cursor typed.
- **Fixed**: setting descriptions still had the old name "si".
