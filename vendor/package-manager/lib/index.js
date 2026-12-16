var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.ts
import { Service } from "cordis";
import { existsSync as existsSync2 } from "node:fs";
import { readFile as readFile5, writeFile as writeFile2 } from "node:fs/promises";
import { dirname as dirname3, join as join5, resolve as resolve9 } from "node:path";
import { fileURLToPath } from "node:url";
import z from "schemastery";

// src/agent.ts
import { readFile as readFile3 } from "node:fs/promises";
import { resolve as resolve7 } from "node:path";

// src/process.ts
import { spawn } from "node:child_process";
import { accessSync, constants, existsSync, statSync } from "node:fs";
import { basename, delimiter, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
function getPathKey(env) {
  if (process.platform !== "win32") return "PATH";
  return Object.keys(env).find((key) => key.toUpperCase() === "PATH") ?? "Path";
}
__name(getPathKey, "getPathKey");
function isBerryBin(dir) {
  if (!/^xfs-[0-9a-f]+$/.test(basename(dir))) return false;
  return ["yarn", "node"].every((name) => existsSync(join(dir, name)) || existsSync(join(dir, `${name}.cmd`)));
}
__name(isBerryBin, "isBerryBin");
function createEnv(base = process.env) {
  const env = { ...base };
  for (const key of Object.keys(env)) {
    if (/^npm_(package_|lifecycle_|config_user_agent$|execpath$|node_execpath$|command$)/.test(key)) {
      delete env[key];
    }
  }
  const berryBin = env.BERRY_BIN_FOLDER;
  for (const key of ["BERRY_BIN_FOLDER", "PROJECT_CWD", "INIT_CWD"]) {
    delete env[key];
  }
  const pathKey = getPathKey(env);
  env[pathKey] = env[pathKey]?.split(delimiter).filter((dir) => dir !== berryBin && !isBerryBin(dir)).join(delimiter);
  env.COREPACK_ENABLE_DOWNLOAD_PROMPT = "0";
  return env;
}
__name(createEnv, "createEnv");
function isExecutable(file) {
  try {
    if (!statSync(file).isFile()) return false;
    if (process.platform !== "win32") accessSync(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}
__name(isExecutable, "isExecutable");
function which(command, env) {
  const dirs = env[getPathKey(env)]?.split(delimiter) ?? [];
  const exts = process.platform === "win32" ? (env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean) : [""];
  for (const dir of dirs) {
    if (!dir) continue;
    for (const ext of exts) {
      const file = join(dir, command + ext);
      if (isExecutable(file)) return file;
    }
  }
}
__name(which, "which");
var RunError = class extends Error {
  constructor(message, output, code) {
    super(message);
    this.output = output;
    this.code = code;
  }
  output;
  code;
  static {
    __name(this, "RunError");
  }
};
Object.defineProperty(RunError.prototype, "name", {
  value: "RunError",
  writable: true,
  configurable: true
});
var KILL_DELAY = 5e3;
function hasGroup(pid) {
  try {
    process.kill(-pid, 0);
    return true;
  } catch {
    return false;
  }
}
__name(hasGroup, "hasGroup");
async function killTree(child) {
  const pid = child.pid;
  if (!pid) return;
  if (process.platform === "win32") {
    await new Promise((resolve10) => {
      spawn("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore", windowsHide: true }).on("close", () => resolve10()).on("error", () => resolve10());
    });
    return;
  }
  try {
    process.kill(-pid, "SIGTERM");
  } catch {
    return;
  }
  const start = Date.now();
  let killed = false;
  while (hasGroup(pid)) {
    const elapsed = Date.now() - start;
    if (elapsed >= 2 * KILL_DELAY) return;
    if (!killed && elapsed >= KILL_DELAY) {
      killed = true;
      try {
        process.kill(-pid, "SIGKILL");
      } catch {
      }
    }
    await sleep(100);
  }
}
__name(killTree, "killTree");
function run(file, args, options) {
  const { cwd, env, signal, timeout, limit = 65536, onOutput } = options;
  const shell = process.platform === "win32" && /\.(cmd|bat)$/i.test(file);
  return new Promise((resolve10, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const child = spawn(shell ? `"${file}"` : file, args, {
      cwd,
      env,
      shell,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      // a process group, so that the whole tree can be terminated
      detached: process.platform !== "win32"
    });
    let stdout = "";
    let output = "";
    let failure;
    let killing;
    let timer;
    const terminate = /* @__PURE__ */ __name((reason) => {
      failure ??= reason;
      killing ??= killTree(child);
    }, "terminate");
    const refresh = /* @__PURE__ */ __name(() => {
      if (!timeout) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        terminate(new RunError(`${file} produced no output for ${timeout}ms`, output));
      }, timeout);
    }, "refresh");
    const onAbort = /* @__PURE__ */ __name(() => terminate(signal.reason), "onAbort");
    signal?.addEventListener("abort", onAbort, { once: true });
    refresh();
    const append = /* @__PURE__ */ __name((chunk) => {
      output = (output + chunk).slice(-limit);
      onOutput?.(chunk);
      refresh();
    }, "append");
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      stdout = (stdout + chunk).slice(-limit);
      append(chunk);
    });
    child.stderr.setEncoding("utf8").on("data", append);
    child.on("error", (error) => {
      failure ??= error;
      if (child.pid === void 0) {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
        reject(failure);
      }
    });
    child.on("close", async (code, signalName) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      if (failure) {
        await killing;
        return reject(failure);
      }
      if (code === 0) return resolve10({ stdout, output });
      const status = code === null ? `signal ${signalName}` : `code ${code}`;
      reject(new RunError(`${file} ${args.join(" ")} exited with ${status}
${output}`, output, code));
    });
  });
}
__name(run, "run");

// src/readers/npm.ts
import { resolve as resolve3 } from "node:path";

// src/files.ts
import { realpath as realpathCallback } from "node:fs";
import { readFile, realpath as realpathNative } from "node:fs/promises";
import { basename as basename2, dirname, isAbsolute, join as join2, relative, resolve, sep } from "node:path";
import { promisify } from "node:util";
var realpath = promisify(realpathCallback);
function isWithin(path, dir) {
  const rel = relative(dir, path);
  return rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}
