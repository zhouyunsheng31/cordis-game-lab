var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.ts
import { Context, Service, symbols } from "cordis";
import { hyphenate } from "cosmokit";
function isObject(value) {
  return value && (typeof value === "object" || typeof value === "function");
}
__name(isObject, "isObject");
var LoggerLevel = /* @__PURE__ */ ((LoggerLevel2) => {
  LoggerLevel2[LoggerLevel2["ERROR"] = 0] = "ERROR";
  LoggerLevel2[LoggerLevel2["WARN"] = 1] = "WARN";
  LoggerLevel2[LoggerLevel2["INFO"] = 2] = "INFO";
  LoggerLevel2[LoggerLevel2["DEBUG"] = 3] = "DEBUG";
  return LoggerLevel2;
})(LoggerLevel || {});
function stringify(value) {
  const ancestors = [];
  return JSON.stringify(value, function(key, value2) {
    if (typeof value2 === "bigint") return `${value2}n`;
    if (typeof value2 !== "object" || value2 === null) return value2;
    while (ancestors.length && ancestors.at(-1) !== this) ancestors.pop();
    if (ancestors.includes(value2)) return "[Circular]";
    ancestors.push(value2);
    return value2;
  });
}
__name(stringify, "stringify");
function safeFormat(value, format, reveal) {
  try {
    return String(format());
  } catch {
  }
  if (reveal) {
    try {
      return String(value);
    } catch {
    }
  }
  return "[unformattable]";
}
__name(safeFormat, "safeFormat");
var defaultFormatters = {
  s: /* @__PURE__ */ __name((value) => String(value), "s"),
  d: /* @__PURE__ */ __name((value) => Math.trunc(Number(value)), "d"),
  i: /* @__PURE__ */ __name((value) => Math.trunc(Number(value)), "i"),
  f: /* @__PURE__ */ __name((value) => Number(value), "f"),
  o: /* @__PURE__ */ __name((value) => stringify(value), "o"),
  O: /* @__PURE__ */ __name((value) => stringify(value), "O"),
  c: /* @__PURE__ */ __name(() => "", "c"),
  C: /* @__PURE__ */ __name((value, exporter, message) => {
    return Logger.color(exporter, Logger.code(message.name, exporter.colors), value);
  }, "C")
};
function* expandError(value, visited = /* @__PURE__ */ new Set()) {
  try {
    if (!(value instanceof Error)) {
      yield value;
      return;
    }
    if (visited.has(value)) return;
    visited.add(value);
    const { cause } = value;
    if (cause) {
      yield* expandError(cause, visited);
      yield value;
      return;
    }
    for (let proto = Object.getPrototypeOf(value); proto; proto = Object.getPrototypeOf(proto)) {
      const name = Object.getOwnPropertyDescriptor(proto, "name")?.value;
      if (name === "AggregateError") {
        const members = value["errors"];
        if (Array.isArray(members)) {
          for (const error of members) {
            yield* expandError(error, visited);
          }
          return;
        }
        break;
      } else if (name === "SuppressedError") {
        if ("error" in value && "suppressed" in value) {
          const { suppressed, error } = value;
          yield* expandError(suppressed, visited);
          yield* expandError(error, visited);
          return;
        }
        break;
      }
    }
  } catch {
  }
  yield value;
}
__name(expandError, "expandError");
var Logger = class {
  constructor(options, service) {
    this.service = service;
    Object.assign(this, options);
    this.error = this._method("error", 0 /* ERROR */);
    this.info = this._method("info", 2 /* INFO */);
    this.warn = this._method("warn", 1 /* WARN */);
    this.debug = this._method("debug", 3 /* DEBUG */);
  }
  service;
  static {
    __name(this, "Logger");
  }
  /**
   * Wrap `value` in ANSI color escape sequences according to `exporter.colors`, or stringify it when color output is disabled.
   * @experimental
   */
  static color(exporter, code, value, decoration = "") {
    if (!exporter.colors) return "" + value;
    return `\x1B[3${code < 8 ? code : "8;5;" + code}${exporter.colors >= 2 ? decoration : ""}m${value}\x1B[0m`;
  }
  /**
   * Compute a deterministic ANSI palette index for `name` based on color depth `level`.
   * @experimental
   */
  static code(name, level) {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = (hash << 3) - hash + name.charCodeAt(i) + 13;
      hash |= 0;
    }
    const colors = !level ? [] : level >= 2 ? c256 : c16;
    return colors[Math.abs(hash) % colors.length];
  }
  /**
   * Format `message` into text using `exporter.formatters` (falling back to
   * built-in formatters) and truncating each line to `exporter.maxLength`
   * (default `10240`).
   * @experimental
   */
  static format(exporter, message) {
    const args = message.args.slice();
    if (args[0] instanceof Error) {
      args[0] = args[0].stack || args[0].message;
      args.unshift("%s");
    } else if (typeof args[0] !== "string") {
      args.unshift("%o");
    }
    let format = args.shift();
    format = format.replace(/%([a-zA-Z%])/g, (match, char) => {
      if (match === "%%") return "%";
      const custom = exporter.formatters?.[char];
      const formatter = custom ?? defaultFormatters[char];
      if (typeof formatter === "function") {
        const value = args.shift();
        return safeFormat(value, () => formatter(value, exporter, message), !custom);
      }
      return match;
    });
    const customO = exporter.formatters?.o;
    const oFormatter = customO ?? defaultFormatters.o;
    for (const arg of args) {
      if (typeof arg === "object" && arg) {
        format += " " + safeFormat(arg, () => oFormatter(arg, exporter, message), !customO);
      } else {
        format += " " + safeFormat(arg, () => arg, true);
      }
    }
    const { maxLength = 10240 } = exporter;
    return format.split(/\r?\n/g).map((line) => {
      return line.slice(0, maxLength) + (line.length > maxLength ? "..." : "");
    }).join("\n");
  }
  _method(type, level) {
    return (...args) => {
      if (args.length === 1 && isObject(args[0])) {
        for (const value of expandError(args[0])) {
          this._dispatch(type, level, [value], false);
        }
      } else {
        this._dispatch(type, level, args, false);
      }
    };
  }
  // Deliver a message to every exporter. A failure of one exporter does not affect the others,
  // and is reported after the message has been delivered to all exporters. A failed report is dropped.
  _dispatch(type, level, args, report) {
    const service = this.service;
    const states = service["_states"];
    const sn = ++service["_snMessage"];
    const ts = Date.now();
    const getState = /* @__PURE__ */ __name((exporter) => {
      let state = states.get(exporter);
      if (!state) states.set(exporter, state = { success: 0 });
      return state;
    }, "getState");
    const resolve = /* @__PURE__ */ __name((exporter) => {
      if (report) return;
      const state = getState(exporter);
      state.success = Math.max(state.success, sn);
    }, "resolve");
    const reject = /* @__PURE__ */ __name((exporter) => {
      if (report) return false;
      const state = getState(exporter);
      const { success, reported } = state;
      if (reported !== void 0 && !(reported < success && success < sn)) return false;
      state.reported = sn;
      return true;
    }, "reject");
    const errors = [];
    for (const exporter of service["exporters"].values()) {
      try {
        const targetLevel = exporter.levels?.[this.name] ?? exporter.levels?.default ?? this.level ?? 2 /* INFO */;
        if (targetLevel < level) continue;
        const message = { sn, ts, type, level, name: this.name, ...this.meta, args };
        const result = exporter.export(message);
        if (isObject(result)) {
          Promise.resolve(result).then(() => resolve(exporter), (error) => {
            if (reject(exporter)) this._report(error);
          });
        } else {
          resolve(exporter);
        }
      } catch (error) {
        if (reject(exporter)) errors.push(error);
      }
    }
    for (const error of errors) this._report(error);
  }
  _report(error) {
    const logger = this.service("logger");
    for (const value of expandError(error)) {
      logger._dispatch("error", 0 /* ERROR */, [value], true);
    }
  }
};
var c16 = [6, 2, 3, 4, 5, 1];
var c256 = [
  20,
  21,
  26,
  27,
  32,
  33,
  38,
  39,
  40,
  41,
  42,
  43,
  44,
  45,
  56,
  57,
  62,
  63,
  68,
  69,
  74,
  75,
  76,
  77,
  78,
  79,
  80,
  81,
  92,
  93,
  98,
  99,
  112,
  113,
  129,
  134,
  135,
  148,
  149,
  160,
  161,
  162,
  163,
  164,
  165,
  166,
  167,
  168,
  169,
  170,
  171,
  172,
  173,
  178,
  179,
  184,
  185,
  196,
  197,
  198,
  199,
  200,
  201,
  202,
  203,
  204,
  205,
  206,
  207,
  208,
  209,
  214,
  215,
  220,
  221
];
var LoggerService = class _LoggerService extends Service {
  static {
    __name(this, "LoggerService");
  }
  bufferSize = 1e3;
  buffer = [];
  _snMessage = 0;
  _snExporter = 0;
  // for each exporter, the serial numbers of the latest ordinary message it delivered and of the latest failure reported
  _states = /* @__PURE__ */ new WeakMap();
  exporters = /* @__PURE__ */ new Map();
  /** @hidden */
  constructor(ctx) {
    super(ctx, "std:logger");
    this.exporter({
      colors: 3,
      export: /* @__PURE__ */ __name((message) => {
        this.buffer.push(message);
        const overflow = this.buffer.length - this.bufferSize;
        if (overflow === 1) {
          this.buffer.shift();
        } else if (overflow > 1) {
          this.buffer.splice(0, overflow);
        }
      }, "export")
    });
    ctx[Context.components].on("error", (fiber, error) => {
      if (fiber.ctx[Context.isolate]["std:logger"] !== ctx[Context.isolate]["std:logger"]) return;
      fiber.ctx.get("std:logger")?.error(error);
    });
  }
  /**
   * Register a log exporter that is removed on unload.
   * @returns a disposer that removes the exporter.
   */
  exporter(exporter) {
    return this.ctx.effect(() => {
      const id = ++this._snExporter;
      this.exporters.set(id, exporter);
      return () => this.exporters.delete(id);
    }, "logger.exporter()");
  }
  [Service.invoke](name) {
    const caller = this[symbols.caller];
    const config = this[Service.resolveIntercept]();
    const fiber = (caller ?? this.ctx).fiber;
    name ??= config.name;
    name ??= hyphenate(fiber.name);
    return new Logger({
      name,
      level: config.level,
      meta: { fiber: new WeakRef(fiber) }
    }, this);
  }
  static {
    for (const type of ["error", "info", "warn", "debug"]) {
      ;
      _LoggerService.prototype[type] = function(...args) {
        return this()[type](...args);
      };
    }
  }
};
var index_default = LoggerService;
export {
  Logger,
  LoggerLevel,
  LoggerService,
  index_default as default
};
