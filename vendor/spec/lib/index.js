var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.ts
import { composeError as composeError3, Context as Context2, FiberError as FiberError2, FiberState, Inject } from "cordis";
import { deepEqual as deepEqual2, isNullable as isNullable2, noop as noop2 } from "cosmokit";

// src/expression.ts
import { valueMap } from "cosmokit";
var WRAPPER = "<cordis:evaluate>";
var wrapper = new Function("ctx", "expr", `
  with (ctx) {
    return eval(expr)
  }
//# sourceURL=${WRAPPER}`);
var counter = 0;
function isJsExpr(value) {
  return value instanceof Object && typeof value.__jsExpr === "string";
}
__name(isJsExpr, "isJsExpr");
function isRawValue(value) {
  return value instanceof Object && "__rawValue" in value;
}
__name(isRawValue, "isRawValue");
function evaluate(ctx, expr, trace) {
  if (!trace) return wrapper(ctx, expr);
  const marker = `<cordis:expression#${++counter}>`;
  try {
    return wrapper(ctx, `${expr}
//# sourceURL=${marker}`);
  } catch (error) {
    traceEvaluation(error, expr, marker, trace);
    throw error;
  }
}
__name(evaluate, "evaluate");
function interpolate(ctx, value, path, getLocation, getStack) {
  if (isRawValue(value)) {
    return value.__rawValue;
  } else if (isJsExpr(value)) {
    const trace = getLocation ? {
      label: path.map(String).join("."),
      locate: /* @__PURE__ */ __name((offset) => getLocation(path, offset), "locate"),
      getStack: getStack ?? (() => [])
    } : void 0;
    return evaluate(ctx, value.__jsExpr, trace);
  } else if (!value || typeof value !== "object") {
    return value;
  } else if (Array.isArray(value)) {
    return value.map((item, index) => interpolate(ctx, item, [...path, index], getLocation, getStack));
  } else {
    return valueMap(value, (item, key) => interpolate(ctx, item, [...path, key], getLocation, getStack));
  }
}
__name(interpolate, "interpolate");
var framePattern = /^(\s+at )(?:(.+) \((.+):(\d+):(\d+)\)|(.+):(\d+):(\d+))$/;
function parseFrame(line) {
  const match = line.match(framePattern);
  if (!match) return;
  const [, prefix, name, file = match[6], row = match[7], column = match[8]] = match;
  return { prefix, name, file, line: +row, column: +column };
}
__name(parseFrame, "parseFrame");
function toOffset(source, line, column) {
  const pattern = /\r\n?|[\n\u2028\u2029]/g;
  let start = 0;
  for (let i = 1; i < line; i++) {
    if (!pattern.exec(source)) return;
    start = pattern.lastIndex;
  }
  return start + column - 1;
}
__name(toOffset, "toOffset");
function traceEvaluation(error, expr, marker, trace) {
  if (typeof error?.stack !== "string") return;
  const outer = trace.getStack();
  const start = trace.locate(0);
  if (!outer.length && !start) return;
  const lines = error.stack.split("\n");
  const head = lines.findIndex((line) => parseFrame(line));
  if (head === -1) return;
  let last = -1;
  for (let i = head; i < lines.length; i++) {
    if (parseFrame(lines[i])?.file === marker) last = i;
  }
  const cut = lines.findIndex((line, index) => index >= head && index > last && parseFrame(line)?.file === WRAPPER);
  if (cut === -1) return;
  const frames = lines.slice(head, cut).map((line, index) => {
    const frame = parseFrame(line);
    if (frame?.file !== marker) return line;
    const offset = toOffset(expr, frame.line, frame.column);
    const location = offset === void 0 ? void 0 : trace.locate(offset);
    const where = location ? formatLocation(location) : `${frame.file}:${frame.line}:${frame.column}`;
    const name = head + index === cut - 1 ? trace.label : frame.name === "eval" ? void 0 : frame.name;
    return name ? `${frame.prefix}${name} (${where})` : `${frame.prefix}${where}`;
  });
  if (last !== cut - 1) {
    frames.push(start ? `    at ${trace.label} (${formatLocation(start)})` : `    at ${trace.label}`);
  }
  try {
    error.stack = [...lines.slice(0, head), ...frames, ...outer].join("\n");
  } catch {
  }
}
__name(traceEvaluation, "traceEvaluation");
function swap(target, source) {
  for (const key of Reflect.ownKeys(target)) {
    Reflect.deleteProperty(target, key);
  }
  for (const key of Reflect.ownKeys(source || {})) {
    Reflect.defineProperty(target, key, Reflect.getOwnPropertyDescriptor(source, key));
  }
}
__name(swap, "swap");
function formatLocation(location) {
  return `${location.filename}:${location.line}:${location.column}`;
}
__name(formatLocation, "formatLocation");
function formatIssue(message, location, path) {
  const where = [path, location && formatLocation(location)].filter(Boolean).join(", ");
  return where ? `  - ${message} (at ${where})` : `  - ${message}`;
}
__name(formatIssue, "formatIssue");
function formatIssues(title, issues, locate) {
  const lines = issues.map(({ message, path }) => {
    return formatIssue(message, locate?.(path), path.length ? path.map(String).join(".") : void 0);
  });
  return `${title}:
${lines.join("\n")}`;
}
__name(formatIssues, "formatIssues");
function relocate(error, message, frames) {
  error.message = message;
  error.stack = [`${error.name}: ${message}`, ...frames].join("\n");
}
__name(relocate, "relocate");