__name(isWithin, "isWithin");
async function createRootSpelling(realRoot) {
  const nativeRoot = await realpathNative(realRoot).catch(() => realRoot);
  return (path) => {
    for (const from of [realRoot, nativeRoot]) {
      if (isWithin(path, from)) return join2(realRoot, relative(from, path));
    }
    return path;
  };
}
__name(createRootSpelling, "createRootSpelling");
async function readText(path) {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT" || error?.code === "ENOTDIR") return;
    throw error;
  }
}
__name(readText, "readText");
function parseManifest(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return;
  }
  if (typeof data !== "object" || !data) return;
  const { name, version } = data;
  return {
    name: typeof name === "string" ? name : void 0,
    version: typeof version === "string" ? version : void 0
  };
}
__name(parseManifest, "parseManifest");
function createManifestReader() {
  const manifests = /* @__PURE__ */ new Map();
  const readManifest = /* @__PURE__ */ __name((dir) => {
    let manifest = manifests.get(dir);
    if (!manifest) {
      manifests.set(dir, manifest = readText(resolve(dir, "package.json")).then((text) => text ? parseManifest(text) : void 0));
    }
    return manifest;
  }, "readManifest");
  const readName = /* @__PURE__ */ __name(async (dir) => (await readManifest(dir))?.name, "readName");
  return { readManifest, readName };
}
__name(createManifestReader, "createManifestReader");
async function createLocator(root) {
  const realRoot = await realpath(root).catch(() => resolve(root));
  const parents = /* @__PURE__ */ new Map();
  return async (location, local) => {
    const path = resolve(root, location);
    const fallback = resolve(realRoot, location);
    if (local) return realpath(path).catch(() => fallback);
    const parent = dirname(path);
    let real = parents.get(parent);
    if (!real) parents.set(parent, real = realpath(parent).catch(() => dirname(fallback)));
    return join2(await real, basename2(path));
  };
}
__name(createLocator, "createLocator");

// src/state.ts
import { relative as relative2, resolve as resolve2, sep as sep2 } from "node:path";
function splitName(spec) {
  const index = spec.indexOf("@", spec.startsWith("@") ? 1 : 0);
  if (index <= 0) return [spec, ""];
  return [spec.slice(0, index), spec.slice(index + 1)];
}
__name(splitName, "splitName");
function nameOf(location) {
  const index = location.lastIndexOf("node_modules/");
  return index < 0 ? location : location.slice(index + "node_modules/".length);
}
__name(nameOf, "nameOf");
function createIsolatedState(realRoot) {
  const state = /* @__PURE__ */ new Map();
  const add = /* @__PURE__ */ __name((path, { name, version, realpath: realpath3, local }) => {
    const location = relative2(realRoot, path).split(sep2).join("/");
    state.set(location, { name, version, resolution: local ? `link:${realpath3}` : realpath3, local, realpath: realpath3 });
  }, "add");
  return { state, add };
}
__name(createIsolatedState, "createIsolatedState");
function diffState(root, before, after) {
  const diff = { added: [], removed: [], updated: [] };
  const locations = [.../* @__PURE__ */ new Set([...before.keys(), ...after.keys()])].sort();
  for (const location of locations) {
    const change = {
      name: nameOf(location),
      path: resolve2(root, location),
      before: before.get(location),
      after: after.get(location)
    };
    if (!change.before) {
      diff.added.push(change);
    } else if (!change.after) {
      diff.removed.push(change);
    } else if (change.after.local || change.before.resolution !== change.after.resolution) {
      diff.updated.push(change);
    } else if (change.before.realpath !== change.after.realpath) {
      diff.updated.push(change);
    }
  }
  return diff;
}
__name(diffState, "diffState");

// src/readers/npm.ts
async function readNpmState(root) {
  const state = /* @__PURE__ */ new Map();
  const text = await readText(resolve3(root, "node_modules/.package-lock.json"));
  if (!text) return state;
  const packages = JSON.parse(text).packages ?? {};
  const locate = await createLocator(root);
  const { readName } = createManifestReader();
  const identify = /* @__PURE__ */ __name((location) => {
    const entry = packages[location];
    const own = entry.integrity ?? entry.resolved ?? `${entry.name ?? nameOf(location)}@${entry.version}`;
    const local = !entry.integrity && !!entry.resolved?.startsWith("file:");
    const index = location.lastIndexOf("/node_modules/");
    if (!entry.inBundle || index < 0) return { resolution: own, local };
    const bundler = location.slice(0, index);
    if (!bundler.includes("node_modules/") || !packages[bundler]) return { resolution: own, local: true };
    const outer = identify(bundler);
    return { resolution: `${own} ${outer.resolution}`, local: local || outer.local };
  }, "identify");
  for (const [location, entry] of Object.entries(packages)) {
    if (!location.includes("node_modules/")) continue;
    if (entry.link) {
      const name = packages[entry.resolved]?.name ?? await readName(resolve3(root, entry.resolved)) ?? nameOf(location);
      state.set(location, { name, resolution: `link:${entry.resolved}`, local: true, realpath: await locate(location, true) });
      continue;
    }
    const identity = identify(location);
    state.set(location, { name: entry.name ?? nameOf(location), version: entry.version, ...identity, realpath: await locate(location, identity.local) });
  }
  return state;
}
__name(readNpmState, "readNpmState");

// src/readers/pnpm.ts
import { readlink } from "node:fs/promises";
import { isAbsolute as isAbsolute2, join as join3, posix, relative as relative3, resolve as resolve4, sep as sep3 } from "node:path";
import { parse } from "yaml";

// src/version.ts
function compareVersions(a, b) {
  const parts = /* @__PURE__ */ __name((version) => version.split(/[-+]/)[0].split(".").map(Number), "parts");
  const [x, y] = [parts(a), parts(b)];
  for (let index = 0; index < 3; index++) {
    const diff = (x[index] || 0) - (y[index] || 0);
    if (diff) return diff;
  }
  return 0;
}
__name(compareVersions, "compareVersions");
function isInRange(version, [min, max]) {
  return compareVersions(version, min) >= 0 && compareVersions(version, max) < 0;
}
__name(isInRange, "isInRange");

