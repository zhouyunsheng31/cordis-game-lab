var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/events.ts
import { defineProperty as defineProperty2, isNullable } from "cosmokit";

// src/utils.ts
import { defineProperty } from "cosmokit";
var kValidationError = /* @__PURE__ */ Symbol.for("ValidationError");
function formatPath(path) {
  return ValidationError.normalizePath(path).map(String).join(".");
}
__name(formatPath, "formatPath");
var ValidationError = class extends TypeError {
  /**
   * Create a `ValidationError` from {@link https://standardschema.dev/ | Standard Schema} validation issues.
   * @param message - summary prefix prepended to the formatted issue list (defaults to `'invalid config'`).
   */
  constructor(issues, message = "invalid config") {
    super(`${message}:
` + issues.map((issue) => {
      if (issue.path?.length) {
        return `  - ${issue.message} (at ${formatPath(issue.path)})`;
      } else {
        return `  - ${issue.message}`;
      }
    }).join("\n"));
    this.issues = issues;
  }
  issues;
  static {
    __name(this, "ValidationError");
  }
  /** Test whether `error` is a `ValidationError`. */
  static is(error) {
    return !!error?.[kValidationError];
  }
  /**
   * Extract plain property keys from a Standard Schema issue path.
   * @hidden
   */
  static normalizePath(path = []) {
    return path.map((segment) => typeof segment === "object" ? segment.key : segment);
  }
};
Object.defineProperties(ValidationError.prototype, {
  name: { value: "ValidationError", writable: true, configurable: true },
  [kValidationError]: { value: true }
});
function resolveConfig(runtime, config) {
  if (!runtime.Config) return config;
  const result = runtime.Config["~standard"].validate(config);
  if ("then" in result) {
    throw new TypeError("Async config validation is not supported");
  }
  if (result.issues) {
    throw new ValidationError(result.issues);
  } else {
    return result.value;
  }
}
__name(resolveConfig, "resolveConfig");
var DisposableList = class {
  static {
    __name(this, "DisposableList");
  }
  sn = 0;
  head = /* @__PURE__ */ new Map();
  tail = /* @__PURE__ */ new Map();
  weak = /* @__PURE__ */ new WeakMap();
  /** Number of entries currently in the list. */
  get length() {
    return this.head.size + this.tail.size;
  }
  /** Append `value` to the end of the list and return a disposer that removes this insertion. */
  push(value) {
    const sn = ++this.sn;
    this.tail.set(sn, value);
    this.weak.set(value, sn);
    return () => {
      this.tail.delete(sn);
    };
  }
  /** Prepend `value` to the start of the list and return a disposer that removes this insertion. */
  unshift(value) {
    const sn = -++this.sn;
    this.head.set(sn, value);
    this.weak.set(value, sn);
    return () => {
      this.head.delete(sn);
    };
  }
  /**
   * Remove the most recent insertion of `value` from the list.
   * @hidden
   */
  delete(value) {
    const sn = this.weak.get(value);
    if (!sn) return;
    (sn < 0 ? this.head : this.tail).delete(sn);
  }
  /** Remove all entries and return them in iteration order. */
  drain() {
    const values = [...this];
    this.head.clear();
    this.tail.clear();
    return values;
  }
  /** @hidden */
  [Symbol.iterator]() {
    if (!this.head.size) return this.tail.values();
    return [...this.head.values()].reverse().concat([...this.tail.values()]).values();
  }
  /** @hidden */
  [/* @__PURE__ */ Symbol.for("nodejs.util.inspect.custom")]() {
    return [...this];
  }
};
var symbols = {
  // internal symbols
  shadow: /* @__PURE__ */ Symbol.for("cordis.shadow"),
  caller: /* @__PURE__ */ Symbol.for("cordis.caller"),
  receiver: /* @__PURE__ */ Symbol.for("cordis.receiver"),
  original: /* @__PURE__ */ Symbol.for("cordis.original"),
  decorator: /* @__PURE__ */ Symbol.for("cordis.decorator"),
  initHooks: /* @__PURE__ */ Symbol.for("cordis.initHooks"),
  checkProto: /* @__PURE__ */ Symbol.for("cordis.checkProto"),
  // context symbols
  root: /* @__PURE__ */ Symbol.for("cordis.root"),
  filter: /* @__PURE__ */ Symbol.for("cordis.filter"),
  isolate: /* @__PURE__ */ Symbol.for("cordis.isolate"),
  intercept: /* @__PURE__ */ Symbol.for("cordis.intercept"),
  events: /* @__PURE__ */ Symbol.for("cordis.events"),
  services: /* @__PURE__ */ Symbol.for("cordis.services"),
  components: /* @__PURE__ */ Symbol.for("cordis.components"),
  // service symbols
  init: /* @__PURE__ */ Symbol.for("cordis.init"),
  check: /* @__PURE__ */ Symbol.for("cordis.check"),
  invoke: /* @__PURE__ */ Symbol.for("cordis.invoke"),
  metadata: /* @__PURE__ */ Symbol.for("cordis.metadata"),
  extend: /* @__PURE__ */ Symbol.for("cordis.extend"),
  tracker: /* @__PURE__ */ Symbol.for("cordis.tracker"),
  mergeIntercept: /* @__PURE__ */ Symbol.for("cordis.mergeIntercept"),
  resolveIntercept: /* @__PURE__ */ Symbol.for("cordis.resolveIntercept")
};
var GeneratorFunction = function* () {
}.constructor;
var AsyncGeneratorFunction = async function* () {
}.constructor;
function isConstructor(func) {
  if (!func.prototype) return false;
  if (func instanceof GeneratorFunction) return false;
  if (AsyncGeneratorFunction !== Function && func instanceof AsyncGeneratorFunction) return false;
  return true;
}
__name(isConstructor, "isConstructor");
function joinPrototype(proto1, proto2) {
  if (proto1 === Object.prototype) return proto2;
  const result = Object.create(joinPrototype(Object.getPrototypeOf(proto1), proto2));
  for (const key of Reflect.ownKeys(proto1)) {
    Object.defineProperty(result, key, Object.getOwnPropertyDescriptor(proto1, key));
  }
  return result;
}
__name(joinPrototype, "joinPrototype");
function isObject(value) {
  return value && (typeof value === "object" || typeof value === "function");
}
__name(isObject, "isObject");
function getPropertyDescriptor(target, prop) {
  let proto = target;
  while (proto) {
    const desc = Reflect.getOwnPropertyDescriptor(proto, prop);
    if (desc) return desc;
    proto = Object.getPrototypeOf(proto);
  }
}
__name(getPropertyDescriptor, "getPropertyDescriptor");
function getTraceable(ctx, value) {
  if (!isObject(value)) return value;
  if (Object.hasOwn(value, symbols.shadow)) {
    return Object.getPrototypeOf(value);
  }
  const tracker = value[symbols.tracker];
  if (!tracker) return value;
  return createTraceable(ctx, value, tracker);
}
__name(getTraceable, "getTraceable");
function withProps(target, props) {
  if (!props) return target;
  return new Proxy(target, {
    get: /* @__PURE__ */ __name((target2, prop, receiver) => {
      if (prop in props && prop !== "constructor") return Reflect.get(props, prop, receiver);
      return Reflect.get(target2, prop, receiver);
    }, "get"),
    set: /* @__PURE__ */ __name((target2, prop, value, receiver) => {
      if (prop in props && prop !== "constructor") return Reflect.set(props, prop, value, receiver);
      return Reflect.set(target2, prop, value, receiver);
    }, "set")
  });
}
__name(withProps, "withProps");
function withProp(target, prop, value) {
  return withProps(target, Object.defineProperty(/* @__PURE__ */ Object.create(null), prop, {
    value,
    writable: false
  }));
}
__name(withProp, "withProp");
function getUseSite(ctx) {
  return ctx[symbols.shadow] ? Object.getPrototypeOf(ctx) : ctx;
}
__name(getUseSite, "getUseSite");
function createShadow(useSite, target, property, receiver) {
  if (!property) return receiver;
  const value = getPropertyDescriptor(target, property)?.value;
  if (!value) return receiver;
  const defSite = value[symbols.shadow] ?? value;
  return withProp(receiver, property, useSite.extend({ [symbols.shadow]: defSite }));
}
__name(createShadow, "createShadow");
function createShadowMethod(ctx, value, outer, shadow) {
  return new Proxy(value, {
    apply: /* @__PURE__ */ __name((target, thisArg, args) => {
      if (thisArg === outer) thisArg = shadow;
      return getTraceable(ctx, Reflect.apply(target, thisArg, args));
    }, "apply")
  });
}
__name(createShadowMethod, "createShadowMethod");
function createTraceable(ctx, value, tracker) {
  const defSite = ctx[symbols.shadow] ?? ctx;
  const useSite = getUseSite(ctx);
  const proxy = new Proxy(value, {
    get: /* @__PURE__ */ __name((target, prop, receiver) => {
      if (prop === symbols.original) return target;
      if (prop === symbols.caller) return defSite;
      if (prop === tracker.property) return useSite;
      if (typeof prop === "symbol") {
        return Reflect.get(target, prop, receiver);
      }
      if (tracker.associate && useSite[symbols.services]["props"][`${tracker.associate}:${prop}`]) {
        return Reflect.get(ctx, `${tracker.associate}:${prop}`, withProp(ctx, symbols.receiver, receiver));
      }
      let shadow, innerValue;
      const desc = getPropertyDescriptor(target, prop);
      if (desc && "value" in desc) {
        innerValue = desc.value;
      } else {
        shadow = createShadow(useSite, target, tracker.property, receiver);
        innerValue = Reflect.get(target, prop, shadow);
      }
      const innerTracker = innerValue?.[symbols.tracker];
      if (innerTracker) {
        return createTraceable(useSite, innerValue, innerTracker);
      } else if (!tracker.noShadow && typeof innerValue === "function") {
        shadow ??= createShadow(useSite, target, tracker.property, receiver);
        return createShadowMethod(useSite, innerValue, receiver, shadow);
      } else {
        return innerValue;
      }
    }, "get"),
    set: /* @__PURE__ */ __name((target, prop, value2, receiver) => {
      if (prop === symbols.original) return false;
      if (prop === symbols.caller) return false;
      if (prop === tracker.property) return false;
      if (typeof prop === "symbol") {
        return Reflect.set(target, prop, value2, receiver);
      }
      if (tracker.associate && useSite[symbols.services]["props"][`${tracker.associate}:${prop}`]) {
        return Reflect.set(ctx, `${tracker.associate}:${prop}`, value2, withProp(ctx, symbols.receiver, receiver));
      }
      const shadow = createShadow(useSite, target, tracker.property, receiver);
      return Reflect.set(target, prop, value2, shadow);
    }, "set"),
    apply: /* @__PURE__ */ __name((target, thisArg, args) => {
      const receiver = tracker.noShadow ? proxy : createShadow(useSite, target, tracker.property, proxy);
      return applyTraceable(receiver, target, thisArg, args);
    }, "apply")
  });
  return proxy;
}
__name(createTraceable, "createTraceable");
function applyTraceable(proxy, value, thisArg, args) {
  if (!value[symbols.invoke]) return Reflect.apply(value, thisArg, args);
  return value[symbols.invoke].apply(proxy, args);
}
__name(applyTraceable, "applyTraceable");
function createCallable(name, proto, tracker) {
  const self = /* @__PURE__ */ __name(function(...args) {
    const proxy = createTraceable(self["ctx"], self, tracker);
    return Reflect.apply(proxy, this, args);
  }, "self");
  defineProperty(self, "name", name);
  return Object.setPrototypeOf(self, proto);
}
__name(createCallable, "createCallable");
function handleError(info, reason, getStack) {
  if (typeof reason?.stack !== "string") throw reason;
  const innerLines = info.error.stack.split("\n");
  const lines = reason.stack.split("\n");
  let index = lines.indexOf(innerLines[2]);
  if (index === -1) throw reason;
  index -= info.offset;
  while (index > 0) {
    if (!lines[index - 1].endsWith(" (<anonymous>)")) break;
    index -= 1;
  }
  lines.splice(index, Infinity, ...getStack());
  reason.stack = lines.join("\n");
  throw reason;
}
__name(handleError, "handleError");
function composeError(callback, getStack = buildStack()) {
  const info = { offset: 1, error: new Error() };
  try {
    const result = callback(info);
    if (isObject(result) && "then" in result) {
      return result.then(void 0, (reason) => handleError(info, reason, getStack));
    } else {
      return result;
    }
  } catch (reason) {
    handleError(info, reason, getStack);
  }
}
__name(composeError, "composeError");
function formatError(reason, getStack) {
  if (typeof reason?.stack === "string") return reason;
  const error = new Error(typeof reason === "symbol" ? reason.toString() : reason);
  const lines = error.stack.split("\n");
  lines.splice(1, Infinity, ...getStack());
  error.stack = lines.join("\n");
  return error;
}
__name(formatError, "formatError");
function createSuppressedError() {
  const data = /* @__PURE__ */ __name((value) => ({
    value,
    writable: true,
    configurable: true,
    enumerable: false
  }), "data");
  function SuppressedError3(error, suppressed, message) {
    const result = Reflect.construct(Error, [message], new.target ?? SuppressedError3);
    return Object.defineProperties(result, {
      error: data(error),
      suppressed: data(suppressed)
    });
  }
  __name(SuppressedError3, "SuppressedError");
  Object.setPrototypeOf(SuppressedError3, Error);
  Object.setPrototypeOf(SuppressedError3.prototype, Error.prototype);
  Object.defineProperties(SuppressedError3.prototype, {
    name: data("SuppressedError"),
    message: data("")
  });
  Object.defineProperty(SuppressedError3, "prototype", { writable: false });
  return SuppressedError3;
}
__name(createSuppressedError, "createSuppressedError");
var SuppressedError2 = globalThis.SuppressedError ?? createSuppressedError();
function buildStack(offset = 0) {
  const outerError = new Error();
  return () => outerError.stack.split("\n").slice(3 + offset);
}
__name(buildStack, "buildStack");

