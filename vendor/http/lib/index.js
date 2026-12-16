var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.ts
import { Service } from "cordis";
import { Binary, defineProperty, isNullable } from "cosmokit";
import { createRequire } from "node:module";
import fetchFile from "@cordisjs/fetch-file";
import z from "schemastery";

// src/event-stream.ts
function parseEventStream(body) {
  if (!body) return new ReadableStream({ start: /* @__PURE__ */ __name((controller) => controller.close(), "start") });
  let pending = [];
  let skipLF = false;
  let event = "";
  let data = "";
  let hasData = false;
  let id = "";
  let retry;
  function processLine(line, controller) {
    if (!line) {
      if (hasData) {
        controller.enqueue({ event: event || "message", data, id, ...retry === void 0 ? {} : { retry } });
      }
      event = "";
      data = "";
      hasData = false;
      return;
    }
    if (line.startsWith(":")) return;
    const index = line.indexOf(":");
    const field = index < 0 ? line : line.slice(0, index);
    let value = index < 0 ? "" : line.slice(index + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") {
      event = value;
    } else if (field === "data") {
      data = hasData ? data + "\n" + value : value;
      hasData = true;
    } else if (field === "id") {
      if (!value.includes("\0")) id = value;
    } else if (field === "retry") {
      if (/^\d+$/.test(value)) retry = Number(value);
    }
  }
  __name(processLine, "processLine");
  const decoder = new TextDecoder();
  return body.pipeThrough(new TransformStream({
    transform(bytes, controller) {
      let chunk = decoder.decode(bytes, { stream: true });
      if (!chunk) return;
      if (skipLF && chunk.startsWith("\n")) chunk = chunk.slice(1);
      skipLF = false;
      let start = 0;
      for (const match of chunk.matchAll(/\r\n|\r|\n/g)) {
        pending.push(chunk.slice(start, match.index));
        processLine(pending.join(""), controller);
        pending = [];
        start = match.index + match[0].length;
      }
      if (start < chunk.length) pending.push(chunk.slice(start));
      skipLF = chunk.endsWith("\r");
    }
  }));
}
__name(parseEventStream, "parseEventStream");