// src/readers/pnpm-path.ts
import { createHash } from "node:crypto";
var RESERVED_VERSION_PREFIXES = /* @__PURE__ */ new Set([
  "bitbucket",
  "catalog",
  "custom",
  "file",
  "git",
  "github",
  "gitlab",
  "http",
  "https",
  "jsr",
  "link",
  "npm",
  "runtime",
  "ssh",
  "workspace"
]);
var SEMVER = /^v?\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/;
function parseRegistryQualifiedVersion(version) {
  const index = version.indexOf(":");
  if (index < 1) return;
  const registry = version.slice(0, index);
  if (RESERVED_VERSION_PREFIXES.has(registry) || !/^[A-Z][\w.-]*$/i.test(registry)) return;
  const qualified = version.slice(index + 1);
  if (SEMVER.test(qualified)) return qualified;
}
__name(parseRegistryQualifiedVersion, "parseRegistryQualifiedVersion");
function refToRelative(reference, alias) {
  if (reference[0] === "@") return reference;
  const atIndex = reference.indexOf("@");
  if (atIndex === -1) return `${alias}@${reference}`;
  const colonIndex = reference.indexOf(":");
  const bracketIndex = reference.indexOf("(");
  if ((colonIndex === -1 || atIndex < colonIndex) && (bracketIndex === -1 || atIndex < bracketIndex)) return reference;
  return `${alias}@${reference}`;
}
__name(refToRelative, "refToRelative");
function parseDepPath(depPath) {
  const id = depPath.replace(/^\//, "");
  const index = id.indexOf("@", 1);
  if (index === -1) return;
  const name = id.slice(0, index);
  const raw = id.slice(index + 1);
  const paren = raw.indexOf("(");
  const version = paren === -1 ? raw : raw.slice(0, paren);
  return {
    name,
    version: SEMVER.test(version) ? version : parseRegistryQualifiedVersion(version),
    local: version.startsWith("file:")
  };
}
__name(parseDepPath, "parseDepPath");
var HASH_SUFFIX_LENGTH = 33;
function createDepPathToFilename(version) {
  const escapesTrailing = compareVersions(version, "11.28.0") >= 0;
  const escapesAmbiguously = compareVersions(version, "11.28.5") >= 0;
  const unescaped = /* @__PURE__ */ __name((depPath) => {
    if (depPath.startsWith("file:")) return depPath.replace(":", "+");
    if (depPath[0] === "/") depPath = depPath.slice(1);
    return depPath;
  }, "unescaped");
  const isAmbiguous = /* @__PURE__ */ __name((depPath) => {
    const id = depPath.split("(", 1)[0].replace(/^\//, "");
    const isFile = id.startsWith("file:");
    const separator = id.indexOf("@", 1);
    if (!isFile && separator === -1) return false;
    const version2 = isFile ? id : id.slice(separator + 1);
    const schemeEnd = version2.indexOf(":");
    if (schemeEnd === -1 || parseRegistryQualifiedVersion(version2) !== void 0) return false;
    return /[+\\:*?"<>|#]/.test(version2.slice(schemeEnd + 1).replace(/^\/\//, ""));
  }, "isAmbiguous");
  return (depPath, maxLength) => {
    let filename = unescaped(depPath).replace(/[\\/:*?"<>|#]/g, "+");
    if (filename.includes("(")) {
      filename = filename.replace(/\)$/, "").replace(/\)\(|\(|\)/g, "_");
    }
    const ambiguous = escapesAmbiguously && isAmbiguous(depPath);
    const hashInput = ambiguous ? depPath : filename;
    let trailing = false;
    if (escapesTrailing) {
      const end = filename.length - /[. ]*$/.exec(filename)[0].length;
      trailing = end < filename.length;
      if (trailing) filename = filename.slice(0, end) + "+".repeat(filename.length - end);
    }
    if (ambiguous || trailing || filename.length > maxLength || filename !== filename.toLowerCase() && !filename.startsWith("file+")) {
      const hash = createHash("sha256").update(hashInput).digest("hex").slice(0, 32);
      return `${filename.slice(0, maxLength - HASH_SUFFIX_LENGTH)}_${hash}`;
    }
    return filename;
  };
}
__name(createDepPathToFilename, "createDepPathToFilename");
function mayBeFileDirectory(directory, maxLength) {
  if (/^file\+|@file\+/.test(directory)) return true;
  const hashed = /^(.*)_[0-9a-f]{32}$/.exec(directory);
  return !!hashed && hashed[1].length >= maxLength - HASH_SUFFIX_LENGTH;
}
__name(mayBeFileDirectory, "mayBeFileDirectory");

// src/readers/pnpm.ts
var PNPM_ISOLATED_VERSIONS = ["10.0.0", "12.0.0"];
async function readRecords(root) {
  const [modulesText, lockText] = await Promise.all([
    readText(join3(root, "node_modules/.modules.yaml")),
    readText(join3(root, "node_modules/.pnpm/lock.yaml"))
  ]);
  return {
    // pnpm 11 writes `.modules.yaml` in JSON, which is also YAML
    modules: modulesText ? parse(modulesText) ?? {} : void 0,
    lock: lockText ? parse(lockText) ?? {} : void 0
  };
}
__name(readRecords, "readRecords");
function referenceOf(dependency) {
  return typeof dependency === "string" ? dependency : dependency?.version;
}
__name(referenceOf, "referenceOf");
var DEPENDENCY_FIELDS = ["dependencies", "devDependencies", "optionalDependencies"];
async function readPnpmHoistedState(root) {
  const state = /* @__PURE__ */ new Map();
  const { modules, lock = {} } = await readRecords(root);
  if (!modules) return state;
  const packages = lock.packages ?? {};
  const locate = await createLocator(root);
  const { readName } = createManifestReader();
  for (const [depPath, locations] of Object.entries(modules.hoistedLocations ?? {})) {
    const key = depPath.replace(/\(.*$/, "");
    const [name, version] = splitName(key);
    const resolution = packages[key]?.resolution;
    const local = resolution?.type === "directory" || /^(file|link):/.test(version);
    for (const location of locations) {
      state.set(location, {
        name,
        version: version.includes(":") ? void 0 : version,
        resolution: `${depPath} ${JSON.stringify(resolution ?? null)}`,
        local,
        realpath: await locate(location, local)
      });
    }
  }
  for (const [importer, data] of Object.entries(lock.importers ?? {})) {
    for (const field of DEPENDENCY_FIELDS) {
      for (const [name, dependency] of Object.entries(data?.[field] ?? {})) {
        const reference = referenceOf(dependency);
        if (!reference?.startsWith("link:")) continue;
        const location = posix.join(importer, "node_modules", name);
        const target = resolve4(root, importer, reference.slice(5));
        state.set(location, { name: await readName(target) ?? name, resolution: reference, local: true, realpath: await locate(location, true) });
      }
    }
  }
  return state;
}
__name(readPnpmHoistedState, "readPnpmHoistedState");
function createPatternMatcher(patterns) {
  const matchers = patterns.map((pattern) => {
    const ignore = pattern.startsWith("!");
    if (ignore) pattern = pattern.slice(1);
    const regexp = new RegExp(`^${pattern.replace(/[|\\{}()[\]^$+?.]/g, "\\$&").replace(/\*/g, ".*")}$`);
    return { ignore, match: /* @__PURE__ */ __name((input) => regexp.test(input), "match") };
  });
  if (!matchers.some(({ ignore }) => !ignore)) {
    return (input) => matchers.length > 0 && !matchers.some(({ match }) => match(input));
  }
  return (input) => {
    let matched = false;
    for (const { ignore, match } of matchers) {
      if (ignore) {
        if (match(input)) matched = false;
      } else if (!matched && match(input)) {
        matched = true;
      }
    }
    return matched;
  };
}
__name(createPatternMatcher, "createPatternMatcher");
function createHoistTypeGetter(publicPatterns, privatePatterns) {
  const isPublic = createPatternMatcher(publicPatterns);
  const isPrivate = createPatternMatcher(privatePatterns);
  return (alias) => isPublic(alias) ? "public" : isPrivate(alias) ? "private" : void 0;
}
__name(createHoistTypeGetter, "createHoistTypeGetter");
function createVirtualStore(store, version, modules, lock) {
  const toFilename = version ? createDepPathToFilename(version) : void 0;
  const maxLength = modules.virtualStoreDirMaxLength;
  const skipped = new Set(modules.skipped);
  const entries = /* @__PURE__ */ new Map();
  const describe = /* @__PURE__ */ __name((depPath) => {
    if (entries.has(depPath)) return entries.get(depPath);
    let entry;
    const parsed = toFilename && parseDepPath(depPath);
    if (parsed) {
      const directory = toFilename(depPath, maxLength);
      const dependenciesLocation = join3(store, directory, "node_modules");
      const { name, version: version2, local } = parsed;
      entry = { directory, dependenciesLocation, target: { name, version: version2, realpath: join3(dependenciesLocation, name), local } };
    }
    entries.set(depPath, entry);
    return entry;
  }, "describe");
  let localByDirectory;
  const getLocalByDirectory = /* @__PURE__ */ __name(() => {
    if (localByDirectory) return localByDirectory;
    localByDirectory = /* @__PURE__ */ new Map();
    for (const depPath of /* @__PURE__ */ new Set([...Object.keys(lock.snapshots ?? {}), ...Object.keys(lock.packages ?? {})])) {
      const entry = describe(depPath);
      if (entry) localByDirectory.set(entry.directory, entry.target.local);
    }
    return localByDirectory;
  }, "getLocalByDirectory");
  return {
    /** the installed store entry of a dependency path */
    getEntry: /* @__PURE__ */ __name((depPath) => skipped.has(depPath) ? void 0 : describe(depPath), "getEntry"),
    /**
     * Whether a package at a real directory is local. This holds for:
     *
     * - a directory outside the store, e.g. a `link:` target;
     * - a store entry of a `file:` dependency, judged by the dependency path
     *   of the lockfile that names the entry, and otherwise by its name, so
     *   that an entry of unknown source is local.
     *
     * The real directory is given in the spelling of the project root.
     */
    isLocal(realDir) {
      const rel = relative3(store, realDir);
      if (!rel || !isWithin(realDir, store)) return true;
      const directory = rel.split(sep3)[0];
      return getLocalByDirectory().get(directory) ?? mayBeFileDirectory(directory, maxLength);
    }
  };
}
__name(createVirtualStore, "createVirtualStore");
async function readPnpmIsolatedState(root) {
  const realRoot = await realpath(root).catch(() => resolve4(root));
  const { state, add } = createIsolatedState(realRoot);
  const modulesDir = join3(realRoot, "node_modules");
  const [{ modules, lock }, workspaceStateText] = await Promise.all([
    readRecords(realRoot),
    readText(join3(modulesDir, ".pnpm-workspace-state-v1.json"))
  ]);
  if (!lock) return state;
  let version;
  if (modules) {
    version = /^pnpm@(\d+\.\d+\.\d+)/.exec(modules.packageManager ?? "")?.[1];
    if (!version || !isInRange(version, PNPM_ISOLATED_VERSIONS)) {
      const [min, max] = PNPM_ISOLATED_VERSIONS;
      const writer = modules.packageManager ?? "an unknown agent";
      throw new Error(`${join3(modulesDir, ".modules.yaml")} is written by ${writer}, only pnpm >=${min} <${max} is supported`);
    }
  }
  const settings = modules ?? {};
  const workspaceState = workspaceStateText ? JSON.parse(workspaceStateText) : {};
  const importers = lock.importers ?? {};
  const toRoot = await createRootSpelling(realRoot);
  const virtualStoreDir = resolve4(modulesDir, settings.virtualStoreDir ?? ".pnpm");
  const storeDir = toRoot(await realpath(virtualStoreDir).catch(() => virtualStoreDir));
  const store = createVirtualStore(storeDir, version, settings, lock);
  const manifests = createManifestReader();
  const includesOptional = settings.included?.optionalDependencies !== false;
  const importerFields = DEPENDENCY_FIELDS.filter((field) => includesOptional || field !== "optionalDependencies");
  const snapshotFields = ["dependencies", "optionalDependencies"].filter((field) => includesOptional || field !== "optionalDependencies");
  const projects = /* @__PURE__ */ new Map();
  for (const [dir, { name }] of Object.entries(workspaceState.projects ?? {})) {
    if (typeof name === "string") projects.set(toRoot(resolve4(dir)), name);
  }
  const mayLinkAbsolute = process.platform === "win32";
  const resolvedStores = /* @__PURE__ */ new Map();
  const getEntryTarget = /* @__PURE__ */ __name(async (location, depPath) => {
    const target = store.getEntry(depPath)?.target;
    if (!target || !mayLinkAbsolute) return target;
    const linkTarget = await readlink(location).catch(() => void 0);
    if (linkTarget === void 0 || !isAbsolute2(linkTarget)) return target;
    const path = resolve4(linkTarget);
    if (relative3(target.realpath, toRoot(path))) {
      return { ...target, realpath: await realpath(location).catch(() => path) };
    }
    const prefix = resolve4(path, relative3(target.realpath, storeDir));
    let realStore = resolvedStores.get(prefix);
    if (!realStore) resolvedStores.set(prefix, realStore = realpath(prefix).catch(() => prefix));
    return { ...target, realpath: join3(await realStore, relative3(prefix, path)) };
  }, "getEntryTarget");
  const getLinked = /* @__PURE__ */ __name(async (location, path, alias) => {
    const realDir = await realpath(location).catch(() => realpath(path)).catch(() => path);
    const name = projects.get(toRoot(realDir)) ?? await manifests.readName(realDir) ?? alias;
    return { name, realpath: realDir, local: true };
  }, "getLinked");
  const fromRecords = /* @__PURE__ */ __name((location, dir, alias, reference) => {
    if (typeof reference !== "string") return;
    if (reference.startsWith("link:")) return getLinked(location, resolve4(dir, reference.slice(5)), alias);
    return getEntryTarget(location, refToRelative(reference, alias));
  }, "fromRecords");
  const fromLink = /* @__PURE__ */ __name(async (location, alias) => {
    const realDir = await realpath(location).catch(() => void 0);
    if (!realDir) return;
    const manifest = await manifests.readManifest(realDir);
    return {
      name: manifest?.name ?? alias,
      version: manifest?.version,
      realpath: realDir,
      local: store.isLocal(toRoot(realDir))
    };
  }, "fromLink");
  const tasks = [];
  const addLink = /* @__PURE__ */ __name((location, target) => {
    tasks.push(Promise.resolve(target).then((target2) => {
      if (target2) add(location, target2);
    }));
  }, "addLink");
  const filtered = workspaceState.filteredInstall === true;
  for (const [id, importer] of Object.entries(importers)) {
    const dir = resolve4(realRoot, id);
    for (const field of importerFields) {
      for (const [alias, dependency] of Object.entries(importer?.[field] ?? {})) {
        const location = join3(dir, "node_modules", alias);
        addLink(location, filtered ? fromLink(location, alias) : fromRecords(location, dir, alias, referenceOf(dependency)));
      }
    }
  }
  for (const [depPath, snapshot2] of Object.entries(lock.snapshots ?? {})) {
    const entry = store.getEntry(depPath);
    if (!entry) continue;
    add(entry.target.realpath, entry.target);
    for (const field of snapshotFields) {
      for (const [alias, reference] of Object.entries(snapshot2?.[field] ?? {})) {
        if (alias === entry.target.name) continue;
        const location = join3(entry.dependenciesLocation, alias);
        addLink(location, fromRecords(location, realRoot, alias, reference));
      }
    }
  }
  const hoistFolder = /* @__PURE__ */ __name((type) => type === "public" ? modulesDir : join3(storeDir, "node_modules"), "hoistFolder");
  if (version && compareVersions(version, "11.0.0") < 0 && workspaceState.settings?.hoistWorkspacePackages) {
    const getHoistType = createHoistTypeGetter(settings.publicHoistPattern ?? [], settings.hoistPattern ?? []);
    const taken = new Set([
      ...DEPENDENCY_FIELDS.flatMap((field) => Object.entries(importers["."]?.[field] ?? {}).filter(([, dependency]) => !String(referenceOf(dependency)).startsWith("link:")).map(([alias]) => alias)),
      ...Object.values(settings.hoistedDependencies ?? {}).flatMap((aliases) => Object.keys(aliases ?? {}))
    ].map((alias) => alias.toLowerCase()));
    for (const [dir, name] of projects) {
      if (dir === realRoot || taken.has(name.toLowerCase())) continue;
      const type = getHoistType(name);
      if (!type) continue;
      const location = join3(hoistFolder(type), name);
      addLink(location, filtered ? fromLink(location, name) : getLinked(location, dir, name));
    }
  }
  for (const [key, aliases] of Object.entries(settings.hoistedDependencies ?? {})) {
    for (const [alias, type] of Object.entries(aliases ?? {})) {
      const location = join3(hoistFolder(type), alias);
      addLink(location, Object.hasOwn(importers, key) ? getLinked(location, resolve4(realRoot, key), alias) : getEntryTarget(location, key));
    }
  }
  await Promise.all(tasks);
  return state;
}
__name(readPnpmIsolatedState, "readPnpmIsolatedState");

// src/readers/yarn-berry.ts
import { readFile as readFile2 } from "node:fs/promises";
import { join as join4, relative as relative4, resolve as resolve5 } from "node:path";
import { deserialize } from "node:v8";
import { gunzipSync } from "node:zlib";
import { parse as parse2 } from "yaml";
var YARN_PNPM_LINKER_VERSIONS = ["3.2.0", "5.0.0"];
function devirtualize(reference) {
  return reference.replace(/^virtual:[^#]*#/, "");
}
__name(devirtualize, "devirtualize");
async function readYarnBerryHoistedState(root) {
  const state = /* @__PURE__ */ new Map();
  const text = await readText(resolve5(root, "node_modules/.yarn-state.yml"));
  if (!text) return state;
  const data = parse2(text) ?? {};
  const locate = await createLocator(root);
  const { readName } = createManifestReader();
  for (const [locator, entry] of Object.entries(data)) {
    if (locator === "__metadata") continue;
    const [ident, raw] = splitName(locator);
    const reference = devirtualize(raw);
    const local = /^(workspace|file|link|portal):/.test(reference);
    const version = reference.startsWith("npm:") ? reference.slice(4).split("::")[0] : void 0;
    for (const location of entry?.locations ?? []) {
      if (!location) continue;
      const name = local ? await readName(resolve5(root, location)) ?? ident : ident;
      state.set(location, { name, version, resolution: locator, local, realpath: await locate(location, local) });
    }
  }
  return state;
}
__name(readYarnBerryHoistedState, "readYarnBerryHoistedState");
var PNPM_LINKER_KEY = JSON.stringify({ name: "PnpmLinker", version: 3 });
var PNPM_INSTALLER_KEY = JSON.stringify({ name: "PnpmInstaller", version: 2 });
function readPnpmLinkerData(data, installStatePath) {
  const linker = data.linkersCustomData?.get(PNPM_LINKER_KEY);
  if (linker) return { paths: linker.pathsByLocator, linksStoreEntries: true };
  const installer = data.installersCustomData?.get(PNPM_INSTALLER_KEY);
  if (installer) {
    const paths = /* @__PURE__ */ new Map();
    for (const [locatorHash, location] of installer.pathByLocator) {
      paths.set(locatorHash, { packageLocation: location, dependenciesLocation: `${location}/node_modules` });
    }
    return { paths, linksStoreEntries: false };
  }
  const keys = [...data.linkersCustomData?.keys() ?? [], ...data.installersCustomData?.keys() ?? []].join(", ") || "none";
  throw new Error(`${installStatePath} has no data of a supported pnpm linker, found ${keys}`);
}
__name(readPnpmLinkerData, "readPnpmLinkerData");
function fromPortablePath(path) {
  if (process.platform !== "win32") return path;
  const drive = /^\/([a-zA-Z]:.*)$/.exec(path);
  if (drive) return drive[1].replace(/\//g, "\\");
  const unc = /^\/unc\/(.*)$/.exec(path);
  if (unc) return `\\\\${unc[1].replace(/\//g, "\\")}`;
  return path.replace(/\//g, "\\");
}
__name(fromPortablePath, "fromPortablePath");
function stringifyIdent(ident) {
  return ident.scope ? `@${ident.scope}/${ident.name}` : ident.name;
}
__name(stringifyIdent, "stringifyIdent");
async function readYarnBerryIsolatedState(root, installStatePath) {
  const realRoot = await realpath(root).catch(() => resolve5(root));
  const { state, add } = createIsolatedState(realRoot);
  let buffer;
  try {
    buffer = await readFile2(installStatePath);
  } catch (error) {
    if (error?.code === "ENOENT") return state;
    throw error;
  }
  let data;
  try {
    data = deserialize(gunzipSync(buffer));
  } catch (cause) {
    throw new Error(`${installStatePath} cannot be read, it may be written by a newer version of Node.js`, { cause });
  }
  const { paths, linksStoreEntries } = readPnpmLinkerData(data, installStatePath);
  const packages = data.storedPackages;
  const resolutions = data.storedResolutions;
  const byReference = /* @__PURE__ */ new Map();
  for (const pkg of packages.values()) byReference.set(`${pkg.identHash}#${pkg.reference}`, pkg);
  const { readName } = createManifestReader();
  const isWorkspace = /* @__PURE__ */ __name((pkg) => devirtualize(pkg.reference).startsWith("workspace:"), "isWorkspace");
  const locationOf = /* @__PURE__ */ __name((pkg) => fromPortablePath(paths.get(pkg.locatorHash).packageLocation), "locationOf");
  const targets = /* @__PURE__ */ new Map();
  const getTarget = /* @__PURE__ */ __name((pkg) => {
    let target = targets.get(pkg.locatorHash);
    if (!target) {
      targets.set(pkg.locatorHash, target = (async () => {
        const local = pkg.linkType === "SOFT";
        const location = locationOf(pkg);
        const realDir = local ? await realpath(location).catch(() => location) : location;
        const name = devirtualize(pkg.reference).startsWith("npm:") ? stringifyIdent(pkg) : await readName(realDir) ?? stringifyIdent(pkg);
        return { name, version: pkg.version ?? void 0, realpath: realDir, local };
      })());
    }
    return target;
  }, "getTarget");
  const getDependenciesFolder = /* @__PURE__ */ __name(async (pkg, dependenciesLocation) => {
    if (pkg.linkType !== "SOFT") return dependenciesLocation;
    return join4((await getTarget(pkg)).realpath, relative4(locationOf(pkg), dependenciesLocation));
  }, "getDependenciesFolder");
  const tasks = [];
  const addLink = /* @__PURE__ */ __name((location, pkg) => {
    tasks.push(getTarget(pkg).then((target) => add(location, target)));
  }, "addLink");
  for (const locatorHash of data.accessibleLocators ?? []) {
    const pkg = packages.get(locatorHash);
    const location = paths.get(locatorHash);
    if (!pkg || !location?.dependenciesLocation) continue;
    if (pkg.reference.startsWith("virtual:") && isWorkspace(pkg)) continue;
    const folder = await getDependenciesFolder(pkg, fromPortablePath(location.dependenciesLocation));
    let linksItself = false;
    for (const descriptor of pkg.dependencies.values()) {
      let dependency = packages.get(resolutions.get(descriptor.descriptorHash));
      if (!dependency) continue;
      if (dependency.reference.startsWith("virtual:") && isWorkspace(dependency)) {
        dependency = byReference.get(`${dependency.identHash}#${devirtualize(dependency.reference)}`);
      }
      if (!dependency || !paths.has(dependency.locatorHash)) continue;
      if (descriptor.identHash === pkg.identHash) linksItself = true;
      addLink(join4(folder, stringifyIdent(descriptor)), dependency);
    }
    if (isWorkspace(pkg)) continue;
    if (linksStoreEntries) {
      if (!linksItself) addLink(join4(folder, stringifyIdent(pkg)), pkg);
    } else if (pkg.linkType === "HARD") {
      tasks.push(getTarget(pkg).then((target) => add(target.realpath, target)));
    }
  }
  await Promise.all(tasks);
  return state;
}
__name(readYarnBerryIsolatedState, "readYarnBerryIsolatedState");

// src/readers/yarn-classic.ts
import { readdir, readlink as readlink2 } from "node:fs/promises";
import { posix as posix2, resolve as resolve6 } from "node:path";
var LOCKFILE_STRING = /"(?:[^"\\]|\\.)*"|[^\s",:[\]\\]+/g;
function unquote(value) {
  if (!value.startsWith('"')) return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}
__name(unquote, "unquote");
function parseLockVersions(text) {
  const versions = /* @__PURE__ */ new Map();
  let patterns = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith("#")) continue;
    if (!/^\s/.test(line)) {
      patterns = (line.match(LOCKFILE_STRING) ?? []).map(unquote);
      continue;
    }
    const capture = /^ {2}version (.+)$/.exec(line);
    if (capture) for (const pattern of patterns) versions.set(pattern, unquote(capture[1].trim()));
  }
  return versions;
}
__name(parseLockVersions, "parseLockVersions");
async function readYarnClassicState(root) {
  const state = /* @__PURE__ */ new Map();
  const [text, lockText] = await Promise.all([
    readText(resolve6(root, "node_modules/.yarn-integrity")),
    readText(resolve6(root, "yarn.lock"))
  ]);
  if (!text) return state;
  const integrity = JSON.parse(text);
  const versions = parseLockVersions(lockText ?? "");
  const locate = await createLocator(root);
  const resolved = /* @__PURE__ */ new Map();
  const localNames = new Set(integrity.linkedModules ?? []);
  for (const [pattern, url] of Object.entries(integrity.lockfileEntries ?? {})) {
    const [name, range] = splitName(pattern);
    if (!url || /^(file|link):/.test(range)) localNames.add(name);
    if (!resolved.has(name)) resolved.set(name, /* @__PURE__ */ new Map());
    const byVersion = resolved.get(name);
    const version = versions.get(pattern);
    if (!byVersion.has(version)) byVersion.set(version, /* @__PURE__ */ new Set());
    byVersion.get(version).add(url);
  }
  const visit = /* @__PURE__ */ __name(async (location, dirent, bundler) => {
    const dir = resolve6(root, location);
    const manifestText = await readText(resolve6(dir, "package.json"));
    if (!manifestText) return;
    const manifest = JSON.parse(manifestText);
    const key = nameOf(location);
    if (dirent.isSymbolicLink()) {
      state.set(location, { name: manifest.name ?? key, resolution: `link:${await readlink2(dir)}`, local: true, realpath: await locate(location, true) });
      return;
    }
    let identity;
    const outer = bundler(key);
    if (outer) {
      identity = { resolution: `${key}@${manifest.version} ${outer.resolution}`, local: outer.local };
    } else {
      const byVersion = resolved.get(key);
      const sources = [.../* @__PURE__ */ new Set([...byVersion?.get(manifest.version) ?? [], ...byVersion?.get(void 0) ?? []])].sort();
      identity = { resolution: [manifest.version, ...sources].join(" "), local: localNames.has(key) || sources.length > 1 };
    }
    state.set(location, {
      name: manifest.name ?? key,
      version: manifest.version,
      ...identity,
      realpath: await locate(location, identity.local)
    });
    const bundled = manifest.bundleDependencies ?? manifest.bundledDependencies;
    await walk(posix2.join(location, "node_modules"), outer ? () => outer : (name) => bundled === true || Array.isArray(bundled) && bundled.includes(name) ? identity : void 0);
  }, "visit");
  const walk = /* @__PURE__ */ __name(async (folder, bundler = () => void 0) => {
    let dirents;
    try {
      dirents = await readdir(resolve6(root, folder), { withFileTypes: true });
    } catch {
      return;
    }
    await Promise.all(dirents.map(async (dirent) => {
      if (dirent.name.startsWith(".")) return;
      const location = posix2.join(folder, dirent.name);
      if (!dirent.name.startsWith("@")) return visit(location, dirent, bundler);
      const scoped = await readdir(resolve6(root, location), { withFileTypes: true }).catch(() => []);
      await Promise.all(scoped.map((dirent2) => visit(posix2.join(location, dirent2.name), dirent2, bundler)));
    }));
  }, "walk");
  const folders = new Set(integrity.modulesFolders ?? ["node_modules"]);
  await Promise.all([...folders].map((folder) => walk(folder.replace(/\\/g, "/"))));
  return state;
}
__name(readYarnClassicState, "readYarnClassicState");

// src/agent.ts
async function getConfig(info, root, env, key) {
  const { stdout } = await run(info.executable, ["config", "get", key], { cwd: root, env, timeout: 6e4 });
  return stdout.trim().split(/\r?\n/).pop()?.trim();
}
__name(getConfig, "getConfig");
function selectOption(info, key, value, options) {
  if (Object.hasOwn(options, value)) return options[value];
  const expected = Object.keys(options).map((name) => `"${name}"`).join(" or ");
  throw new Error(`${info.spec} is configured with ${key} "${value}", only ${expected} is supported`);
}
__name(selectOption, "selectOption");
async function getYarnClassicLayout(info, root, env, manifest) {
  const { stdout } = await run(info.executable, ["config", "list", "--json"], { cwd: root, env, timeout: 6e4 });
  const [yarnrc = {}, npmrc = {}] = stdout.split(/\r?\n/).flatMap((line) => {
    try {
      const data = JSON.parse(line);
      return data?.type === "inspect" ? [data.data ?? {}] : [];
    } catch {
      return [];
    }
  });
  const option = /* @__PURE__ */ __name((name) => yarnrc[name] ?? npmrc[name], "option");
  const flag = /* @__PURE__ */ __name((name) => yarnrc[`--${name}`] === true || yarnrc[`--install.${name}`] === true, "flag");
  let pnp;
  const override = option("plugnplay-override");
  if (override != null) {
    pnp = override !== "false" && override !== "0";
  } else if (flag("pnp") || flag("enable-pnp") || flag("disable-pnp")) {
    pnp = flag("pnp") || flag("enable-pnp");
  } else {
    pnp = !!manifest?.installConfig?.pnp;
  }
  return {
    pnp,
    // the flags for `install` follow those for every command, so that they take precedence
    modulesFolder: yarnrc["--install.modules-folder"] ?? yarnrc["--modules-folder"],
    // yarn converts the option with `Boolean()`, so that the string `false` enables it
    metaFolder: Boolean(option("enable-meta-folder"))
  };
}
__name(getYarnClassicLayout, "getYarnClassicLayout");
var adapters = {
  "npm": {
    installArgs: ["install", "--no-audit", "--no-fund"],
    // `npm ci` would remove `node_modules` first
    recoverArgs: ["install", "--no-audit", "--no-fund", "--prefer-offline"],
    lockfiles: ["package-lock.json", "npm-shrinkwrap.json"],
    restoredFiles: [".npmrc"],
    async detectLayout(info, root, env) {
      return selectOption(info, "install-strategy", await getConfig(info, root, env, "install-strategy"), {
        hoisted: { name: "hoisted", readState: readNpmState }
      });
    }
  },
  "pnpm": {
    // In CI, pnpm defaults to a frozen lockfile, and it asks before purging
    // a modules directory created with other settings. The recovery disables
    // `optimisticRepeatInstall` of pnpm 11, which skips an installation whose
    // lockfile and manifests equal those of the last successful installation,
    // as the restored files do.
    installArgs: ["install", "--no-frozen-lockfile", "--config.confirmModulesPurge=false"],
    recoverArgs: ["install", "--frozen-lockfile", "--prefer-offline", "--config.confirmModulesPurge=false", "--config.optimisticRepeatInstall=false"],
    lockfiles: ["pnpm-lock.yaml"],
    restoredFiles: ["pnpm-workspace.yaml", ".npmrc"],
    async detectLayout(info, root, env) {
      const linker = await getConfig(info, root, env, "node-linker");
      const layout = selectOption(info, "node-linker", linker === "undefined" ? "isolated" : linker, {
        hoisted: "hoisted",
        isolated: "isolated"
      });
      if (layout === "hoisted") return { name: "hoisted", readState: readPnpmHoistedState };
      if (!isInRange(info.version, PNPM_ISOLATED_VERSIONS)) {
        const [min, max] = PNPM_ISOLATED_VERSIONS;
        throw new Error(`${info.spec} is configured with node-linker "isolated", which is only supported for pnpm >=${min} <${max}`);
      }
      if (await getConfig(info, root, env, "enable-global-virtual-store") === "true") {
        throw new Error(`${info.spec} is configured with enable-global-virtual-store, only a virtual store in the project is supported`);
      }
      return { name: "isolated", readState: readPnpmIsolatedState };
    }
  },
  "yarn-classic": {
    installArgs: ["install", "--non-interactive"],
    recoverArgs: ["install", "--non-interactive", "--frozen-lockfile", "--prefer-offline"],
    lockfiles: ["yarn.lock"],
    restoredFiles: [".yarnrc", ".npmrc"],
    async detectLayout(info, root, env, manifest) {
      const { pnp, modulesFolder, metaFolder } = await getYarnClassicLayout(info, root, env, manifest);
      if (pnp) {
        throw new Error(`${info.spec} is configured with Plug'n'Play, only node_modules is supported`);
      }
      if (modulesFolder != null) {
        throw new Error(`${info.spec} is configured with modules-folder "${modulesFolder}", only node_modules is supported`);
      }
      if (metaFolder) {
        throw new Error(`${info.spec} is configured with enable-meta-folder, only the install state in node_modules is supported`);
      }
      return { name: "hoisted", readState: readYarnClassicState };
    }
  },
  "yarn-berry": {
    // In CI, yarn berry defaults to immutable installations.
    installArgs: ["install", "--no-immutable"],
    recoverArgs: ["install", "--immutable"],
    lockfiles: ["yarn.lock"],
    restoredFiles: [".yarnrc.yml", ".yarn/install-state.gz"],
    async detectLayout(info, root, env) {
      const layout = selectOption(info, "nodeLinker", await getConfig(info, root, env, "nodeLinker"), {
        "node-modules": "hoisted",
        "pnpm": "isolated"
      });
      if (layout === "hoisted") return { name: "hoisted", readState: readYarnBerryHoistedState };
      if (!isInRange(info.version, YARN_PNPM_LINKER_VERSIONS)) {
        const [min, max] = YARN_PNPM_LINKER_VERSIONS;
        throw new Error(`${info.spec} is configured with nodeLinker "pnpm", which is only supported for yarn >=${min} <${max}`);
      }
      const installStatePath = resolve7(root, await getConfig(info, root, env, "installStatePath") || ".yarn/install-state.gz");
      return { name: "isolated", readState: /* @__PURE__ */ __name((root2) => readYarnBerryIsolatedState(root2, installStatePath), "readState") };
    }
  }
};
async function detectAgent(root, env) {
  const manifestPath = resolve7(root, "package.json");
  const manifest = JSON.parse(await readFile3(manifestPath, "utf8"));
  const spec = manifest.packageManager;
  if (typeof spec !== "string") {
    throw new Error(`${manifestPath} has no "packageManager" field`);
  }
  const capture = /^(npm|pnpm|yarn)@(\d+)\.\d+\.\d+(?:[-+].*)?$/.exec(spec);
  if (!capture) {
    throw new Error(`unsupported "packageManager" field "${spec}", expected npm, pnpm or yarn with an exact version`);
  }
  const name = capture[1];
  const major = +capture[2];
  const executable = which(name, env);
  if (!executable) throw new Error(`${name} is not found in PATH`);
  const { stdout } = await run(executable, ["--version"], { cwd: root, env, timeout: 6e4 });
  const version = stdout.trim().split(/\r?\n/).pop().trim();
  if (+version.split(".")[0] !== major) {
    throw new Error(`${executable} reports version ${version}, which does not match "${spec}"`);
  }
  const kind = name !== "yarn" ? name : major === 1 ? "yarn-classic" : "yarn-berry";
  const partial = { kind, name, spec, version, executable };
  const adapter = adapters[kind];
  const layout = await adapter.detectLayout(partial, root, env, manifest);
  return { info: { ...partial, layout: layout.name }, adapter, readState: /* @__PURE__ */ __name(() => layout.readState(root), "readState") };
}
__name(detectAgent, "detectAgent");

// src/manifest.ts
var FIELDS = ["dependencies", "devDependencies", "optionalDependencies"];
var NAME = /^(?:@[a-z0-9-*~][a-z0-9-*._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/i;
function normalizeChanges(changes) {
  const entries = Array.isArray(changes) ? changes : Object.entries(changes);
  const result = [];
  for (const [name, spec] of entries) {
    if (typeof name !== "string" || name.length > 214 || !NAME.test(name)) {
      throw new TypeError(`invalid package name "${name}"`);
    }
    if (spec !== null && (typeof spec !== "string" || !spec.trim())) {
      throw new TypeError(`invalid spec for "${name}", expected a non-empty string or null`);
    }
    result.push([name, spec]);
  }
  return result;
}
__name(normalizeChanges, "normalizeChanges");
function isSorted(keys) {
  return keys.every((key, index) => !index || keys[index - 1].localeCompare(key, "en") <= 0);
}
__name(isSorted, "isSorted");
function applyChanges(manifest, changes) {
  const sorted = new Set(FIELDS.filter((field) => manifest[field] && isSorted(Object.keys(manifest[field]))));
  for (const [name, spec] of changes) {
    if (spec === null) {
      for (const field of FIELDS) delete manifest[field]?.[name];
      continue;
    }
    const fields = FIELDS.filter((field) => manifest[field] && Object.hasOwn(manifest[field], name));
    if (!fields.length) {
      manifest.dependencies ??= {};
      fields.push("dependencies");
    }
    for (const field of fields) manifest[field][name] = spec;
  }
  for (const field of sorted) {
    const entries = Object.entries(manifest[field]).sort(([a], [b]) => a.localeCompare(b, "en"));
    manifest[field] = Object.fromEntries(entries);
  }
  return manifest;
}
__name(applyChanges, "applyChanges");
function stringifyManifest(manifest, original) {
  const indent = /^[{[]\r?\n([ \t]+)/.exec(original)?.[1] ?? 2;
  const eol = original.includes("\r\n") ? "\r\n" : "\n";
  let text = JSON.stringify(manifest, null, indent);
  if (eol !== "\n") text = text.replace(/\n/g, eol);
  if (/\r?\n$/.test(original)) text += eol;
  return text;
}
__name(stringifyManifest, "stringifyManifest");

// src/backup.ts
import { chmod, lstat, mkdir, readFile as readFile4, readlink as readlink3, realpath as realpath2, rename, rm, stat, symlink, writeFile } from "node:fs/promises";
import { dirname as dirname2, resolve as resolve8 } from "node:path";
function isMissing(error) {
  return error?.code === "ENOENT" || error?.code === "ENOTDIR";
}
__name(isMissing, "isMissing");
async function snapshot(path) {
  let link;
  try {
    if ((await lstat(path)).isSymbolicLink()) link = await readlink3(path);
  } catch (error) {
    if (isMissing(error)) return;
    throw error;
  }
  try {
    const [content, stats] = await Promise.all([readFile4(path), stat(path)]);
    return { link, content, mode: stats.mode & 4095 };
  } catch (error) {
    if (link !== void 0 && isMissing(error)) return { link };
    throw error;
  }
}
__name(snapshot, "snapshot");
var FileBackup = class _FileBackup {
  constructor(files) {
    this.files = files;
  }
  files;
  static {
    __name(this, "FileBackup");
  }
  static async create(paths) {
    const files = /* @__PURE__ */ new Map();
    for (const path of paths) files.set(path, await snapshot(path));
    return new _FileBackup(files);
  }
  async restore() {
    for (const [path, file] of this.files) {
      if (!file) {
        await rm(path, { force: true });
        continue;
      }
      let target = path;
      if (file.link !== void 0) {
        if (await readlink3(path).catch(() => void 0) !== file.link) {
          await rm(path, { force: true });
          await symlink(file.link, path);
        }
        if (!file.content) continue;
        target = await realpath2(path).catch(() => resolve8(dirname2(path), file.link));
      }
      await mkdir(dirname2(target), { recursive: true });
      const temp = `${target}.${process.pid}.tmp`;
      await writeFile(temp, file.content, { mode: file.mode });
      await chmod(temp, file.mode);
      await rename(temp, target);
    }
  }
};

// src/index.ts
var PackageManager = class extends Service {
  constructor(ctx, config) {
    super(ctx, "std:packageManager");
    this.config = config;
  }
  config;
  static {
    __name(this, "PackageManager");
  }
  /** Services required by `PackageManager`. */
  static inject = ["std:fs"];
  /** the real path of the nearest directory with a `package.json` from `ctx.std.fs.baseUrl` */
  root;
  _queue = Promise.resolve();
  async *[Service.init]() {
    const start = fileURLToPath(this.ctx.std.fs.baseUrl);
    let root = await realpath(start);
    while (!existsSync2(join5(root, "package.json"))) {
      const parent = dirname3(root);
      if (parent === root) throw new Error(`no package.json is found from ${start}`);
      root = parent;
    }
    this.root = root;
  }
  /** Detect and return metadata for the active package manager at `root`. */
  async agent() {
    return (await detectAgent(this.root, createEnv())).info;
  }
  /**
   * Apply dependency changes to `package.json` and run the package manager install.
   * Concurrent calls are serialized, and failures restore `package.json`, lockfiles and `node_modules`.
   */
  install(changes, options = {}) {
    const entries = normalizeChanges(changes);
    const task = this._queue.then(() => this._install(entries, options));
    this._queue = task.catch(() => {
    });
    return task;
  }
  async _install(changes, options) {
    options.signal?.throwIfAborted();
    const root = this.root;
    const env = createEnv();
    const { info: agent, adapter, readState } = await detectAgent(root, env);
    if (!adapter.lockfiles.some((file) => existsSync2(resolve9(root, file)))) {
      throw new Error(`${root} has no lockfile, expected ${adapter.lockfiles.join(" or ")}`);
    }
    const manifestPath = resolve9(root, "package.json");
    const original = await readFile5(manifestPath, "utf8");
    const manifest = JSON.parse(original);
    const before = await readState();
    const backup = await FileBackup.create(["package.json", ...adapter.lockfiles, ...adapter.restoredFiles].map((file) => resolve9(root, file)));
    options.signal?.throwIfAborted();
    const runOptions = {
      cwd: root,
      env,
      timeout: this.config.timeout,
      onOutput: /* @__PURE__ */ __name((chunk) => this.ctx.get("std:logger")?.debug(chunk.trimEnd()), "onOutput")
    };
    try {
      await writeFile2(manifestPath, stringifyManifest(applyChanges(manifest, changes), original));
      await run(agent.executable, adapter.installArgs, { ...runOptions, signal: options.signal });
      return { agent, ...diffState(root, before, await readState()) };
    } catch (error) {
      try {
        await backup.restore();
        await run(agent.executable, adapter.recoverArgs, runOptions);
      } catch (recoverError) {
        throw new AggregateError([error, recoverError], "installation failed, and node_modules could not be restored from the lockfile");
      }
      throw error;
    }
  }
};
((PackageManager2) => {
  PackageManager2.Config = z.object({
    timeout: z.natural().role("ms").default(6e5).description("Terminate the agent after it produces no output for this long, in milliseconds.")
  });
})(PackageManager || (PackageManager = {}));
var index_default = PackageManager;
export {
  index_default as default
};