// src/events.ts
function aggregate(name, errors) {
  if (!errors.length) return;
  const label = typeof name === "symbol" ? String(name) : `"${name}"`;
  throw new AggregateError(errors, `one or more listeners of event ${label} failed`);
}
__name(aggregate, "aggregate");
var EventEmitter = class {
  /**
   * Create an `EventEmitter` scoped to `ctx`.
   * @expandType EventEmitter.Options section
   */
  constructor(ctx, options = {}) {
    this.ctx = ctx;
    this.options = options;
    defineProperty2(this, symbols.tracker, {
      property: "ctx",
      noShadow: true
    });
    this.ctx = getUseSite(ctx);
  }
  ctx;
  options;
  static {
    __name(this, "EventEmitter");
  }
  _hooks = /* @__PURE__ */ Object.create(null);
  /**
   * Define `methods` on `proto`, each forwarding to the emitter held in `property` of the receiver.
   * Throws if `proto` already defines one of `methods`.
   * @experimental
   * @expandType EventEmitter.Method
   */
  static mixin(proto, property, methods) {
    for (const key of methods) {
      if (key in proto) throw new Error(`property "${key}" is already defined on the prototype`);
      defineProperty2(proto, key, function(...args) {
        return this[property][key](...args);
      });
    }
  }
  _resolve(args) {
    const thisArg = typeof args[0] === "object" || typeof args[0] === "function" ? args.shift() : null;
    const name = args.shift();
    const filter = thisArg?.[symbols.filter];
    const hooks = (this._hooks[name] || []).filter((hook) => hook.global || !filter || filter.call(thisArg, hook.ctx));
    return [thisArg, hooks, name];
  }
  emit(...args) {
    const [thisArg, hooks, name] = this._resolve(args);
    const errors = [];
    for (const hook of hooks) {
      if (hook.removed) continue;
      try {
        const result = Reflect.apply(hook.callback, thisArg, args);
        if (isObject(result)) {
          Promise.resolve(result).catch((error) => hook.ctx[symbols.components]["_reportError"](hook.ctx.fiber, error));
        }
      } catch (error) {
        errors.push(error);
      }
    }
    aggregate(name, errors);
  }
  async emitAsync(...args) {
    const [thisArg, hooks, name] = this._resolve(args);
    const results = await Promise.allSettled(hooks.map(async (hook) => {
      if (!hook.removed) return Reflect.apply(hook.callback, thisArg, args);
    }));
    const errors = results.filter((result) => result.status === "rejected");
    aggregate(name, errors.map((error) => error.reason));
  }
  bail(...args) {
    const [thisArg, hooks] = this._resolve(args);
    for (const hook of hooks) {
      if (hook.removed) continue;
      const result = Reflect.apply(hook.callback, thisArg, args);
      if (!isNullable(result)) return result;
    }
  }
  async bailAsync(...args) {
    const [thisArg, hooks] = this._resolve(args);
    for (const hook of hooks) {
      if (hook.removed) continue;
      const result = await Reflect.apply(hook.callback, thisArg, args);
      if (!isNullable(result)) return result;
    }
  }
  cascade(...args) {
    const [thisArg, hooks] = this._resolve(args);
    const inner = args.pop();
    let index = 0;
    const dispatch = /* @__PURE__ */ __name(() => {
      while (hooks[index]?.removed) index++;
      const hook = hooks[index++];
      if (!hook) return inner();
      let called = false;
      const next = /* @__PURE__ */ __name(() => {
        if (called) throw new Error("next() called multiple times");
        called = true;
        return dispatch();
      }, "next");
      return Reflect.apply(hook.callback, thisArg, [...args, next]);
    }, "dispatch");
    return dispatch();
  }
  parallel(...args) {
    return Reflect.apply(this.emitAsync, this, args);
  }
  serial(...args) {
    return Reflect.apply(this.bailAsync, this, args);
  }
  waterfall(...args) {
    return Reflect.apply(this.cascade, this, args);
  }
  _register(label, name, callback, options) {
    const method = options.prepend ? "unshift" : "push";
    return this.ctx.fiber.effect(() => {
      const hooks = this._hooks[name] ??= [];
      const hook = { ctx: this.ctx, callback, ...options };
      hooks[method](hook);
      return () => this._unregister(name, hook);
    }, label);
  }
  _unregister(name, hook) {
    hook.removed = true;
    const hooks = this._hooks[name];
    if (!hooks) return;
    const index = hooks.indexOf(hook);
    if (index >= 0) {
      hooks.splice(index, 1);
      if (!hooks.length) delete this._hooks[name];
      return true;
    }
  }
  on(name, listener, options = {}) {
    this.ctx.fiber.assertRunning();
    listener = this.ctx[symbols.services]["bind"](listener);
    const label = `${this.options.label ?? "ctx"}.on(${typeof name === "symbol" ? name.toString() : JSON.stringify(name)})`;
    const next = /* @__PURE__ */ __name((callback = listener, _options = options) => this._register(label, name, callback, _options), "next");
    if (!this.options.register) return next();
    return this.options.register.call(this.ctx, name, listener, options, next);
  }
  once(name, listener, options) {
    let called = false;
    let registering = true;
    const dispose = this.on(name, function(...args) {
      if (called) return;
      called = true;
      if (!registering) dispose();
      return listener.apply(this, args);
    }, options);
    registering = false;
    if (called) dispose();
    return dispose;
  }
};
var forwarded = {
  "internal/update": ["fiber", "update"],
  "internal/fiber": [symbols.components, "fiber"],
  "internal/replace": [symbols.components, "replace"],
  "internal/status": [symbols.components, "status"],
  "internal/config": [symbols.components, "config"],
  "internal/get": [symbols.services, "get"],
  "internal/set": [symbols.services, "set"],
  "internal/service": [symbols.services, "service"]
};
function forwardInternal(name, listener, options, next) {
  if (typeof name !== "string" || !Object.hasOwn(forwarded, name)) return next();
  const [host, event] = forwarded[name];
  return this[host].on(event, listener, options);
}
__name(forwardInternal, "forwardInternal");

