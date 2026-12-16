var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.ts
import { DisposableList, Service as Service2, ValidationError as ValidationError2 } from "cordis";
import { defineProperty as defineProperty2, trimSlash } from "cosmokit";
import * as http from "node:http";
import { pathToRegexp } from "path-to-regexp-typed";
import { WebSocketServer } from "ws";

// src/listen.ts
function listen(server, { host, port, maxPort = port }) {
  return new Promise((resolve, reject) => {
    function onListen() {
      server.off("error", onError);
      const addr = server.address();
      resolve(typeof addr === "object" && addr ? addr.port : port);
    }
    __name(onListen, "onListen");
    function onError(err) {
      server.off("listening", onListen);
      if (!(err.code === "EADDRINUSE" || err.code === "EACCES")) {
        return reject(err);
      }
      port++;
      if (port > maxPort) {
        return reject(new Error("No open ports available"));
      }
      tryListen();
    }
    __name(onError, "onError");
    function tryListen() {
      server.once("error", onError);
      server.once("listening", onListen);
      server.listen(port, host);
    }
    __name(tryListen, "tryListen");
    tryListen();
  });
}
__name(listen, "listen");

// src/body.ts
import { Service, ValidationError } from "cordis";
import { defineProperty, isNullable } from "cosmokit";
import { Readable } from "node:stream";
import accepts from "accepts";
var escapeFormData = /* @__PURE__ */ __name((value) => value.replace(/\n/g, "%0A").replace(/\r/g, "%0D").replace(/"/g, "%22"), "escapeFormData");
var normalizeLinefeeds = /* @__PURE__ */ __name((value) => value.replace(/\r?\n|\r/g, "\r\n"), "normalizeLinefeeds");
function encodeFormData(data) {
  const boundary = `----formdata-cordis-${crypto.randomUUID()}`;
  const parts = [];
  for (const [name, value] of data) {
    const prefix = `--${boundary}\r
Content-Disposition: form-data; name="${escapeFormData(normalizeLinefeeds(name))}"`;
    if (typeof value === "string") {
      parts.push(`${prefix}\r
\r
${normalizeLinefeeds(value)}\r
`);
    } else {
      parts.push(`${prefix}; filename="${escapeFormData(value.name)}"\r
Content-Type: ${value.type || "application/octet-stream"}\r
\r
`, value, "\r\n");
    }
  }
  parts.push(`--${boundary}--\r
`);
  return new Blob(parts, { type: `multipart/form-data; boundary=${boundary}` });
}
__name(encodeFormData, "encodeFormData");
var Request = class {
  constructor(_req) {
    this._req = _req;
    defineProperty(this, Service.tracker, { associate: "std:server:request" });
    this.url = _req.url;
    this.method = _req.method;
    this.path = this.url.split("?")[0];
    this.query = new URLSearchParams(this.url.slice(this.path.length));
    this.headers = new Headers();
    for (const [key, value] of Object.entries(_req.headers)) {
      if (Array.isArray(value)) {
        for (const v of value) {
          this.headers.append(key, v);
        }
      } else if (typeof value === "string") {
        this.headers.set(key, value);
      }
    }
    this._bodyImpl = new globalThis.Response(Readable.toWeb(this._req), {
      headers: this.headers
    });
  }
  _req;
  static {
    __name(this, "Request");
  }
  /** Raw request target URL as received from the HTTP server (path and query string). */
  url;
  /** Uppercase HTTP request method (for example, `GET` or `POST`). */
  method;
  /** Request pathname without the query string. */
  path;
  /** Parsed query parameters from the request URL. */
  query;
  /** Request headers normalized into a Fetch `Headers` instance. */
  headers;
  _accepts;
  _bodyImpl;
  accepts(...args) {
    this._accepts ??= accepts(this._req);
    return this._accepts.types(...args);
  }
  /** Readable byte stream of the request body. */
  get body() {
    return this._bodyImpl.body;
  }
  /** Whether the request body stream has already been consumed. */
  get bodyUsed() {
    return this._bodyImpl.bodyUsed;
  }
  static {
    for (const method of ["arrayBuffer", "blob", "bytes", "formData", "text"]) {
      this.prototype[method] = function() {
        return this._bodyImpl[method]();
      };
    }
  }
  async json(schema) {
    const data = await this._bodyImpl.json();
    if (!schema) return data;
    const result = await schema["~standard"].validate(data);
    if (result.issues) throw new ValidationError(result.issues, "invalid request body");
    return result.value;
  }
};
var Response = class {
  constructor(_res) {
    this._res = _res;
    defineProperty(this, Service.tracker, { associate: "std:server:response" });
  }
  _res;
  static {
    __name(this, "Response");
  }
  /** Response headers sent when the response is finalized. */
  headers = new Headers();
  _bodyInit;
  _claimed = false;
  /** The content type generated for the last form data body. */
  _formType;
  /** HTTP status code of the response. Assigning a status marks the response as claimed. */
  get status() {
    return this._res.statusCode;
  }
  set status(value) {
    this._res.statusCode = value;
    this._claimed = true;
  }
  /** HTTP reason phrase for the response status line. */
  get statusText() {
    return this._res.statusMessage;
  }
  set statusText(value) {
    this._res.statusMessage = value;
  }
  /** Whether `status` is in the 2xx range (200–299). */
  get ok() {
    return this._res.statusCode >= 200 && this._res.statusCode < 300;
  }
  /** Whether `status` is in the 3xx range (300–399). */
  get redirected() {
    return this._res.statusCode >= 300 && this._res.statusCode < 400;
  }
  /** Response body stream. Reading tees an active `ReadableStream`; assigning marks the response as claimed. */
  get body() {
    if (this._bodyInit instanceof ReadableStream) {
      const [a, b] = this._bodyInit.tee();
      this._bodyInit = a;
      return b;
    }
    return new globalThis.Response(this._bodyInit).body;
  }
  set body(value) {
    this._bodyInit = value;
    this._claimed = true;
  }
  /** Whether a handler has set `status`, `body` or written a body through a helper method. */
  get claimed() {
    return this._claimed;
  }
  _write(input) {
    const tmp = new globalThis.Response(input);
    for (const [k, v] of tmp.headers) {
      if (!this.headers.has(k)) this.headers.set(k, v);
    }
    this._bodyInit = input;
    this._claimed = true;
    return this;
  }
  static {
    for (const method of ["arrayBuffer", "blob", "bytes", "formData", "json", "text"]) {
      this.prototype[method] = function(...args) {
        if (args.length === 0) {
          let source = this._bodyInit;
          if (source instanceof ReadableStream) {
            const [a, b] = source.tee();
            this._bodyInit = a;
            source = b;
          }
          return new globalThis.Response(source)[method]();
        }
        let data = args[0];
        if (method === "json") {
          data = JSON.stringify(data);
          if (!this.headers.has("content-type")) {
            this.headers.set("content-type", "application/json");
          }
        } else if (method === "formData") {
          data = encodeFormData(data);
          if (this.headers.get("content-type") === this._formType) {
            this.headers.delete("content-type");
          }
          this._formType = data.type;
        }
        return this._write(data);
      };
    }
  }
  _end() {
    if (this._res.headersSent) return;
    this._res.writeHead(this._res.statusCode, this._res.statusMessage, Object.fromEntries(this.headers));
    if (isNullable(this._bodyInit)) {
      return this._res.end();
    }
    const body = new globalThis.Response(this._bodyInit).body;
    Readable.fromWeb(body).pipe(this._res, { end: true });
  }
};

// src/index.ts
import z from "schemastery";
function isEncoded(path) {
  try {
    decodeURI(path);
    return true;
  } catch {
    return false;
  }
}
__name(isEncoded, "isEncoded");
var Route = class {
  constructor(server, label, path, options) {
    this.server = server;
    this.path = path;
    this.options = options;
    this.config = server[Server.resolveIntercept]();
    this.fiber = server["ctx"].fiber;
    const paths = [path];
    if (this.config.path) paths.unshift(this.config.path);
    server["ctx"].get("std:logger")?.("server:route").debug("register", label, ...paths);
    if (typeof path === "string") {
      const { regexp, keys } = pathToRegexp(path);
      this.regexp = regexp;
      this.keys = keys;
    } else {
      this.regexp = path;
    }
  }
  server;
  path;
  options;
  static {
    __name(this, "Route");
  }
  regexp;
  keys;
  /** Resolved `std:server` intercept options active when the route was registered. */
  config;
  /** Fiber that registered this route, if any. */
  fiber;
  /**
   * Match `req` against this route's prefix, pattern and `server/route-check` hooks, returning extracted parameters or `undefined`.
   * @experimental
   */
  check(req) {
    let pathname = req.path;
    if (this.config.path) {
      if (!pathname.startsWith(this.config.path)) return;
      pathname = pathname.slice(this.config.path.length);
    }
    const capture = this.regexp.exec(pathname);
    if (!capture) return;
    let params;
    if (this.keys) {
      params = {};
      for (const [index, { name }] of this.keys.entries()) {
        const value = capture[index + 1];
        if (value === void 0) continue;
        try {
          params[name] = decodeURIComponent(value);
        } catch {
          return;
        }
      }
    } else {
      params = capture;
    }
    this.server["ctx"].get("std:logger")?.("server:route").debug("match %s with params", this.path, params);
    const matched = Object.assign(Object.create(req), { params });
    if (this.server["ctx"].bail(this.server, "server/route-check", matched, this)) return;
    return params;
  }
};
var WsRoute = class extends Route {
  constructor(server, path, handle, options = {}) {
    super(server, "WS", path, options);
    this.handle = handle;
    const self = this;
    this.dispose = server["ctx"].effect(function* () {
      yield server.wsRoutes.push(self);
      yield () => {
        for (const socket of self.clients) {
          socket.close();
        }
      };
    }, `ctx.std.server.ws(${typeof path === "string" ? JSON.stringify(path) : path})`);
  }
  handle;
  static {
    __name(this, "WsRoute");
  }
  /** Currently connected WebSocket clients accepted by this route. */
  clients = /* @__PURE__ */ new Set();
  dispose;
};
var HttpRoute = class extends Route {
  constructor(server, method, path, callback, options = {}) {
    super(server, method, path, options);
    this.method = method;
    this.callback = callback;
    const key = typeof path === "string" ? `${method.toUpperCase()} ${path}` : void 0;
    if (key) {
      Object.assign(this.options, this.config.routes?.[key]);
    }
    const self = this;
    this.dispose = server["ctx"].effect(function* () {
      yield server.httpRoutes.push(self);
    }, `ctx.std.server.${method}(${typeof path === "string" ? JSON.stringify(path) : path})`);
  }
  method;
  callback;
  static {
    __name(this, "HttpRoute");
  }
  dispose;
};
function formatHost(host) {
  return host.includes(":") ? `[${host}]` : host;
}
__name(formatHost, "formatHost");
var Server = class _Server extends Service2 {
  constructor(ctx, config) {
    super(ctx, "std:server");
    this.config = config;
    this._http = http.createServer();
    this._http.on("request", async (_req, _res) => {
      const req = new Request(_req);
      const res = new Response(_res);
      this.ctx.get("std:logger")?.("server:request").debug("%C %s", req.method, req.url);
      _res.on("finish", () => {
        this.ctx.get("std:logger")?.("server:response").debug("%C %s %s %s", req.method, req.url, res.status, res.statusText);
      });
      try {
        if (isEncoded(req.path)) {
          await this.ctx.cascade(this, "server/request", req, res, async () => {
          });
        } else {
          res.status = 400;
        }
      } catch (error) {
        if (ValidationError2.is(error)) {
          if (!res.claimed) {
            res.status = 422;
            res.json({ issues: error.issues });
          }
        } else {
          this.ctx.get("std:logger")?.error(error);
          if (!res.claimed) {
            res.status = 500;
          }
        }
      }
      res["_end"]();
    });
    this.ctx.on("server/request", async (req, res, next) => {
      const routes = [...this.httpRoutes];
      const runRoute = /* @__PURE__ */ __name(async (index) => {
        for (let i = index; i < routes.length; i++) {
          const route = routes[i];
          if (route.method !== "all" && req.method.toLowerCase() !== route.method) continue;
          const params = route.check(req);
          if (!params) continue;
          const matched = Object.assign(Object.create(req), { params });
          return this.ctx.cascade(this, "server/route-request", matched, res, route, () => {
            return route["callback"](matched, res, () => runRoute(i + 1));
          });
        }
        await next();
      }, "runRoute");
      const response = await runRoute(0);
      if (response) {
        res.body = response.body;
        res.status = response.status;
        for (const [key, value] of response.headers) {
          res.headers.set(key, value);
        }
      }
      if (res.claimed) return;
      const methods = /* @__PURE__ */ new Set();
      let asterisk = false;
      for (const route of this.httpRoutes) {
        if (!route.check(req)) continue;
        if (route.method === "all") {
          asterisk = true;
          break;
        }
        methods.add(route.method);
      }
      if (!methods.size && !asterisk) {
        res.status = 404;
      } else {
        const allow = asterisk ? "*" : [...methods].join(", ");
        if (req.method === "OPTIONS") {
          res.status = 204;
        } else {
          res.status = 405;
        }
        res.headers.set("allow", allow);
      }
    });
    this._ws = new WebSocketServer({ noServer: true });
    this._http.on("upgrade", async (_req, socket, head) => {
      const req = new Request(_req);
      if (!isEncoded(req.path)) {
        socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
        socket.destroy();
        return;
      }
      this.ctx.get("std:logger")?.("server:ws").debug("upgrade %s", req.path);
      await this.ctx.cascade(this, "server/upgrade", req, async () => {
        for (const route of this.wsRoutes) {
          const params = route.check(req);
          if (!params) continue;
          const matched = Object.assign(Object.create(req), { params });
          let connection;
          const accept = /* @__PURE__ */ __name(() => new Promise((resolve) => {
            this._ws.handleUpgrade(_req, socket, head, (ws) => {
              connection = ws;
              this._ws.emit("connection", ws, _req);
              route.clients.add(ws);
              ws.on("close", () => {
                route.clients.delete(ws);
                this.ctx.get("std:logger")?.("server:ws").debug("close %s", req.path);
              });
              this.ctx.get("std:logger")?.("server:ws").debug("accept %s", req.path);
              resolve(ws);
            });
          }), "accept");
          if (!route["handle"]) {
            await accept();
            return;
          }
          try {
            await route["handle"](matched, accept);
          } catch (error) {
            this.ctx.get("std:logger")?.error(error);
            if (connection) {
              connection.close();
            } else if (!socket.destroyed) {
              socket.write("HTTP/1.1 500 Internal Server Error\r\n\r\n");
              socket.destroy();
            }
          }
          if (!connection && !socket.destroyed) {
            this.ctx.get("std:logger")?.("server:ws").warn("ws handler for %s did not call accept()", req.path);
            socket.destroy();
          }
          return;
        }
        this.ctx.get("std:logger")?.("server:ws").debug("refuse %s", req.path);
        socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
        socket.destroy();
      });
    });
    if (config.publicUrl) {
      config.publicUrl = trimSlash(config.publicUrl);
    }
  }
  config;
  static {
    __name(this, "Server");
  }
  /** HTTP route registration method names defined on `Server` instances. */
  static methods = ["all", "get", "delete", "head", "post", "put", "patch"];
  static {
    for (const method of _Server.methods) {
      defineProperty2(_Server.prototype, method, function(path, middleware, options) {
        return new HttpRoute(this, method, path, middleware, options);
      });
    }
  }
  /** Schema for `std:server` intercept configuration. */
  Config = z.object({
    path: z.string().description("The path prefix of the routes registered in this context, which is also appended to `publicUrl`."),
    routes: z.dict(z.any()).hidden()
  });
  _http;
  _ws;
  /**
   * Registered HTTP routes evaluated in registration order.
   * @experimental
   */
  httpRoutes = new DisposableList();
  /**
   * Registered WebSocket routes evaluated in registration order during upgrade.
   * @experimental
   */
  wsRoutes = new DisposableList();
  /** Bind host address once the server has started listening. */
  host;
  /** Bound TCP port once the server has started listening. */
  port;
  async *[Service2.init]() {
    this.host = this.config.host;
    this.port = await listen(this._http, this.config);
    yield () => new Promise((resolve, reject) => {
      this._http.close((err) => err ? reject(err) : resolve());
    });
    const address = `http://${formatHost(this.host)}:${this.port}`;
    this.ctx.get("std:logger")?.info("server listening at %C", address);
    yield () => this.ctx.get("std:logger")?.info(`server closing at %C`, address);
  }
  /** The public URL of the routes in this context, with the path prefix of its intercepts. */
  get publicUrl() {
    const intercept = this[Service2.resolveIntercept]();
    const pathPrefix = intercept.path ?? "";
    if (this.config.publicUrl) return this.config.publicUrl + pathPrefix;
    const wildcard = ["0.0.0.0", "::"];
    const host = wildcard.includes(this.host) ? "127.0.0.1" : this.host;
    const authority = formatHost(host);
    let root;
    if (this.port === 80) {
      root = `http://${authority}`;
    } else if (this.port === 443) {
      root = `https://${authority}`;
    } else {
      root = `http://${authority}:${this.port}`;
    }
    return root + pathPrefix;
  }
  /**
   * Prepend a top-level HTTP middleware listener on `server/request`, returning a disposer.
   * @experimental
   */
  use(middleware) {
    return this.ctx.on("server/request", middleware, { prepend: true });
  }
  ws(path, callback, options) {
    return new WsRoute(this, path, callback, options);
  }
};
((Server2) => {
  Server2.Config = z.object({
    host: z.string().default("127.0.0.1").description("The IP address to listen on. `0.0.0.0` listens on all addresses, including those of the local network and the public network."),
    port: z.natural().required().max(65535).description("The first port to try."),
    maxPort: z.natural().max(65535).description("The last port to try. A port that is in use or denied is skipped for the next one. Defaults to `port`."),
    publicUrl: z.string().role("link").description("The public URL of the server. Defaults to the URL of the address that the server listens on.")
  });
})(Server || (Server = {}));
var index_default = Server;
export {
  HttpRoute,
  Request,
  Response,
  Route,
  Server,
  WsRoute,
  index_default as default
};