// src/index.ts
var kHttpError = /* @__PURE__ */ Symbol.for("cordis.http.error");
var kHttpConfig = /* @__PURE__ */ Symbol.for("cordis.http.config");
function findOwnValue(source, predicate) {
  for (const key of Reflect.ownKeys(source)) {
    const value = source[key];
    if (predicate(value, key)) return value;
  }
}
__name(findOwnValue, "findOwnValue");
var defaultPorts = { "http:": "80", "https:": "443", "ws:": "80", "wss:": "443" };
function bypassProxy(url, noProxy = []) {
  const hostname = url.hostname.replace(/\.$/, "");
  const port = +(url.port || defaultPorts[url.protocol]);
  return noProxy.some((entry) => {
    if (entry === "*") return true;
    if (entry.indexOf(":") !== entry.lastIndexOf(":") && !entry.startsWith("[")) entry = `[${entry}]`;
    const capture = /^(\[[\da-f:.]+\]|[\w.*\-\u0080-\uffff]+)(?::(\d+))?$/i.exec(entry);
    if (!capture || capture[2] && +capture[2] !== port) return false;
    let domain;
    try {
      domain = new URL(`http://${capture[1]}`).hostname.replace(/^\*?\./, "").replace(/\.$/, "");
    } catch {
      return false;
    }
    return hostname === domain || hostname.endsWith(`.${domain}`);
  });
}
__name(bypassProxy, "bypassProxy");
function setupInternalUndici(undici) {
  const runtime = undici;
  if (!runtime.getGlobalDispatcher) return;
  runtime.Agent ??= runtime.getGlobalDispatcher().constructor;
  if (runtime.ProxyAgent && runtime.buildConnector) return;
  if (!runtime.EnvHttpProxyAgent) return;
  const envAgent = new runtime.EnvHttpProxyAgent({
    httpProxy: "http://localhost",
    noProxy: ""
  });
  const proxyAgent = findOwnValue(envAgent, (value) => {
    return value?.constructor?.name === "ProxyAgent";
  });
  envAgent.close().catch(() => {
  });
  if (!proxyAgent) return;
  const ProxyAgent = runtime.ProxyAgent ??= proxyAgent.constructor;
  runtime.buildConnector ??= (options = {}) => {
    const agent = new ProxyAgent({
      uri: "http://localhost",
      requestTls: options
    });
    const connector = findOwnValue(agent, (value, key) => {
      if (typeof value !== "function") return false;
      if (typeof key === "symbol" && key.description === "connect endpoint function") return true;
      return value.name === "connect" && value.length === 2;
    });
    agent.close().catch(() => {
    });
    if (!connector) throw new Error("cannot access the internal undici connector");
    return connector;
  };
}
__name(setupInternalUndici, "setupInternalUndici");
var HttpError = class extends Error {
  constructor(message, code, response) {
    super(message);
    this.code = code;
    this.response = response;
  }
  code;
  response;
  static {
    __name(this, "HttpError");
  }
  /** Test whether `error` is an `HttpError`, including across separate copies of `@cordisjs/http`. */
  static is(error) {
    return !!error?.[kHttpError];
  }
};
Object.defineProperties(HttpError.prototype, {
  name: { value: "HttpError", writable: true, configurable: true },
  [kHttpError]: { value: true }
});
function encodeRequest(data) {
  if (data instanceof URLSearchParams) return [null, data];
  if (data instanceof ArrayBuffer) return [null, data];
  if (ArrayBuffer.isView(data)) return [null, data];
  if (data instanceof Blob) return [null, data];
  if (data instanceof FormData) return [null, data];
  if (data instanceof ReadableStream) return [null, data];
  return ["application/json", JSON.stringify(data)];
}
__name(encodeRequest, "encodeRequest");
var normalizedMethods = /* @__PURE__ */ new Set(["DELETE", "GET", "HEAD", "OPTIONS", "POST", "PUT"]);
function normalizeMethod(method) {
  const upper = method.toUpperCase();
  return normalizedMethods.has(upper) ? upper : method;
}
__name(normalizeMethod, "normalizeMethod");
var validateStatus = /* @__PURE__ */ __name((status) => status < 400, "validateStatus");
function mergeConfig(target, source) {
  return {
    ...target,
    ...source,
    headers: {
      ...target?.headers,
      ...source?.headers
    }
  };
}
__name(mergeConfig, "mergeConfig");
var Http = class _Http extends Service {
  constructor(ctx, config = {}) {
    super(ctx, "std:http");
    this.config = config;
    this.decoder("json", (raw) => raw.json());
    this.decoder("text", (raw) => raw.text());
    this.decoder("blob", (raw) => raw.blob());
    this.decoder("arraybuffer", (raw) => raw.arrayBuffer());
    this.decoder("formdata", (raw) => raw.formData());
    this.decoder("stream", (raw) => raw.body);
    this.decoder("event-stream", (raw) => parseEventStream(raw.body));
    this.decoder("headers", (raw) => raw.headers);
    this.proxy(["http", "https"], (url) => {
      return new this.undici.ProxyAgent(url.href);
    });
    this.ctx.on("http/fetch", async (url, init, config2, next) => {
      if (url.protocol !== "file:") return next();
      if (init.method !== "GET") {
        return new Response(null, { status: 405, statusText: "Method Not Allowed" });
      }
      return fetchFile(url, init, {
        download: true,
        onError: /* @__PURE__ */ __name((error) => ctx.get("std:logger")?.error(error), "onError")
      });
    }, { prepend: true });
    this.ctx.on("http/fetch", async (url, init, config2, next) => {
      const capture = /^data:([^,]*),(.*)$/.exec(url.href);
      if (!capture) return next();
      if (init.method !== "GET") {
        return new Response(null, { status: 405, statusText: "Method Not Allowed" });
      }
      let [, type, data] = capture;
      let bodyInit = data;
      if (type.endsWith(";base64")) {
        type = type.slice(0, -7);
        bodyInit = Binary.fromBase64(data);
      } else {
        bodyInit = decodeURIComponent(data);
      }
      return new Response(bodyInit, {
        status: 200,
        statusText: "OK",
        headers: { "content-type": type }
      });
    }, { prepend: true });
  }
  config;
  static {
    __name(this, "Http");
  }
  static _undici;
  static {
    const require2 = createRequire(import.meta.url);
    try {
      if (process.execArgv.includes("--expose-internals")) {
        this._undici = require2("internal/deps/undici/undici");
        setupInternalUndici(this._undici);
      } else {
        this._undici = require2("undici");
      }
    } catch {
    }
    for (const method of ["get", "delete"]) {
      defineProperty(_Http.prototype, method, async function(url, config) {
        const response = await this(url, { method: method.toUpperCase(), validateStatus, ...config });
        return this._decode(response);
      });
    }
    for (const method of ["patch", "post", "put"]) {
      defineProperty(_Http.prototype, method, async function(url, data, config) {
        const response = await this(url, { method: method.toUpperCase(), data, validateStatus, ...config });
        return this._decode(response);
      });
    }
  }
  /** Configuration schema for the `Http` service. */
  static Config = z.object({
    timeout: z.natural().role("ms").description("The time to wait for a response before the request is aborted, in milliseconds."),
    keepAlive: z.boolean().description("Set the `keepalive` option of `fetch()`, which allows the request to outlive the context that sends it."),
    proxyAgent: z.string().description("The URL of the proxy server, such as `http://127.0.0.1:7890`. Its protocol requires a proxy agent registered through `ctx.std.http.proxy()`."),
    noProxy: z.array(z.string().required()).description("The hosts that bypass the proxy, such as `localhost`, `.example.com` or `127.0.0.1:8080`. A host matches its subdomains, and `*` matches every host.")
  });
  /** Schema for `std:http` intercept configuration. */
  Config = z.object({
    baseUrl: z.string().description("The base URL against which relative request URLs are resolved."),
    timeout: z.natural().role("ms").description("The time to wait for a response before the request is aborted, in milliseconds."),
    keepAlive: z.boolean().description("Set the `keepalive` option of `fetch()`, which allows the request to outlive the context that sends it."),
    proxyAgent: z.string().description("The URL of the proxy server, such as `http://127.0.0.1:7890`. Its protocol requires a proxy agent registered through `ctx.std.http.proxy()`."),
    noProxy: z.array(z.string().required()).description("The hosts that bypass the proxy, such as `localhost`, `.example.com` or `127.0.0.1:8080`. A host matches its subdomains, and `*` matches every host.")
  });
  _decoders = /* @__PURE__ */ Object.create(null);
  _proxies = /* @__PURE__ */ Object.create(null);
  /**
   * Return the loaded `undici` module, throwing if `undici` is unavailable.
   * @experimental
   */
  get undici() {
    if (_Http._undici) return _Http._undici;
    throw new Error("please install `undici`");
  }
  /**
   * Register a response decoder for `responseType`, returning a disposer.
   * @experimental
   */
  decoder(type, decoder) {
    return this.ctx.effect(() => {
      this._decoders[type] = decoder;
      return () => delete this._decoders[type];
    }, "ctx.std.http.decoder()");
  }
  /**
   * Register a proxy dispatcher factory for one or more URL schemes (without trailing `:`), returning a disposer.
   * @experimental
   */
  proxy(name, factory) {
    return this.ctx.effect(() => {
      for (const key of name) {
        this._proxies[key] = factory;
      }
      return () => {
        for (const key of name) {
          delete this._proxies[key];
        }
      };
    }, "ctx.std.http.proxy()");
  }
  /**
   * Derive a child `Http` client with `config` merged over this instance's defaults.
   * @experimental
   */
  extend(config = {}) {
    return this[Service.extend]({
      config: mergeConfig(this.config, config)
    });
  }
  resolveConfig(init) {
    return { ...this.config, ...this[Service.resolveIntercept](), ...init };
  }
  resolveURL(url, config, isWebSocket = false) {
    try {
      url = new URL(url, config.baseUrl);
    } catch (error) {
      throw new TypeError(`Invalid URL: ${url}`);
    }
    if (isWebSocket) url.protocol = url.protocol.replace(/^http/, "ws");
    for (const [key, value] of Object.entries(config.params ?? {})) {
      if (isNullable(value)) continue;
      url.searchParams.append(key, value);
    }
    return url;
  }
  defaultDecoder(response) {
    const type = response.headers.get("content-type");
    if (type?.startsWith("application/json")) {
      return response.json();
    } else if (type?.startsWith("text/")) {
      return response.text();
    } else {
      return response.arrayBuffer();
    }
  }
  async [Service.invoke](...args) {
    let method;
    if (typeof args[1] === "string" || args[1] instanceof URL) {
      method = args.shift();
    }
    const config = this.resolveConfig(args[1]);
    const url = this.resolveURL(args[0], config);
    method = normalizeMethod(method ?? config.method ?? "GET");
    if (config.signal?.aborted) {
      throw config.signal.reason;
    }
    let timer;
    let signal = config.signal;
    if (config.timeout) {
      const controller = new AbortController();
      timer = setTimeout(() => {
        controller.abort(new HttpError("request timeout", "TIMEOUT"));
      }, config.timeout);
      signal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
    }
    try {
      const headers = new Headers(config.headers);
      const init = {
        method,
        headers,
        body: config.data,
        keepalive: config.keepAlive,
        redirect: config.redirect,
        signal
      };
      if (config.data && typeof config.data === "object") {
        const [type, body] = encodeRequest(config.data);
        init.body = body;
        if (type && !headers.has("content-type")) {
          headers.append("content-type", type);
        }
      }
      if (init.body) {
        init.duplex = "half";
      }
      init.dispatcher = this._resolveDispatcher(url, config);
      const response = await this.ctx.cascade(this, "http/fetch", url, init, config, () => {
        this.ctx.get("std:logger")?.("http:request").debug("%C %s", method, url.href);
        return this.undici.fetch(url, init);
      }).catch((cause) => {
        this.ctx.get("std:logger")?.("http:request").debug("%C %s failed: %o", method, url.href, cause);
        if (HttpError.is(cause)) throw cause;
        const error = new HttpError(`fetch ${url} failed`);
        error.cause = cause;
        throw error;
      });
      this.ctx.get("std:logger")?.("http:response").debug("%C %s %s %s", method, url.href, response.status, response.statusText);
      response[kHttpConfig] = config;
      return response;
    } finally {
      clearTimeout(timer);
    }
  }
  _resolveDispatcher(url, config) {
    if (!config.proxyAgent || bypassProxy(url, config.noProxy)) return;
    const proxyURL = new URL(config.proxyAgent);
    const factory = this._proxies[proxyURL.protocol.slice(0, -1)];
    if (!factory) throw new Error(`Cannot resolve proxy agent ${proxyURL}`);
    return factory(proxyURL);
  }
  async _decode(response) {
    const config = response[kHttpConfig];
    const validateStatus2 = config.validateStatus ?? (() => true);
    if (!validateStatus2(response.status)) {
      throw new HttpError(response.statusText, "STATUS_ERROR", response);
    }
    if (!config.responseType) {
      return this.defaultDecoder(response);
    }
    let decoder;
    if (typeof config.responseType === "function") {
      decoder = config.responseType;
    } else {
      decoder = this._decoders[config.responseType];
      if (!decoder) {
        throw new TypeError(`Unknown responseType: ${config.responseType}`);
      }
    }
    return decoder(response);
  }
  /** Send an HTTP HEAD request and return the response `Headers`. */
  async head(url, config) {
    const response = await this(url, { method: "HEAD", responseType: "headers", ...config });
    return this._decode(response);
  }
  /** Open a context-scoped WebSocket connection that closes automatically when the calling fiber is disposed. */
  ws(url, _config) {
    const config = this.resolveConfig(_config);
    url = this.resolveURL(url, config, true);
    const headers = new Headers(config.headers);
    const init = {
      headers
    };
    init.dispatcher = this._resolveDispatcher(url, config);
    let socket;
    const dispose = this.ctx.effect(() => {
      socket = this.ctx.cascade(this, "http/websocket", url, init, config, () => {
        this.ctx.get("std:logger")?.("http:ws").debug("connect %s", url.href);
        return new this.undici.WebSocket(url, init);
      });
      return () => socket.close(1e3, "context disposed");
    }, "new WebSocket()");
    socket.addEventListener("close", () => {
      dispose();
    });
    return socket;
  }
};
var index_default = Http;
export {
  Http,
  HttpError,
  index_default as default,
  parseEventStream
};