// src/reflect.ts
import { defineProperty as defineProperty3, isNullable as isNullable2 } from "cosmokit";
function enhanceAccessError(placeholder) {
  const error = new Error(placeholder.message);
  const lines = error.stack.split("\n");
  lines.splice(0, 3, `Error: ${error.message}`);
  error.stack = lines.join("\n");
  return error;
}
__name(enhanceAccessError, "enhanceAccessError");
function createAccessError(message) {
  const error = Object.create(Error.prototype);
  error.message = message;
  return error;
}
__name(createAccessError, "createAccessError");
var RESERVED_WORDS = ["prototype", "then"];
var INTERNAL_SERVICES = [symbols.events, symbols.services, symbols.components];
function isSpecialProperty(prop) {
  return typeof prop === "symbol" || RESERVED_WORDS.includes(prop) || parseInt(prop).toString() === prop || prop.startsWith("_");
}
__name(isSpecialProperty, "isSpecialProperty");
var NamespaceHandler = class {
  constructor(ctx, prefix) {
    this.ctx = ctx;
    this.prefix = prefix;
  }
  ctx;
  prefix;
  static {
    __name(this, "NamespaceHandler");
  }
  get(target, prop) {
    if (prop === symbols.original) return target;
    if (isSpecialProperty(prop)) return Reflect.get(target, prop);
    return Reflect.get(this.ctx, this.prefix + prop);
  }
  set(target, prop, value) {
    if (isSpecialProperty(prop)) return false;
    return Reflect.set(this.ctx, this.prefix + prop, value);
  }
  has(target, prop) {
    if (isSpecialProperty(prop)) return Reflect.has(target, prop);
    return Reflect.has(this.ctx, this.prefix + prop);
  }
};
function locate(ctx, name) {
  const key = ctx[symbols.isolate][name];
  let table = ctx[symbols.isolate];
  let fiber = ctx.fiber;
  while (true) {
    let impl;
    for (const provision of fiber["provisions"]) {
      if (provision.name === name && provision.ctx[symbols.isolate][name] === key) impl = provision;
    }
    if (impl) return { impl };
    while (table !== fiber.ctx[symbols.isolate]) {
      if (!table || Object.hasOwn(table, name)) return;
      table = Object.getPrototypeOf(table);
    }
    const committed = fiber["committed"];
    if (name in (committed ?? fiber.inject)) return { fiber, impl: committed?.[name] };
    if (!fiber.runtime) return;
    fiber = fiber.parent.fiber;
  }
}
__name(locate, "locate");
var ServiceRegistry = class {
  /** @hidden */
  constructor(ctx) {
    this.ctx = ctx;
    defineProperty3(this, symbols.tracker, {
      property: "ctx",
      noShadow: true
    });
    this._events = new EventEmitter(ctx, { label: "ctx[Context.services]" });
    this.mixin(symbols.services, ["get", "set", "provide"]);
    this.mixin("fiber", ["runtime", "effect"]);
    this.mixin(symbols.components, ["inject", "use", "plugin"]);
    this.mixin(symbols.events, ["on", "once", "emit", "emitAsync", "bail", "bailAsync", "cascade", "parallel", "serial", "waterfall"]);
  }
  ctx;
  static {
    __name(this, "ServiceRegistry");
  }
  /** Proxy traps implementing property resolution on `Context`. */
  static handler = {
    get: /* @__PURE__ */ __name((target, prop, ctx) => {
      if (INTERNAL_SERVICES.includes(prop)) {
        return getTraceable(ctx, Reflect.get(target, prop, ctx));
      }
      if (isSpecialProperty(prop)) {
        return Reflect.get(target, prop, ctx);
      }
      if (Reflect.has(target, prop)) {
        return getTraceable(ctx, Reflect.get(target, prop, ctx));
      }
      const error = createAccessError(`cannot get property "${prop}" without inject`);
      try {
        const def = target[symbols.services].props[prop];
        if (def?.type === "accessor") {
          return def.get.call(ctx, ctx[symbols.receiver], error);
        }
        const defSite = ctx[symbols.shadow] ?? ctx;
        if (!defSite.fiber.runtime) return getTraceable(ctx, ctx[symbols.services]._getImpl(prop, false)?.value);
        return target[symbols.services]["_events"].cascade("get", ctx, prop, error, () => {
          const result = locate(defSite, prop);
          if (!result) throw error;
          if (result.impl) return getTraceable(ctx, result.impl.value);
          error.message = `cannot get required service "${prop}" in inactive context`;
          throw error;
        });
      } catch (e) {
        throw e === error ? enhanceAccessError(e) : e;
      }
    }, "get"),
    set: /* @__PURE__ */ __name((target, prop, value, ctx) => {
      if (isSpecialProperty(prop)) {
        return Reflect.set(target, prop, value, ctx);
      }
      const error = createAccessError(`cannot set property "${prop}" without provide`);
      const def = target[symbols.services].props[prop];
      if (!def) {
        if (!ctx.fiber.runtime) return Reflect.set(target, prop, value, ctx);
        throw enhanceAccessError(error);
      }
      try {
        if (def.type === "accessor") {
          if (!def.set) return false;
          return def.set.call(ctx, value, ctx[symbols.receiver], error);
        }
        return target[symbols.services]["_events"].cascade("set", ctx, prop, value, error, () => {
          return ctx[symbols.services].set(prop, value);
        });
      } catch (e) {
        throw e === error ? enhanceAccessError(e) : e;
      }
    }, "set"),
    has: /* @__PURE__ */ __name((target, prop) => {
      if (isSpecialProperty(prop)) {
        return Reflect.has(target, prop);
      }
      if (Reflect.has(target, prop)) return true;
      return !!target[symbols.services].props[prop];
    }, "has")
  };
  /**
   * Map from isolation realm symbols to active service implementation records.
   * @experimental
   * @hidden
   */
  store = /* @__PURE__ */ Object.create(null);
  props = /* @__PURE__ */ Object.create(null);
  _implCounter = 0;
  _events;
  static {
    EventEmitter.mixin(this.prototype, "_events", ["on"]);
  }
  get(name) {
    const impl = this._getImpl(name, false);
    if (!impl) return;
    const defSite = this[symbols.caller] ?? this.ctx;
    if (!impl.ctx.fiber.isReady) {
      if (locate(defSite, name)?.impl !== impl) return;
    }
    const ctx = defSite === this.ctx ? this.ctx : this.ctx.extend({ [symbols.shadow]: defSite });
    return getTraceable(ctx, impl.value);
  }
  /** Look up the `Impl` record for `name` in the current isolation realm. */
  _getImpl(name, strict = true) {
    const key = this.ctx[symbols.isolate][name];
    const impl = key && this.store[key];
    if (!impl) return;
    if (strict && !impl.ctx.fiber.isReady) return;
    return impl;
  }
  set(name, value) {
    const key = this.ctx[symbols.isolate][name];
    const impl = this.store[key];
    if (!impl) {
      throw new Error(`cannot set property "${name}" without provide`);
    }
    if (impl.ctx.fiber !== this.ctx.fiber) {
      throw new Error(`cannot set property "${name}" in multiple fibers`);
    }
    impl.value = value;
    return true;
  }
  provide(name, value, check) {
    return this.ctx.fiber.effect(() => {
      if (!this.props[name]) {
        this.props[name] ??= { type: "service" };
      } else if (this.props[name].type !== "service") {
        throw new Error(`property "${name}" is already declared as ${this.props[name].type}`);
      }
      this.props[name] = { type: "service" };
      this.ctx[symbols.root][symbols.isolate][name] ??= Symbol(name);
      const key = this.ctx[symbols.isolate][name];
      const impl = { uid: ++this._implCounter, name, value, ctx: this.ctx, check, isolate: key, dependents: /* @__PURE__ */ new Set() };
      if (this.store[key]) {
        throw new Error(`service "${name}" has been registered at <${this.store[key].ctx.fiber.name}>`);
      }
      this.store[key] = impl;
      this.ctx.fiber["provisions"].add(impl);
      if (this.ctx.fiber.isReady) {
        this.notify([name]);
      }
      return async () => {
        if (this.store[impl.isolate] === impl) delete this.store[impl.isolate];
        this.ctx.isolate(name, impl.isolate)[symbols.services].notify([name]);
        await new Promise((resolve) => {
          impl.release = resolve;
          if (!impl.dependents.size) resolve();
        });
        impl.release = void 0;
        this.ctx.fiber["provisions"].delete(impl);
      };
    }, `ctx.provide(${JSON.stringify(name)})`);
  }
  /**
   * Re-evaluate fibers depending on `names` within isolation realms matching `filter`.
   * @experimental
   */
  notify(names, filter = (ctx, name) => ctx[symbols.isolate][name] === this.ctx[symbols.isolate][name]) {
    for (const runtime of this.ctx[symbols.components].values()) {
      for (const fiber of [...runtime.fibers]) {
        let hasUpdate = false;
        for (const name of names) {
          if (!(name in fiber.inject)) continue;
          if (!filter(fiber.ctx, name)) continue;
          hasUpdate = true;
          fiber["_checkImpl"](name);
        }
        if (!hasUpdate) continue;
        fiber["_refresh"]();
      }
    }
    for (const name of names) {
      const self = Object.create(this.ctx);
      self[symbols.filter] = (target) => filter(target, name);
      try {
        this._events.emit(self, "service", name, this._getImpl(name, false)?.value);
      } catch (error) {
        this.ctx[symbols.components]["_reportError"](this.ctx.fiber, error);
      }
    }
  }
  /**
   * Define a computed context property backed by `get` and optional `set` hooks.
   * Throws if `name` is already declared.
   * @experimental
   * @hidden
   */
  accessor(name, options) {
    return this.ctx.fiber.effect(() => {
      if (name in this.props) {
        throw new Error(`property "${name}" is already declared as ${this.props[name].type}`);
      }
      this.props[name] = { type: "accessor", ...options };
      return () => delete this.props[name];
    }, `ctx.accessor(${JSON.stringify(name)})`);
  }
  /**
   * Expose `name:key` as `ctx[name][key]` in the accessing context.
   * @experimental
   * @hidden
   */
  namespace(name) {
    const target = Object.freeze(/* @__PURE__ */ Object.create(null));
    const prefix = name + ":";
    return this.accessor(name, {
      get() {
        return new Proxy(target, new NamespaceHandler(this, prefix));
      }
    });
  }
  mixin(source, mixins) {
    const self = this;
    return this.ctx.fiber.effect(function* () {
      const entries = Array.isArray(mixins) ? mixins.map((key) => [key, key]) : Object.entries(mixins);
      const getTarget = /* @__PURE__ */ __name((ctx, error) => {
        return ctx[source];
      }, "getTarget");
      for (const [key, value] of entries) {
        yield self.accessor(value, {
          get(receiver, error) {
            const service = getTarget(this, error);
            if (isNullable2(service)) return service;
            const mixin = receiver ? withProps(receiver, service) : service;
            const value2 = Reflect.get(service, key, mixin);
            if (typeof value2 !== "function") return value2;
            return value2.bind(mixin ?? service);
          },
          set(value2, receiver, error) {
            const service = getTarget(this, error);
            const mixin = receiver ? withProps(receiver, service) : service;
            return Reflect.set(service, key, value2, mixin);
          }
        });
      }
    }, `ctx.mixin(${typeof source === "symbol" ? source.toString() : JSON.stringify(source)})`);
  }
  trace(value) {
    return getTraceable(this.ctx, value);
  }
  bind(callback) {
    return new Proxy(callback, {
      apply: /* @__PURE__ */ __name((target, thisArg, args) => {
        return Reflect.apply(target, this.trace(thisArg), args.map((arg) => this.trace(arg)));
      }, "apply"),
      construct: /* @__PURE__ */ __name((target, args, newTarget) => {
        return Reflect.construct(target, args.map((arg) => this.trace(arg)), newTarget);
      }, "construct")
    });
  }
};