// src/runtime.ts
import { composeError as composeError2, Context, FiberError, ValidationError } from "cordis";
import { deepEqual, isNullable, noop } from "cosmokit";

// src/import.ts
import { composeError } from "cordis";
import { createRequire } from "node:module";
import { normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
var driveLetter = /^[A-Za-z]:[\\/]/;
function parseNotFound(error) {
  if (error?.code !== "ERR_MODULE_NOT_FOUND" || typeof error.message !== "string") return;
  const [first, ...hints] = error.message.split("\n");
  const match = first.match(/^(Cannot find (?:module|package) '.*') imported from (.*)$/);
  if (match) return { description: match[1], parent: match[2], hints };
}
__name(parseNotFound, "parseNotFound");
function toPath(url) {
  try {
    return url.startsWith("file:") ? fileURLToPath(url) : normalize(url);
  } catch {
    return url;
  }
}
__name(toPath, "toPath");
var ModuleNotFoundError = class extends Error {
  constructor(specifier, message) {
    super(message);
    this.specifier = specifier;
  }
  specifier;
  static {
    __name(this, "ModuleNotFoundError");
  }
  code = "ERR_MODULE_NOT_FOUND";
};
Object.defineProperty(ModuleNotFoundError.prototype, "name", {
  value: "ModuleNotFoundError",
  writable: true,
  configurable: true
});
function resolveImporter() {
  const require2 = createRequire(import.meta.url);
  const id = "internal/modules/esm/loader";
  let internal;
  if (process.execArgv.includes("--expose-internals")) {
    try {
      internal = require2(id);
    } catch {
    }
  }
  if (!internal) {
    try {
      internal = require2("node-addon-require-builtin").requireBuiltin(id);
    } catch {
    }
  }
  const loader = internal?.getOrInitializeCascadedLoader?.();
  if (typeof loader?.import === "function") return loader.import.bind(loader);
}
__name(resolveImporter, "resolveImporter");
var importer = null;
function getImporter() {
  if (importer === null) importer = resolveImporter();
  return importer;
}
__name(getImporter, "getImporter");
function setImporter(value) {
  const previous = getImporter();
  importer = value;
  return previous;
}
__name(setImporter, "setImporter");
function unwrapExports(exports) {
  if (exports === null || exports === void 0) return exports;
  exports = exports.default ?? exports;
  if (!exports?.__esModule) return exports;
  return exports.default ?? exports;
}
__name(unwrapExports, "unwrapExports");
function importModule(name, baseUrl, getStack) {
  if (process.platform === "win32" && driveLetter.test(name)) {
    name = pathToFileURL(name).href;
  }
  let parent;
  return composeError(async (info) => {
    info.offset += 3;
    const current = getImporter();
    const anchor = baseUrl ?? (typeof process === "undefined" ? void 0 : pathToFileURL(process.cwd() + "/").href);
    if (current) {
      parent = anchor;
      return await current(name, baseUrl, {});
    } else {
      parent = import.meta.url;
      return await /* @vite-ignore */
      (name.startsWith(".") ? import(new URL(name, anchor).href) : import(name));
    }
  }, getStack).catch((error) => {
    const notFound = parseNotFound(error);
    if (!notFound) throw error;
    if (!parent || toPath(notFound.parent) !== toPath(parent)) throw error;
    const result = new ModuleNotFoundError(name, [notFound.description, ...notFound.hints].join("\n"));
    const frames = getStack?.() ?? [];
    if (frames.length) result.stack = [`${result.name}: ${result.message}`, ...frames].join("\n");
    throw result;
  });
}
__name(importModule, "importModule");

// src/runtime.ts
function isObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
__name(isObject, "isObject");
function isThenable(value) {
  return !!value && (typeof value === "object" || typeof value === "function") && typeof value.then === "function";
}
__name(isThenable, "isThenable");
function callHost(host, method, ...args) {
  try {
    const result = method?.apply(host, args);
    if (isThenable(result)) Promise.resolve(result).catch((error) => host.ctx.get("std:logger")?.error(error));
  } catch (error) {
    host.ctx.get("std:logger")?.error(error);
  }
}
__name(callHost, "callHost");
var kDetached = /* @__PURE__ */ Symbol("cordis.spec.detached");
var SpecRuntime = class {
  constructor(ctx) {
    this.ctx = ctx;
    this.spec = ctx[Spec.key];
    this.config = this.spec.config;
    this.spec["_runtime"] = this;
    this.update(this.config);
  }
  ctx;
  static {
    __name(this, "SpecRuntime");
  }
  spec;
  config;
  _disabled;
  _intercept;
  _importTask;
  _failure;
  update(next) {
    const prev = this.config;
    this.config = next;
    this._failure = void 0;
    if (!deepEqual(next.disabled, prev.disabled) || this._disabled === void 0) {
      this._resolveDisabled(next.disabled);
    }
    if (this._disabled !== false) {
      this._intercept = void 0;
      this._stop();
      return;
    }
    if (!deepEqual(next.intercept, prev.intercept) || !this._intercept) {
      this._resolveIntercept(next.intercept);
    }
    if (!this._intercept) {
      this._stop();
      return;
    }
    const fiber = this._getFiber();
    if (next.name !== prev.name || !(this._importTask || fiber)) {
      this._stop();
      this._import(next.name);
      return;
    }
    if (this._importTask) return;
    if (deepEqual(next.config, prev.config)) return;
    this._report("reload", fiber);
    fiber.update(next.config).catch((error) => {
      if (!(error instanceof FiberError && error.code === "SUPERSEDED")) {
        this.spec.host.ctx.get("std:logger")?.error(error);
      }
    });
  }
  dispose() {
    const spec = this.spec;
    if (spec["_runtime"] === this) {
      this._stop();
      spec["_runtime"] = void 0;
    }
    const fiber = spec["_innerFiber"];
    if (!fiber || fiber.uid !== null || fiber.parent.fiber !== this.ctx.fiber) return;
    return fiber.then(noop, noop);
  }
  _getFiber() {
    const fiber = this.spec["_innerFiber"];
    if (fiber?.uid !== null) return fiber;
  }
  _traceValidation(error) {
    const locate = this.spec["_locate"];
    const frames = this.spec["_getStack"]();
    if (!locate || !frames.length) return;
    const issues = error.issues.map(({ message, path }) => ({ message, path: ValidationError.normalizePath(path) }));
    relocate(error, formatIssues("invalid config", issues, (path) => locate(["config", ...path])), frames);
  }
  _traceImport(error) {
    const location = this.spec["_locate"]?.(["name"]);
    if (!location) return;
    const [first, ...hints] = error.message.split("\n");
    relocate(error, [`${first} (at name, ${formatLocation(location)})`, ...hints].join("\n"), this.spec["_getStack"]());
  }
  _report(type, fiber) {
    callHost(this.spec.host, this.spec.host.report, type, fiber, this.spec);
  }
  _commit(patch) {
    this.config = { ...this.config, ...patch };
    const spec = this.spec;
    const fiber = spec.ctx.fiber;
    if (!fiber.isRunning) return;
    spec.config = { ...spec.config, ...patch };
    const raw = fiber.config;
    const next = isObject(raw) ? { ...raw, ...patch } : spec.config;
    fiber.config = next;
    callHost(spec.host, spec.host.commit, spec, patch);
    return fiber.options.commit?.call(fiber, next);
  }
  _pending() {
    return this._importTask?.promise ?? this._getFiber()?.inertia;
  }
  _fail(error) {
    this.spec.host.ctx.get("std:logger")?.error(error);
    this._failure = { error };
  }
  _resolveDisabled(disabled) {
    const spec = this.spec;
    try {
      this._disabled = !!composeError2(
        () => interpolate(this.ctx, disabled, ["disabled"], spec["_locate"], spec["_getStack"]),
        spec["_getStack"]
      );
    } catch (error) {
      this._fail(error);
      this._disabled = void 0;
    }
  }
  _resolveIntercept(intercept) {
    const spec = this.spec;
    try {
      const value = composeError2(
        () => interpolate(this.ctx, intercept, ["intercept"], spec["_locate"], spec["_getStack"]),
        spec["_getStack"]
      );
      const target = this._intercept ?? Object.create(this.ctx[Context.intercept]);
      Object.setPrototypeOf(target, this.ctx[Context.intercept]);
      if (!isNullable(value) && !isObject(value)) {
        throw new TypeError("intercept must evaluate to an object");
      }
      swap(target, value);
      this._intercept = target;
    } catch (error) {
      this._fail(error);
      this._intercept = void 0;
    }
  }
  _stop() {
    this._importTask?.resolve();
    this._importTask = void 0;
    const fiber = this._getFiber();
    if (!fiber) return;
    fiber[kDetached] = true;
    fiber.dispose();
  }
  _import(name) {
    const spec = this.spec;
    const task = Promise.withResolvers();
    this._importTask = task;
    const cancelled = /* @__PURE__ */ __name(() => this._importTask !== task || !spec.ctx.fiber.isRunning || !this.ctx.fiber.isRunning, "cancelled");
    (async () => {
      try {
        const [exports] = await Promise.all([
          importModule(name, spec["_baseUrl"], spec["_getStack"]),
          // the previous inner fiber, if any, is unloading
          spec["_innerFiber"]?.then(noop, noop)
        ]);
        if (cancelled()) return;
        this._start(unwrapExports(exports));
      } catch (error) {
        if (cancelled()) return;
        if (error instanceof ModuleNotFoundError) this._traceImport(error);
        this._fail(error);
      } finally {
        if (this._importTask === task) this._importTask = void 0;
        task.resolve();
      }
    })();
  }
  _start(component) {
    const self = this;
    const spec = this.spec;
    const evalCtx = this.ctx;
    const innerCtx = evalCtx.extend({ [Context.intercept]: this._intercept });
    const fiber = spec["_innerFiber"] = innerCtx[Context.components].use(component, this.config.config, {
      getStack: spec["_getStack"],
      config(config, resolve) {
        const isDeclared = Object.is(config, self.config.config);
        const locate = isDeclared ? spec["_locate"] : void 0;
        try {
          return resolve(interpolate(evalCtx, config, ["config"], locate, spec["_getStack"]));
        } catch (error) {
          if (isDeclared && ValidationError.is(error)) self._traceValidation(error);
          throw error;
        }
      },
      commit(config) {
        if (Object.is(config, self.config.config)) return;
        if (spec["_innerFiber"] !== this || this.uid === null || !this.parent.fiber.isRunning) return;
        const schema = this.runtime?.Config;
        const simplified = typeof schema?.["simplify"] === "function" ? schema["simplify"](config) : config;
        return self._commit({ config: simplified });
      },
      dispose() {
        self._report("unload", this);
        this.then(noop, noop).then(() => {
          if (spec["_innerFiber"] === this) spec["_innerFiber"] = void 0;
        });
        if (this[kDetached]) return;
        if (!this.parent.fiber.isRunning) return;
        self._disabled = true;
        self._intercept = void 0;
        return self._commit({ disabled: true });
      }
    });
    this._report("apply", fiber);
  }
};

// src/index.ts
function isPlainObject(value) {
  return isObject(value) && !isJsExpr(value) && !isRawValue(value);
}
__name(isPlainObject, "isPlainObject");
function validateSpecConfig(value) {
  if (!isObject(value)) return [{ message: "spec must be an object", path: [] }];
  const issues = [];
  const check = /* @__PURE__ */ __name((key, expected, valid, required = false) => {
    const field = value[key];
    if (field === void 0 || field === null) {
      if (required) issues.push({ message: `${key} is required`, path: [key] });
    } else if (!valid(field)) {
      issues.push({ message: `${key} must be ${expected}`, path: [key] });
    }
  }, "check");
  check("id", "a non-empty string", (val) => typeof val === "string" && !!val);
  check("name", "a string", (val) => typeof val === "string", true);
  check("disabled", "a boolean", (val) => typeof val === "boolean" || isJsExpr(val));
  check("intercept", "an object", isObject);
  check("inject", "an array or an object", (val) => Array.isArray(val) || isObject(val));
  if (Array.isArray(value.inject)) {
    for (let index = 0; index < value.inject.length; index++) {
      if (typeof value.inject[index] === "string") continue;
      issues.push({ message: `inject.${index} must be a string`, path: ["inject", index] });
    }
  }
  check("isolate", "an object", isPlainObject);
  if (isPlainObject(value.isolate)) {
    for (const [name, label] of Object.entries(value.isolate)) {
      if (label === true || typeof label === "string") continue;
      issues.push({ message: `isolate.${name} must be true or a string`, path: ["isolate", name] });
    }
  }
  return issues;
}
__name(validateSpecConfig, "validateSpecConfig");
function hasSameKeys(a, b) {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key));
}
__name(hasSameKeys, "hasSameKeys");
function quote(value) {
  return /^\w*$/.test(value) ? value : JSON.stringify(value);
}
__name(quote, "quote");
function accessGlobal(key, label) {
  return /* @__PURE__ */ Symbol.for(`cordis.isolate.${quote(key)}@${quote(label)}`);
}
__name(accessGlobal, "accessGlobal");
function within(table, boundary, name) {
  while (table) {
    if (table === boundary) return true;
    if (Object.hasOwn(table, name)) return false;
    table = Object.getPrototypeOf(table);
  }
  return false;
}
__name(within, "within");
var Spec = class _Spec {
  constructor(ctx, config) {
    this.config = config;
    const host = ctx[_Spec.hostKey];
    if (!host) throw new TypeError("spec host is not available on the context");
    this.host = host;
    this._baseUrl = host.ctx.std.fs.baseUrl?.href;
    if (host.locate) {
      this._locate = (path, offset) => host.locate(this, path, offset);
    }
    this._specRealm = /* @__PURE__ */ Symbol("spec");
    const isolate = Object.create(ctx[Context2.isolate]);
    isolate.spec = this._specRealm;
    this.ctx = ctx.extend({ [Context2.isolate]: isolate });
    const self = this;
    ctx.effect(function* () {
      yield self.ctx[Context2.services].provide("spec", self);
      ctx[_Spec.key] = self;
      callHost(host, host.attach, self);
      yield () => {
        if (ctx[_Spec.key] === self) delete ctx[_Spec.key];
        self._failure = void 0;
        self._stop();
        const task = self._innerFiber?.then(noop2, noop2) ?? Promise.resolve();
        callHost(host, host.detach, self, task);
        return task;
      };
    }, "spec");
    ctx.fiber.on("update", (next) => {
      this._update(next);
    });
    this._updateIsolate();
    this._update(config);
  }
  config;
  static {
    __name(this, "Spec");
  }
  /**
   * Context property symbol binding a `Spec` instance to its fiber context.
   * @experimental
   */
  static key = /* @__PURE__ */ Symbol.for("cordis.spec");
  /**
   * Context property symbol providing a `SpecHost` to descendant specs.
   * @experimental
   */
  static hostKey = /* @__PURE__ */ Symbol.for("cordis.spec.host");
  /** {@link https://standardschema.dev/ | Standard Schema} validator for `SpecConfig`. */
  static Config = {
    "~standard": {
      version: 1,
      vendor: "cordis",
      validate(value) {
        const issues = validateSpecConfig(value);
        return issues.length ? { issues } : { value };
      }
    }
  };
  /** The host of this spec, read from `ctx[Spec.hostKey]` on construction. */
  host;
  /**
   * The context of this declaration, which is the isolation boundary: it owns
   * the isolate map of the declaration, and its `fiber` is the spec fiber.
   * @experimental
   */
  ctx;
  _baseUrl;
  /** The local realm: the symbol of each service isolated with `true`. */
  _realm = /* @__PURE__ */ Object.create(null);
  /** The realm in which this spec provides itself as the `spec` service. */
  _specRealm;
  /** The resolved `inject`. */
  _inject;
  /**
   * The current `SpecRuntime`, which is constructed
   * - by the `apply` of the outer fiber, if there is one, and is absent until then;
   * - otherwise, on `ctx` by `_start()`.
   */
  _runtime;
  /** The fiber that declares the services of `inject`, present whenever `_inject` is non-empty. */
  _outerFiber;
  /**
   * The inner fiber of this declaration:
   * - while its `uid` is non-null, it is live and belongs to `_runtime`;
   * - otherwise, it is unloading, and is cleared once it settles.
   */
  _innerFiber;
  _failure;
  _locate;
  /** The `id` of the declaration, if any. */
  get id() {
    return this.config.id;
  }
  /**
   * Get the specs from the outermost one to this spec, through the specs that contain their hosts.
   * - The ids of the returned specs locate this spec under the host of the first one.
   * - The walk stops before a spec without an id.
   * - Returns `undefined` if this spec has no id.
   * @experimental
   */
  path() {
    if (this.id === void 0) return;
    const outer = this.host.ctx.get("spec");
    return [...outer?.path() ?? [], this];
  }
  /**
   * The inner fiber of this spec, which runs the component specified by `name`.
   * @experimental
   */
  get fiber() {
    return this._innerFiber;
  }
  /**
   * The lifecycle state of this spec, which is `snapshot?.state`.
   * @experimental
   */
  get state() {
    return this.snapshot?.state;
  }
  /**
   * Snapshot of the lifecycle state of this spec, which is the first that applies of:
   * - the snapshot of the spec fiber, if it is not `ACTIVE`;
   * - the snapshot of `fiber`, if its `uid` is `null` and it has not settled (e.g. `UNLOADING` after the component is disabled);
   * - `FAILED`, if `inject` fails to evaluate;
   * - the snapshot of the fiber that declares the services of `inject`, if it is not `ACTIVE` (e.g. `PENDING` while waiting for them);
   * - `FAILED`, if any other field of the config fails to evaluate, or the component fails to import;
   * - `LOADING`, while the component specified by `name` is being imported;
   * - the snapshot of `fiber`, if its `uid` is not `null`;
   * - `undefined` otherwise, as no component is running.
   *
   * A settled state implies that no work of this spec is in flight.
   * @experimental
   */
  get snapshot() {
    const specFiber = this.ctx.fiber;
    if (specFiber.state !== FiberState.ACTIVE) return specFiber.snapshot;
    const inner = this._innerFiber;
    if (inner?.uid === null && inner.state !== FiberState.DISPOSED) return inner.snapshot;
    if (this._failure) return { state: FiberState.FAILED, error: this._failure.error };
    const outer = this._outerFiber;
    if (outer && outer.state !== FiberState.ACTIVE) return outer.snapshot;
    const runtime = this._runtime;
    if (runtime?.["_failure"]) return { state: FiberState.FAILED, error: runtime["_failure"].error };
    if (runtime?.["_importTask"]) return { state: FiberState.LOADING, inertia: runtime["_importTask"].promise };
    if (inner && inner.uid !== null) return inner.snapshot;
  }
  /**
   * Evaluate a JavaScript expression in the context where this spec evaluates `disabled`, `intercept` and `config`.
   * Errors of the expression are thrown as is.
   * - Throws a `FiberError` with code `DISPOSED` if this spec is disposed.
   * - Throws a `FiberError` with code `NOT_RUNNING` while the services of `inject` are unavailable.
   * @experimental
   */
  evaluate(expr) {
    if (this.ctx[_Spec.key] !== this) throw new FiberError2("DISPOSED");
    const ctx = this._outerFiber ? this._runtime?.ctx : this.ctx;
    if (!ctx) throw new FiberError2("NOT_RUNNING", "the services of inject are unavailable");
    return evaluate(ctx, expr);
  }
  /** Update the declaration through the spec fiber. */
  update(options) {
    if (this.ctx[_Spec.key] !== this) {
      return Promise.reject(new FiberError2("DISPOSED"));
    }
    return this.ctx.fiber.update(options);
  }
  /**
   * The frames of this declaration: the frame located by the host, if any,
   * followed by the frames of the spec fiber.
   */
  _getStack = /* @__PURE__ */ __name(() => {
    const location = this._locate?.([]);
    const label = this.config.id ?? this.config.name;
    const frames = location ? [`    at ${label} (${formatLocation(location)})`] : [];
    return [...frames, ...this.ctx.fiber.options.getStack?.() ?? []];
  }, "_getStack");
  _update(next) {
    const prev = this.config;
    this.config = next;
    this._failure = void 0;
    if (!deepEqual2(next.isolate, prev.isolate)) this._updateIsolate();
    if (next.disabled === true) {
      this._stop();
      this._inject = void 0;
      return;
    }
    if (!this._inject || !deepEqual2(next.inject, prev.inject)) {
      if (!this._resolveInject(next.inject)) {
        this._stop();
        if (this._inject) this._start();
        return;
      }
      if (this._outerFiber) this._outerFiber.inject = this._inject;
    }
    this._runtime?.update(next);
  }
  /** Evaluate `inject` into `_inject`, and return whether the set of names is unchanged. */
  _resolveInject(inject) {
    const prev = this._inject;
    try {
      const value = composeError3(
        () => interpolate(this.ctx, inject, ["inject"], this._locate, this._getStack),
        this._getStack
      );
      if (!isNullable2(value) && typeof value !== "object") {
        throw new TypeError("inject must evaluate to an array or an object");
      }
      this._inject = Inject.resolve(value);
    } catch (error) {
      this.host.ctx.get("std:logger")?.error(error);
      this._failure = { error };
      this._inject = void 0;
    }
    return !!prev && !!this._inject && hasSameKeys(prev, this._inject);
  }
  _start() {
    if (!Object.keys(this._inject).length) {
      new SpecRuntime(this.ctx);
      return;
    }
    this._outerFiber = this.ctx[Context2.components].use({
      name: "spec:inner",
      inject: this._inject,
      apply: /* @__PURE__ */ __name((ctx) => {
        const runtime = new SpecRuntime(ctx);
        return () => runtime.dispose();
      }, "apply")
    }, void 0, { getStack: this._getStack }).ctx.fiber;
  }
  _stop() {
    this._runtime?.dispose();
    const fiber = this._outerFiber;
    this._outerFiber = void 0;
    fiber?.dispose();
  }
  /**
   * Apply `isolate` to the isolation boundary: swap its isolate map, transfer
   * the impls that go with the boundary, and notify the affected fibers.
   * The change is completed synchronously, so that a later change of the
   * isolation computes its diff from a consistent registry.
   */
  _updateIsolate() {
    const ctx = this.ctx;
    const parent = this.ctx.fiber.ctx;
    const newMap = Object.create(parent[Context2.isolate]);
    for (const [name, label] of Object.entries(this.config.isolate ?? {})) {
      newMap[name] = label === true ? this._realm[name] ??= /* @__PURE__ */ Symbol(`${name}#${this.config.id ?? this.config.name}`) : accessGlobal(name, label);
    }
    newMap.spec = this._specRealm;
    const diff = /* @__PURE__ */ Object.create(null);
    const oldMap = ctx[Context2.isolate];
    const names = /* @__PURE__ */ new Set();
    for (const name in oldMap) names.add(name);
    for (const name in newMap) names.add(name);
    for (const name of names) {
      if (newMap[name] === oldMap[name]) continue;
      for (const symbol of [oldMap[name], newMap[name]]) {
        const impl = symbol && ctx[Context2.services].store[symbol];
        if (!impl) continue;
        if (!impl.ctx.fiber) {
          this.host.ctx.get("std:logger")?.warn(new Error(`expected service ${name} to be implemented`));
          continue;
        }
        const inside = within(impl.ctx[Context2.isolate], oldMap, name);
        diff[name] = [oldMap[name], newMap[name], inside];
        if (!inside) break;
      }
    }
    Object.setPrototypeOf(ctx[Context2.isolate], parent[Context2.isolate]);
    swap(ctx[Context2.isolate], newMap);
    for (const [symbol1, symbol2, inside] of Object.values(diff)) {
      const impl = ctx[Context2.services].store[symbol1];
      if (inside && impl && !ctx[Context2.services].store[symbol2]) {
        ctx[Context2.services].store[symbol2] = impl;
        delete ctx[Context2.services].store[symbol1];
        impl.isolate = symbol2;
      }
    }
    for (const side of [0, 1]) {
      let notifier = ctx;
      for (const [name, symbols] of Object.entries(diff)) {
        if (symbols[side]) notifier = notifier.isolate(name, symbols[side]);
      }
      notifier[Context2.services].notify(Object.keys(diff), (ctx2, name) => {
        const [, , inside] = diff[name];
        const symbol = diff[name][side];
        return !!symbol && ctx2[Context2.isolate][name] === symbol && within(ctx2[Context2.isolate], oldMap, name) !== inside;
      });
    }
  }
  /**
   * The pending work of this declaration, or `undefined` when it is idle.
   * @experimental
   */
  get inertia() {
    const inner = this._innerFiber;
    return this.ctx.fiber.inertia ?? this._outerFiber?.inertia ?? (inner?.uid === null && inner.state !== FiberState.DISPOSED ? inner.then(noop2, noop2) : void 0) ?? this._runtime?.["_pending"]();
  }
  async _settle() {
    while (this.inertia) {
      await this.inertia;
    }
    return this.snapshot;
  }
  /**
   * Wait until this spec settles, then call:
   * - `onRejected` with the failure, if `state` is `FAILED`;
   * - `onFulfilled` with the component instance, if `state` is `ACTIVE` and the component is a class;
   * - `onFulfilled` with `undefined` otherwise.
   *
   * Unlike a `Promise`, `onFulfilled` receives a thenable instance as is without unwrapping it;
   * `await spec` and `spec.then()` without `onFulfilled` still unwrap it through `Promise` resolution.
   * @experimental
   */
  then(onFulfilled, onRejected) {
    return this._settle().then((snapshot) => {
      if (snapshot?.state === FiberState.FAILED) {
        if (!onRejected) throw snapshot.error;
        return onRejected(snapshot.error);
      }
      const value = snapshot?.state === FiberState.ACTIVE ? snapshot.value : void 0;
      return onFulfilled ? onFulfilled(value) : value;
    });
  }
};
var index_default = Spec;
export {
  Spec,
  index_default as default,
  getImporter,
  importModule,
  isJsExpr,
  isRawValue,
  setImporter,
  unwrapExports,
  validateSpecConfig
};