// src/component.ts
import { defineProperty as defineProperty4 } from "cosmokit";

// src/fiber.ts
import { isNullable as isNullable3 } from "cosmokit";
var FiberState = /* @__PURE__ */ ((FiberState3) => {
  FiberState3[FiberState3["PENDING"] = 0] = "PENDING";
  FiberState3[FiberState3["LOADING"] = 1] = "LOADING";
  FiberState3[FiberState3["ACTIVE"] = 2] = "ACTIVE";
  FiberState3[FiberState3["FAILED"] = 3] = "FAILED";
  FiberState3[FiberState3["DISPOSED"] = 4] = "DISPOSED";
  FiberState3[FiberState3["UNLOADING"] = 5] = "UNLOADING";
  FiberState3[FiberState3["UPDATING"] = 6] = "UPDATING";
  return FiberState3;
})(FiberState || {});
function createUpdate(config) {
  const update = { ...Promise.withResolvers(), config };
  update.promise.catch(() => {
  });
  return update;
}
__name(createUpdate, "createUpdate");
var FiberError = class _FiberError extends Error {
  /** @hidden */
  constructor(code, message) {
    super(message ?? _FiberError.messages[code]);
    this.code = code;
  }
  code;
  static {
    __name(this, "FiberError");
  }
};
Object.defineProperty(FiberError.prototype, "name", {
  value: "FiberError",
  writable: true,
  configurable: true
});
((FiberError2) => {
  FiberError2.messages = {
    NOT_RUNNING: "fiber is not running",
    DISPOSED: "fiber has been disposed",
    SUPERSEDED: "update superseded before it was applied"
  };
})(FiberError || (FiberError = {}));
var INACTIVE = "__INACTIVE__";
function drain(disposables) {
  let hasError = false;
  let error;
  const record = /* @__PURE__ */ __name((reason) => {
    if (hasError) {
      error = new SuppressedError2(reason, error, "An error was suppressed during disposal");
    } else {
      hasError = true;
      error = reason;
    }
  }, "record");
  const items = disposables.drain().reverse();
  const drainAsync = /* @__PURE__ */ __name(async (first, start) => {
    try {
      await first;
    } catch (reason) {
      record(reason);
    }
    for (let i = start; i < items.length; i++) {
      const dispose = items[i];
      try {
        await dispose();
      } catch (reason) {
        record(reason);
      }
    }
    if (hasError) throw error;
  }, "drainAsync");
  for (let i = 0; i < items.length; i++) {
    const dispose = items[i];
    try {
      const result = dispose();
      if (isObject(result) && "then" in result) {
        return drainAsync(result, i + 1);
      }
    } catch (reason) {
      record(reason);
    }
  }
  if (hasError) throw error;
}
__name(drain, "drain");
var Fiber = class {
  /**
   * @experimental
   * @hidden
   */
  constructor(parent, config, inject, runtime, options = {}) {
    this.parent = parent;
    this.config = config;
    this.inject = inject;
    this.runtime = runtime;
    this.options = options;
    const getStack = options.getStack ?? (() => []);
    if (runtime) {
      this.uid = parent[symbols.components]["counter"];
      this.ctx = parent.extend({ fiber: this });
      this._events = new EventEmitter(this.ctx, { label: "ctx.fiber" });
      this._runner = {
        epoch: INACTIVE,
        getStack,
        execute: /* @__PURE__ */ __name(function() {
          const { callback } = this.runtime;
          const resolved = this._resolveUpdate();
          const config2 = resolved ? resolved.config : this._resolve(this.config);
          this._instance = void 0;
          if (isConstructor(callback)) {
            const instance = this._instance = new callback(this.ctx, config2);
            for (const hook of instance?.[symbols.initHooks] ?? []) {
              hook();
            }
            return instance?.[symbols.init]?.();
          } else {
            return callback(this.ctx, config2);
          }
        }, "execute")
      };
      for (const name of Object.keys(this.inject)) {
        this._checkImpl(name);
      }
      this.dispose = parent.fiber.effect(() => {
        this._remove = runtime.fibers.push(this);
        this._callback(() => this.ctx[symbols.components]["_events"].emit("fiber", this));
        this._refresh();
        return async () => {
          this.uid = null;
          for (const update of this._pendingUpdates.splice(0)) {
            update.reject(new FiberError("SUPERSEDED"));
          }
          const runtime2 = this.runtime;
          this._remove();
          if (!runtime2.fibers.length) {
            this.ctx[symbols.components]["_unregister"](runtime2);
          }
          this._callback(() => this.ctx[symbols.components]["_events"].emit("fiber", this));
          this._setEpoch(INACTIVE);
          this._callback(this.options.dispose);
          while (this._inertia) {
            await this._inertia;
          }
          this._failure = void 0;
          this._updateState(() => {
          });
        };
      }, "ctx.use()");
    } else {
      this.uid = 0;
      this.ctx = parent;
      this._events = new EventEmitter(this.ctx, { label: "ctx.fiber" });
      this._state = 2 /* ACTIVE */;
      this.committed = /* @__PURE__ */ Object.create(null);
      this._runner = {
        epoch: "0",
        getStack,
        execute: /* @__PURE__ */ __name(() => {
        }, "execute")
      };
      this.dispose = async () => {
        this.restart();
        await this;
      };
    }
  }
  parent;
  config;
  inject;
  runtime;
  options;
  static {
    __name(this, "Fiber");
  }
  /**
   * Unique identifier within the registry; `0` for the root fiber and `null` once disposed.
   * @experimental
   * @hidden
   */
  uid;
  /** Context created for this fiber's component. */
  ctx;
  /** Dispose this fiber (or restart the root fiber) and resolve once teardown completes. */
  dispose;
  _state = 0 /* PENDING */;
  _inertia;
  committed;
  provisions = /* @__PURE__ */ new Set();
  _events;
  static {
    EventEmitter.mixin(this.prototype, "_events", ["on"]);
  }
  _disposables = new DisposableList();
  _effects = /* @__PURE__ */ new WeakMap();
  _failure;
  _execution;
  _instance;
  _revision = 0;
  _runner;
  _store = /* @__PURE__ */ Object.create(null);
  _release;
  _remove;
  _pendingUpdates = [];
  /**
   * Current lifecycle state of this fiber.
   * @see https://cordis.dev/guide/cordis/advanced/fiber#lifecycle
   */
  get state() {
    return this._state;
  }
  /**
   * Snapshot of the current lifecycle state of this fiber and its associated data:
   * - {@link FiberState.PENDING}: `missing` lists the required services that are currently unavailable;
   * - {@link FiberState.LOADING} and {@link FiberState.UNLOADING}: `inertia` is the promise for the in-flight phase ({@link Fiber.inertia});
   * - {@link FiberState.ACTIVE}: `value` is the instance of the current execution, if the component is a class;
   * - {@link FiberState.UPDATING}: both `value` and `inertia`, as defined above;
   * - {@link FiberState.FAILED}: `error` is the failure;
   * - {@link FiberState.DISPOSED}: no further information.
   * @experimental
   * @expandType Snapshot
   * @see https://cordis.dev/guide/cordis/advanced/fiber#settled-and-inertial-states
   */
  get snapshot() {
    const state = this._state;
    switch (state) {
      case 0 /* PENDING */:
        return { state, missing: Object.keys(this.inject).filter((name) => !this._store[name]) };
      case 1 /* LOADING */:
        return { state, inertia: this._inertia };
      case 2 /* ACTIVE */:
        return { state, value: this._instance };
      case 6 /* UPDATING */:
        return { state, value: this._instance, inertia: this._inertia };
      case 3 /* FAILED */:
        return { state, error: this._failure.error };
      case 5 /* UNLOADING */:
        return { state, inertia: this._inertia };
      case 4 /* DISPOSED */:
        return { state };
    }
  }
  /**
   * Whether this fiber is in a running lifecycle state ({@link FiberState.LOADING},
   * {@link FiberState.ACTIVE} or {@link FiberState.UPDATING}) and has not been disposed.
   * @see https://cordis.dev/guide/cordis/advanced/fiber#running-states
   */
  get isRunning() {
    return this.uid !== null && (this._state === 1 /* LOADING */ || this._state === 2 /* ACTIVE */ || this._state === 6 /* UPDATING */);
  }
  /**
   * Abort signal for the current execution of this fiber, aborted as soon as the fiber stops running.
   * @experimental
   * @see https://cordis.dev/guide/cordis/advanced/fiber#abort-signal
   */
  get signal() {
    if (!this.isRunning) return AbortSignal.abort();
    const execution = this._execution ??= { tasks: /* @__PURE__ */ new Set() };
    return (execution.controller ??= new AbortController()).signal;
  }
  /**
   * Run `callback` as an active task on this fiber, delaying effect disposal during unloading until the task settles.
   * Throws a {@link FiberError} if the fiber is not running.
   * @experimental
   * @see https://cordis.dev/guide/cordis/advanced/fiber#tasks
   */
  task(callback) {
    this.assertRunning();
    const execution = this._execution ??= { tasks: /* @__PURE__ */ new Set() };
    const promise = Promise.resolve(callback()).finally(() => execution.tasks.delete(promise));
    execution.tasks.add(promise);
    return promise;
  }
  /**
   * Whether this fiber is in a lifecycle state that provides services ({@link FiberState.ACTIVE} or
   * {@link FiberState.UPDATING}).
   * @see https://cordis.dev/guide/cordis/advanced/fiber#ready-states
   */
  get isReady() {
    return this._state === 2 /* ACTIVE */ || this._state === 6 /* UPDATING */;
  }
  /**
   * Promise for the in-flight lifecycle phase ({@link FiberState.LOADING},
   * {@link FiberState.UPDATING} or {@link FiberState.UNLOADING}),
   * or `undefined` when settled.
   * @experimental
   * @see https://cordis.dev/guide/cordis/advanced/fiber#settled-and-inertial-states
   */
  get inertia() {
    return this._inertia;
  }
  /**
   * Detach an effect disposer created by {@link Fiber.effect} from this fiber so that
   * the caller becomes responsible for calling it.
   * @experimental
   */
  leak(dispose) {
    this._effects.get(dispose)?.remove();
  }
  /**
   * Display name inherited from the nearest named ancestor fiber, or `'root'`.
   * @experimental
   * @hidden
   */
  get name() {
    let fiber = this;
    do {
      if (fiber.runtime?.name) return fiber.runtime.name;
      fiber = fiber.parent.fiber;
    } while (fiber !== fiber.parent.fiber);
    return "root";
  }
  /**
   * Throw a {@link FiberError} if this fiber is not running.
   * @experimental
   */
  assertRunning() {
    if (this.isRunning) return;
    throw new FiberError("NOT_RUNNING");
  }
  _resolve(config) {
    const resolve = /* @__PURE__ */ __name((config2) => this.ctx[symbols.components]["_events"].cascade("config", this, () => config2), "resolve");
    return this.options.config ? this.options.config.call(this, config, resolve) : resolve(config);
  }
  /**
   * Resolve the pending updates from the latest one. The first update that
   * resolves is applied and supersedes the earlier ones; an update that fails
   * to resolve is rejected. The result is that of applying the pending updates
   * one by one in the order they were submitted.
   * @returns the resolved config of the applied update, if any
   */
  _resolveUpdate() {
    let update;
    while (update = this._pendingUpdates.pop()) {
      let config;
      try {
        config = this._resolve(update.config);
      } catch (error) {
        update.reject(error);
        continue;
      }
      this._applyUpdate(update);
      for (const earlier of this._pendingUpdates.splice(0)) {
        earlier.reject(new FiberError("SUPERSEDED"));
      }
      return { config };
    }
  }
  /**
   * Apply a resolved update: store its config, commit it and fulfill it. A
   * failed commit is only logged, since this runs inside a state transition.
   */
  _applyUpdate(update) {
    this.config = update.config;
    this._callback(this.options.commit, update.config);
    update.resolve();
  }
  _reportError(error) {
    this.ctx[symbols.components]["_reportError"](this, error);
  }
  /** Call a callback whose failure is only reported. */
  _callback(callback, ...args) {
    try {
      const result = callback?.apply(this, args);
      if (isObject(result)) Promise.resolve(result).catch((error) => this._reportError(error));
    } catch (error) {
      this._reportError(error);
    }
  }
  _execute(runner, collect) {
    const oldEpoch = runner.epoch;
    return composeError((info) => {
      const safeCollect = /* @__PURE__ */ __name((dispose) => {
        if (typeof dispose === "function") {
          collect(dispose);
        } else if (!isNullable3(dispose)) {
          throw new TypeError("Invalid effect");
        }
      }, "safeCollect");
      const effect = runner.execute.call(this);
      if (typeof effect === "function") {
        return collect(effect);
      } else if (isNullable3(effect)) {
      } else if (!isObject(effect)) {
        throw new TypeError("Invalid effect");
      } else if ("then" in effect) {
        return effect.then(safeCollect);
      } else if (Symbol.iterator in effect) {
        info.error = new Error();
        const iter = effect[Symbol.iterator]();
        while (true) {
          const result = iter.next();
          safeCollect(result.value);
          if (result.done) return;
        }
      } else if (Symbol.asyncIterator in effect) {
        const iter = effect[Symbol.asyncIterator]();
        return (async () => {
          await Promise.resolve();
          info.error = new Error();
          let done = false;
          try {
            while (runner.epoch === oldEpoch) {
              const result = await iter.next();
              done = !!result.done;
              safeCollect(result.value);
              if (done) return;
            }
          } finally {
            if (!done) await iter.return?.();
          }
        })();
      } else {
        throw new TypeError("Invalid effect");
      }
    }, runner.getStack);
  }
  _registerEffect(dispose, children, label) {
    const node = { label, children, remove: this._disposables.push(dispose) };
    this._effects.set(dispose, node);
    return node;
  }
  _collect(disposables, dispose) {
    const node = this._effects.get(dispose);
    if (node) {
      if (node.settled) return;
      node.remove();
      node.remove = disposables.push(dispose);
    } else {
      disposables.push(dispose);
    }
  }
  effect(setup, label) {
    this.assertRunning();
    const disposables = new DisposableList();
    const dispose = /* @__PURE__ */ __name(() => drain(disposables), "dispose");
    const runner = {
      execute: setup,
      epoch: true,
      getStack: buildStack()
    };
    let task;
    try {
      task = this._execute(runner, (dispose2) => this._collect(disposables, dispose2));
    } catch (reason) {
      if (disposables.length) {
        const rollback = Promise.withResolvers();
        const remove = this._disposables.push(() => rollback.promise);
        (async () => {
          try {
            const result = dispose();
            if (result) await result;
          } catch (error) {
            this._reportError(error);
          } finally {
            remove();
            rollback.resolve();
          }
        })();
      }
      throw reason;
    }
    let teardown;
    const finalize = /* @__PURE__ */ __name(() => {
      node.settled = true;
      node.remove();
    }, "finalize");
    const run = /* @__PURE__ */ __name(() => {
      try {
        const result = dispose();
        if (result) return Promise.resolve(result).finally(finalize);
        finalize();
      } catch (reason) {
        finalize();
        throw reason;
      }
    }, "run");
    const settle = /* @__PURE__ */ __name(() => {
      if (!runner.epoch) return teardown;
      runner.epoch = false;
      return teardown = task ? task.then(run, run) : run();
    }, "settle");
    task?.catch(() => {
      if (runner.epoch) return settle();
    }).catch((error) => this._reportError(error));
    const wrapper = /* @__PURE__ */ __name((() => settle()), "wrapper");
    wrapper.then = (onFulfilled, onRejected) => {
      return Promise.resolve(task).then(() => settle).then(onFulfilled, onRejected);
    };
    const node = this._registerEffect(wrapper, disposables, label);
    this._effects.set(settle, node);
    return wrapper;
  }
  /**
   * Return the diagnostic {@link EffectMetadata} trees of all effects currently registered on this fiber.
   * @experimental
   * @hidden
   */
  getEffects() {
    const collect = /* @__PURE__ */ __name((disposables) => {
      const result = [];
      for (const dispose of disposables) {
        const node = this._effects.get(dispose);
        if (!node) continue;
        result.push({
          label: node.label,
          children: collect(node.children)
        });
      }
      return result;
    }, "collect");
    return collect(this._disposables);
  }
  _getState() {
    if (this.uid === null) return 4 /* DISPOSED */;
    if (this._failure) return 3 /* FAILED */;
    if (this._runner.epoch !== INACTIVE) return 2 /* ACTIVE */;
    return 0 /* PENDING */;
  }
  _updateState(callback) {
    const oldState = this._state;
    const wasReady = this.isReady;
    this._state = callback() ?? this._getState();
    if (oldState === this._state) return;
    this._callback(() => this.ctx[symbols.components]["_events"].emit("status", this, oldState));
    if (wasReady === this.isReady) return;
    for (const impl of this.provisions) {
      if (this.ctx[symbols.services].store[impl.isolate] !== impl) continue;
      this.ctx.isolate(impl.name, impl.isolate)[symbols.services].notify([impl.name]);
    }
  }
  _checkImpl(name) {
    const impl = this.ctx[symbols.services]["_getImpl"](name, true);
    if (!impl) return delete this._store[name];
    try {
      if (impl.check && !impl.check.call(getTraceable(this.ctx, impl.value))) {
        return delete this._store[name];
      }
    } catch (error) {
      impl.ctx[symbols.components]["_reportError"](impl.ctx.fiber, error);
      return delete this._store[name];
    }
    this._store[name] = impl;
  }
  _replace(runtime, inject) {
    if (runtime !== this.runtime) {
      this._remove();
      this._remove = runtime.fibers.push(this);
      this.runtime = runtime;
    }
    this.inject = inject;
    this._store = /* @__PURE__ */ Object.create(null);
    for (const name of Object.keys(this.inject)) {
      this._checkImpl(name);
    }
    this._callback(() => this.ctx[symbols.components]["_events"].emit("replace", this));
    this._failure = void 0;
    this._revision++;
    this._refresh();
    if (!this._inertia) this._updateState(() => {
    });
  }
  _refresh() {
    if (this.uid === null) return;
    let epoch = `${this._revision}`;
    for (const name of Object.keys(this.inject)) {
      const impl = this._store[name];
      if (!impl) {
        epoch = INACTIVE;
        break;
      }
      epoch += ":" + impl.uid;
    }
    this._setEpoch(epoch);
  }
  _setEpoch(epoch) {
    const oldEpoch = this._runner.epoch;
    if (epoch === oldEpoch) return;
    if (this._failure) return;
    this._runner.epoch = epoch;
    if (this._inertia) return;
    this._updateState(() => {
      if (epoch !== INACTIVE && oldEpoch === INACTIVE) {
        this._inertia = this._reload();
        return 1 /* LOADING */;
      } else {
        this._inertia = this._unload();
        return 5 /* UNLOADING */;
      }
    });
  }
  async _reload() {
    this.committed = { ...this._store };
    for (const impl of Object.values(this.committed)) {
      if (impl.ctx.fiber === this) continue;
      impl.dependents.add(this);
    }
    const oldEpoch = this._runner.epoch;
    try {
      await Promise.resolve();
      if (this._runner.epoch === oldEpoch) {
        let node;
        await this._execute(this._runner, (dispose) => {
          if (!node) {
            const children = new DisposableList();
            node = this._registerEffect(() => drain(children), children, "apply");
          }
          this._collect(node.children, dispose);
        });
      }
    } catch (reason) {
      this._reportError(formatError(reason, this._runner.getStack));
      if (this._runner.epoch === oldEpoch) {
        this._failure = { error: reason };
        this._runner.epoch = INACTIVE;
      }
    }
    this._continue(oldEpoch);
  }
  /**
   * Called when a load or an update of the execution of `epoch` ends. The
   * execution is unloaded if it is no longer the target, and otherwise takes
   * the pending updates, if any.
   */
  _continue(epoch) {
    if (this._runner.epoch !== epoch) {
      this._updateState(() => {
        this._inertia = this._unload();
        return 5 /* UNLOADING */;
      });
      return;
    }
    if (this._pendingUpdates.length) {
      this._updateActive();
    } else {
      this._updateState(() => {
        this._inertia = void 0;
      });
    }
  }
  /**
   * Update the loaded execution with the pending updates. An update is
   * resolved before the fiber enters UPDATING; if none resolves, the state is
   * left as is.
   */
  _updateActive() {
    const epoch = this._runner.epoch;
    const phase = Promise.withResolvers();
    this._inertia = phase.promise;
    const resolved = this._resolveUpdate();
    if (!resolved) {
      this._continue(epoch);
      phase.resolve();
      return;
    }
    const { config } = resolved;
    this._updateState(() => 6 /* UPDATING */);
    let task;
    try {
      task = Promise.resolve(this._events.cascade(this, "update", config, () => this._bump()));
    } catch (error) {
      task = Promise.reject(error);
    }
    task.then(() => {
      this._continue(epoch);
    }, (reason) => {
      this._reportError(formatError(reason, this._runner.getStack));
      if (this._runner.epoch === epoch) {
        this._failure = { error: reason };
        this._runner.epoch = INACTIVE;
      }
      this._continue(epoch);
    }).catch((error) => {
      this._reportError(error);
    }).finally(phase.resolve);
  }
  async _unload() {
    this._instance = void 0;
    await Promise.resolve();
    const execution = this._execution;
    this._execution = void 0;
    execution?.controller?.abort();
    while ([...this.provisions].some((impl) => impl.dependents.size)) {
      await new Promise((resolve) => this._release = resolve);
    }
    this._release = void 0;
    if (execution) await Promise.allSettled(execution.tasks);
    await Promise.all(this._disposables.drain().reverse().map(async (dispose) => {
      try {
        await composeError(async (info) => {
          await Promise.resolve();
          info.error = new Error();
          await dispose();
        }, this._runner.getStack);
      } catch (reason) {
        this._reportError(formatError(reason, this._runner.getStack));
      }
    }));
    for (const impl of Object.values(this.committed ?? {})) {
      if (!impl.dependents.delete(this) || impl.dependents.size) continue;
      impl.release?.();
      impl.ctx.fiber._release?.();
    }
    this.committed = void 0;
    if (this._runner.epoch !== INACTIVE) {
      this._updateState(() => {
        this._inertia = this._reload();
        return 1 /* LOADING */;
      });
      return;
    }
    this._updateState(() => {
      this._inertia = void 0;
    });
    if (this._pendingUpdates.length) this._updateInactive();
  }
  async _settle() {
    while (this._inertia) {
      await this._inertia;
    }
    return this.snapshot;
  }
  /**
   * @deprecated Use `await fiber` or {@link Fiber.then} instead.
   * @hidden
   */
  async await() {
    const settled = await this._settle();
    if (settled.state === 3 /* FAILED */) throw settled.error;
    if (settled.state === 2 /* ACTIVE */) return settled.value;
  }
  /**
   * Wait until the fiber reaches a settled state ({@link FiberState.ACTIVE}, {@link FiberState.PENDING},
   * {@link FiberState.FAILED} or {@link FiberState.DISPOSED}), then call:
   * - `onRejected` with the failure, if {@link FiberState.FAILED};
   * - `onFulfilled` with the instance of the current execution, if {@link FiberState.ACTIVE} and its component is a class;
   * - `onFulfilled` with `undefined` otherwise.
   *
   * Unlike a `Promise`, `onFulfilled` receives a thenable instance as is without unwrapping it;
   * `await fiber` and {@link Fiber.then} without `onFulfilled` still unwrap it through `Promise` resolution.
   * @see https://cordis.dev/guide/cordis/advanced/fiber#settled-and-inertial-states
   */
  then(onFulfilled, onRejected) {
    return this._settle().then((settled) => {
      if (settled.state === 3 /* FAILED */) {
        if (!onRejected) throw settled.error;
        return onRejected(settled.error);
      }
      const value = settled.state === 2 /* ACTIVE */ ? settled.value : void 0;
      return onFulfilled ? onFulfilled(value) : value;
    });
  }
  _bump() {
    this._revision++;
    this._refresh();
  }
  /**
   * Schedule a reload of this fiber with its current configuration.
   * Throws a {@link FiberError} if disposed.
   * @experimental
   */
  restart() {
    const fiber = this.ctx.fiber;
    if (fiber.uid === null) {
      throw new FiberError("DISPOSED");
    }
    fiber._failure = void 0;
    fiber._bump();
    if (!fiber._inertia) fiber._updateState(() => {
    });
  }
  /**
   * Update an execution that is not loaded and has no work in flight with the
   * pending updates. A fiber that failed is loaded again once an update is
   * applied.
   */
  _updateInactive() {
    this._inertia = Promise.resolve();
    if (this._resolveUpdate() && this._failure) {
      this._failure = void 0;
      this._bump();
    }
    const target = this._runner.epoch !== INACTIVE;
    this._updateState(() => {
      this._inertia = target ? this._reload() : void 0;
      if (target) return 1 /* LOADING */;
    });
    if (target) return;
    if (this._pendingUpdates.length) this._updateInactive();
  }
  /**
   * Queue a configuration update for this fiber and return a promise that
   * settles when the update is applied or rejected.
   *
   * - Updates queued during an in-flight phase are resolved from latest to earliest when the phase ends; superseded updates reject with a {@link FiberError}.
   * - Rejects with a {@link FiberError} if the fiber is disposed, or with any configuration resolution error.
   * - Applying an update dispatches the `update` event on an active fiber or reloads a failed fiber.
   * @experimental
   * @see https://cordis.dev/guide/cordis/advanced/fiber#triggering-an-update
   */
  update(config) {
    const fiber = this.ctx.fiber;
    const update = createUpdate(config);
    if (fiber.uid === null) {
      update.reject(new FiberError("DISPOSED"));
      return update.promise;
    }
    fiber._pendingUpdates.push(update);
    if (fiber._inertia) return update.promise;
    if (fiber._state === 2 /* ACTIVE */) {
      fiber._updateActive();
    } else {
      fiber._updateInactive();
    }
    return update.promise;
  }
};

// src/component.ts
function isApplicable(object) {
  return object && typeof object === "object" && typeof object.apply === "function";
}
__name(isApplicable, "isApplicable");
function Inject(name, config) {
  return function(value, decorator) {
    if (decorator.kind === "class") {
      if (!Object.hasOwn(value, "inject")) {
        defineProperty4(value, "inject", Object.create(Object.getPrototypeOf(value).inject ?? null));
        defineProperty4(value.inject, symbols.checkProto, true);
      }
      value.inject[name] = config;
    } else if (decorator.kind === "method") {
      const inject = (value[symbols.decorator] ??= {}).inject ??= /* @__PURE__ */ Object.create(null);
      inject[name] = config;
      decorator.addInitializer(function() {
        const property = this[symbols.tracker]?.property;
        (this[symbols.initHooks] ??= []).push(() => {
          this.ctx.inject(inject, (ctx) => {
            return value.call(property ? withProps(this, { [property]: ctx }) : this);
          });
        });
      });
    } else {
      throw new Error("@Inject() can only be used on class or class methods");
    }
  };
}
__name(Inject, "Inject");
((Inject2) => {
  function resolve(inject, result = /* @__PURE__ */ Object.create(null)) {
    if (!inject) return result;
    if (Array.isArray(inject)) {
      for (const name of inject) {
        result[name] = null;
      }
    } else if (Reflect.has(inject, symbols.checkProto)) {
      Object.assign(result, resolve(Object.getPrototypeOf(inject)));
      for (const name of Object.keys(inject)) {
        result[name] = inject[name] ?? null;
      }
    } else {
      for (const name of Object.keys(inject)) {
        result[name] = inject[name] ?? null;
      }
    }
    return result;
  }
  Inject2.resolve = resolve;
  __name(resolve, "resolve");
})(Inject || (Inject = {}));
var Component;
((Component2) => {
  function define(component) {
    return component;
  }
  Component2.define = define;
  __name(define, "define");
})(Component || (Component = {}));
var ComponentRegistry = class {
  /** @hidden */
  constructor(ctx) {
    this.ctx = ctx;
    defineProperty4(this, symbols.tracker, {
      property: "ctx",
      noShadow: true
    });
    this._events = new EventEmitter(ctx, { label: "ctx[Context.components]" });
    this.on("config", (fiber, next) => {
      return resolveConfig(fiber.runtime, next());
    });
  }
  ctx;
  static {
    __name(this, "ComponentRegistry");
  }
  _counter = 0;
  _internal = /* @__PURE__ */ new Map();
  _aliases = /* @__PURE__ */ new WeakMap();
  _events;
  static {
    EventEmitter.mixin(this.prototype, "_events", ["on"]);
  }
  // Dispatch the `error` event without the error handling of `emit()`,
  // which would report a failure of a listener as another `error` event.
  _reportError(fiber, error) {
    const [, hooks] = this._events["_resolve"](["error"]);
    for (const hook of hooks) {
      if (hook.removed) continue;
      try {
        const result = hook.callback(fiber, error);
        if (isObject(result)) Promise.resolve(result).catch(() => {
        });
      } catch {
      }
    }
  }
  get counter() {
    return ++this._counter;
  }
  /**
   * Extract the identifying executable function from `component`.
   * @returns the executable function, or `undefined` if `component` is invalid.
   * @experimental
   * @hidden
   */
  resolve(component) {
    try {
      if (typeof component === "function") return component;
      if (isApplicable(component)) return component.apply;
    } catch {
    }
  }
  _forward(component) {
    let key = this.resolve(component);
    while (key) {
      const next = this._aliases.get(key);
      if (!next) return [key, component];
      component = next;
      key = this.resolve(next);
    }
  }
  _create(callback, component) {
    let name = component.name;
    if (name === "apply") name = void 0;
    const runtime = { name, callback, fibers: new DisposableList(), Config: component.Config };
    this._internal.set(callback, runtime);
    return runtime;
  }
  /**
   * Return the runtime record for `component` (following replacement aliases), or `undefined` if not registered.
   * @experimental
   * @hidden
   */
  get(component) {
    const key = this._forward(component)?.[0];
    return key && this._internal.get(key);
  }
  /**
   * Return whether `component` (or its replacement alias) has a registered runtime.
   * @experimental
   * @hidden
   */
  has(component) {
    const key = this._forward(component)?.[0];
    return !!key && this._internal.has(key);
  }
  _unregister(runtime) {
    this._internal.delete(runtime.callback);
  }
  /**
   * Replace `oldComponent` with `newComponent`.
   *
   * - Reassigns and restarts all live fibers of `oldComponent` under `newComponent`.
   * - Redirects subsequent calls using `oldComponent` (such as `ctx.use(oldComponent)`) to `newComponent`.
   * @returns the live fibers that were reassigned.
   * @experimental
   */
  replace(oldComponent, newComponent) {
    const source = this._forward(oldComponent);
    if (!source) throw new Error('invalid component, expect function or object with an "apply" method, received ' + typeof oldComponent);
    const key = this.resolve(newComponent);
    if (!key) throw new Error('invalid component, expect function or object with an "apply" method, received ' + typeof newComponent);
    this._aliases.delete(key);
    const [oldKey] = source;
    const runtime = this._internal.get(oldKey);
    let target = this._internal.get(key);
    if (oldKey !== key) {
      this._internal.delete(oldKey);
      this._aliases.set(oldKey, newComponent);
    }
    const fibers = runtime ? [...runtime.fibers] : [];
    if (!fibers.length) return fibers;
    target ??= this._create(key, newComponent);
    for (const fiber of fibers) {
      fiber["_replace"](target, Inject.resolve(newComponent.inject));
    }
    return fibers;
  }
  /**
   * Iterate the identifying callback functions of registered runtimes.
   * @experimental
   * @hidden
   */
  keys() {
    return this._internal.keys();
  }
  /**
   * Iterate the registered `Component.Runtime` records.
   * @experimental
   * @hidden
   */
  values() {
    return this._internal.values();
  }
  /**
   * Iterate `[callback, runtime]` pairs of registered runtimes.
   * @experimental
   * @hidden
   */
  entries() {
    return this._internal.entries();
  }
  /**
   * Invoke `callback` for each registered runtime and its identifying callback.
   * @experimental
   * @hidden
   */
  forEach(callback) {
    return this._internal.forEach(callback);
  }
  /**
   * Run `callback` as a child component whenever all services in `deps` are
   * available, unloading and re-running it when a dependency changes.
   * Shorthand for `ctx.use({ inject: deps, apply: callback })`.
   */
  inject(deps, callback) {
    return this.use({ inject: deps, apply: callback, name: callback.name });
  }
  plugin(component, config, options = {}) {
    const getStack = options.getStack ?? buildStack();
    return this.use(component, config, { ...options, getStack });
  }
  use(component, config, options = {}) {
    const getStack = options.getStack ?? buildStack();
    const forwarded2 = this._forward(component);
    if (!forwarded2) throw new Error('invalid component, expect function or object with an "apply" method, received ' + typeof component);
    this.ctx.fiber.assertRunning();
    const [callback, target] = forwarded2;
    const runtime = this._internal.get(callback) ?? this._create(callback, target);
    return new Fiber(this.ctx, config, Inject.resolve(target.inject), runtime, { ...options, getStack });
  }
};

// src/context.ts
var Context = class _Context {
  static {
    __name(this, "Context");
  }
  /** Symbol key for the root context ({@linkcode ctx[Context.root]}). */
  static root = symbols.root;
  /**
   * Symbol key for a context's listener filter predicate consulted during event dispatch.
   * @experimental
   * @hidden
   */
  static filter = symbols.filter;
  /** Symbol key for the service isolation map ({@linkcode ctx[Context.isolate]}). */
  static isolate = symbols.isolate;
  /** Symbol key for the service interception map ({@linkcode ctx[Context.intercept]}). */
  static intercept = symbols.intercept;
  /**
   * Symbol key for the event bus ({@linkcode ctx[Context.events]}).
   * @experimental
   * @hidden
   */
  static events = symbols.events;
  /**
   * Symbol key for the service registry ({@linkcode ctx[Context.services]}).
   * @experimental
   */
  static services = symbols.services;
  /**
   * Symbol key for the component registry ({@linkcode ctx[Context.components]}).
   * @experimental
   */
  static components = symbols.components;
  /** Test whether `value` is a Cordis context. */
  static is(value) {
    return !!value?.[_Context.is];
  }
  static {
    _Context.is[Symbol.toPrimitive] = () => /* @__PURE__ */ Symbol.for("cordis.is");
    _Context.prototype[_Context.is] = true;
  }
  /** Create a root context. */
  constructor() {
    this[symbols.isolate] = /* @__PURE__ */ Object.create(null);
    this[symbols.intercept] = /* @__PURE__ */ Object.create(null);
    const self = new Proxy(this, ServiceRegistry["handler"]);
    this[symbols.root] = self;
    this.fiber = new Fiber(self, {}, /* @__PURE__ */ Object.create(null), null);
    this[symbols.services] = new ServiceRegistry(self);
    this[symbols.components] = new ComponentRegistry(self);
    this[symbols.events] = new EventEmitter(self, { register: forwardInternal });
    this[symbols.services].namespace("std");
    this.fiber["_disposables"].drain();
    return self;
  }
  /** @hidden */
  [/* @__PURE__ */ Symbol.for("nodejs.util.inspect.custom")]() {
    return `Context <${this.fiber.name}>`;
  }
  /**
   * Create a child context inheriting from this context with own properties of
   * `meta` shadowing inherited ones, without mutating the parent.
   */
  extend(meta = {}) {
    const shadow = Reflect.getOwnPropertyDescriptor(this, symbols.shadow)?.value;
    const self = Object.create(getTraceable(this, this));
    for (const prop of Reflect.ownKeys(meta)) {
      Object.defineProperty(self, prop, Reflect.getOwnPropertyDescriptor(meta, prop));
    }
    if (!shadow) return self;
    return Object.assign(Object.create(self), { [symbols.shadow]: shadow });
  }
  /**
   * Create a child context with an isolated realm for service `name`.
   *
   * - Reads, writes and provisions of `name` beneath the returned context resolve against `label` (a fresh unique symbol when omitted).
   * - Passing the same `label` to separate `isolate()` calls joins their realms.
   */
  isolate(name, label) {
    const shadow = Object.create(this[symbols.isolate]);
    shadow[name] = label ?? Symbol(name);
    return this.extend({ [symbols.isolate]: shadow });
  }
  intercept(name, config) {
    const intercept = Object.create(this[symbols.intercept]);
    intercept[name] = config;
    return this.extend({ [symbols.intercept]: intercept });
  }
};

// src/service.ts
import { defineProperty as defineProperty5, isNullable as isNullable4 } from "cosmokit";
var Service = class _Service {
  /** Register this instance as service `name` on `ctx`. */
  constructor(ctx, name) {
    this.ctx = ctx;
    let self = this;
    const tracker = {
      associate: name,
      property: "ctx"
    };
    if (self[symbols.invoke]) {
      self = createCallable(name, joinPrototype(Object.getPrototypeOf(this), Function.prototype), tracker);
    }
    self.ctx = ctx;
    self.name = name;
    defineProperty5(self, symbols.tracker, tracker);
    self.ctx[symbols.services].provide(name, self, this[symbols.check]);
    return self;
  }
  ctx;
  static {
    __name(this, "Service");
  }
  /** Symbol key for an optional instance method run after class construction; its return value is collected as an effect. */
  static init = symbols.init;
  /**
   * Symbol key for an optional availability predicate evaluated in a dependent's context before admitting it.
   * @experimental
   */
  static check = symbols.check;
  /**
   * Symbol key for the call body of a callable service.
   * @experimental
   */
  static invoke = symbols.invoke;
  /**
   * Symbol key carrying the phantom intercept-metadata type parameter `T`.
   * @experimental
   */
  static metadata = symbols.metadata;
  /**
   * Symbol key for the protected helper that derives an extended service instance.
   * @experimental
   */
  static extend = symbols.extend;
  /**
   * Symbol key for context-tracing metadata attached to tracked objects.
   * @experimental
   * @hidden
   */
  static tracker = symbols.tracker;
  /**
   * Symbol key for the hook that merges intercept metadata values.
   * @experimental
   */
  static mergeIntercept = symbols.mergeIntercept;
  /**
   * Symbol key for the helper that resolves effective intercept metadata for the current caller.
   * @experimental
   */
  static resolveIntercept = symbols.resolveIntercept;
  /** The service name under which this instance is registered. */
  name;
  /**
   * Default event filter matching contexts in the same isolation realm for this service.
   * @experimental
   * @hidden
   */
  [symbols.filter](ctx) {
    return ctx[symbols.isolate][this.name] === this.ctx[symbols.isolate][this.name];
  }
  /**
   * Derive an instance inheriting from this service with `props` assigned, preserving callability when `[Service.invoke]` is defined.
   * @experimental
   */
  [symbols.extend](props) {
    let self;
    if (this[_Service.invoke]) {
      self = createCallable(this.name, this, this[symbols.tracker]);
    } else {
      self = Object.create(this);
    }
    return Object.assign(self, props);
  }
  /**
   * Merge intercept metadata values ordered from lowest to highest precedence.
   * Defaults to a shallow `Object.assign`.
   * @experimental
   */
  [symbols.mergeIntercept](...values) {
    return Object.assign({}, ...values);
  }
  /**
   * Resolve the effective intercept metadata for the current caller by combining
   * the admitting fiber's `inject` metadata and ancestor {@linkcode Context#intercept}
   * entries through {@linkcode Service.mergeIntercept | [Service.mergeIntercept]}.
   * @experimental
   */
  [symbols.resolveIntercept]() {
    const values = [];
    let intercept = this.ctx[Context.intercept];
    while (this.name in intercept) {
      if (Object.hasOwn(intercept, this.name)) {
        values.unshift(intercept[this.name]);
      }
      intercept = Object.getPrototypeOf(intercept);
    }
    const value = locate(this[symbols.caller] ?? this.ctx, this.name)?.fiber?.inject[this.name];
    if (!isNullable4(value)) values.unshift(value);
    const merge = this[symbols.mergeIntercept] ?? _Service.prototype[symbols.mergeIntercept];
    return merge.apply(this, values);
  }
  /** @hidden */
  static [Symbol.hasInstance](instance) {
    if (!instance) return false;
    let constructor = instance.constructor;
    while (constructor) {
      constructor = constructor.prototype?.constructor;
      if (constructor === this) return true;
      constructor &&= Object.getPrototypeOf(constructor);
    }
    return false;
  }
};
export {
  Component,
  ComponentRegistry,
  Context,
  DisposableList,
  EventEmitter,
  Fiber,
  FiberError,
  FiberState,
  Inject,
  Service,
  ServiceRegistry,
  SuppressedError2 as SuppressedError,
  ValidationError,
  buildStack,
  composeError,
  createCallable,
  formatError,
  forwardInternal,
  getPropertyDescriptor,
  getTraceable,
  getUseSite,
  isConstructor,
  isObject,
  joinPrototype,
  locate,
  resolveConfig,
  symbols,
  withProps
};
