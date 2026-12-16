var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.ts
import { Component, Service } from "cordis";
import z from "schemastery";
var headerName = z.string().pattern(/^[!#$%&'*+.^_`|~\w-]+$/).required();
var Config = z.object({
  target: z.string().pattern(/^(?:https?:(?:\/\/[^/?#]+(?:\/[^?#]*)?\/)?)?$/i).required().description("The prefix of the forwarded URLs: a URL ending with `/`, a scheme such as `https:`, or the empty string for every HTTP URL. A request is forwarded to the prefix followed by its path under the routes, such as `https://example.com/api/` with `/users` to `https://example.com/api/users`."),
  isolateOrigin: z.boolean().default(false).description("Filter the incoming Cookie header, remove Set-Cookie and Clear-Site-Data from upstream responses, and sandbox upstream documents."),
  requestHeaders: z.dict(headerName, headerName).description("Maps each upstream request header to its sole incoming source. Source headers are consumed. A missing source omits the upstream header. Names are case-insensitive. Headers reserved by the proxy cannot be mapped.")
});
var schemeRegExp = /^[a-z][a-z\d+.-]*:$/i;
var hopByHopHeaders = [
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "proxy-connection",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade"
];
var reservedRequestHeaders = /* @__PURE__ */ new Set([...hopByHopHeaders, "host", "expect"]);
var wsHandshakeHeaders = [
  ...reservedRequestHeaders,
  "sec-websocket-key",
  "sec-websocket-version",
  "sec-websocket-extensions",
  "sec-websocket-accept",
  "content-length"
];
var reservedResponseHeaders = [...hopByHopHeaders, "content-encoding", "content-length"];
function blockedHeaders(incoming, reserved) {
  const blocked = new Set(reserved);
  for (const field of incoming.get("connection")?.split(",") ?? []) {
    blocked.add(field.trim().toLowerCase());
  }
  return blocked;
}
__name(blockedHeaders, "blockedHeaders");
function createPolicy({ target, isolateOrigin = false, requestHeaders }) {
  let contains;
  if (target === "") {
    contains = /* @__PURE__ */ __name(() => true, "contains");
  } else if (schemeRegExp.test(target)) {
    const protocol = target.toLowerCase();
    contains = /* @__PURE__ */ __name((url) => url.protocol === protocol, "contains");
  } else {
    const decode = /* @__PURE__ */ __name((url) => new URL(url.origin + url.pathname.replace(/%2f|%5c/gi, "/")).href, "decode");
    const base = new URL(target);
    const decoded = decode(base);
    contains = /* @__PURE__ */ __name((url) => url.href.startsWith(base.href) && decode(url).startsWith(decoded), "contains");
  }
  const headerSources = /* @__PURE__ */ new Map();
  for (const [name, source] of Object.entries(requestHeaders ?? {})) {
    const output = name.toLowerCase();
    const input = source.toLowerCase();
    const reserved = [output, input].find((field) => reservedRequestHeaders.has(field));
    if (reserved) {
      throw new TypeError(`Invalid requestHeaders mapping "${name}" from "${source}": "${reserved}" is reserved by the proxy.`);
    }
    if (input === "cookie" && isolateOrigin) {
      throw new TypeError(`Invalid requestHeaders mapping "${name}" from "${source}": isolateOrigin filters the incoming Cookie header.`);
    }
    headerSources.set(output, input);
  }
  const skipPassthrough = /* @__PURE__ */ new Set([...headerSources.keys(), ...headerSources.values()]);
  if (isolateOrigin) skipPassthrough.add("cookie");
  return { target, isolateOrigin, contains, headerSources, skipPassthrough };
}
__name(createPolicy, "createPolicy");
var Proxy2 = Component.define({
  name: "server:proxy",
  inject: ["std:http", "std:server"],
  Config,
  apply(ctx, config) {
    let currentPolicy = createPolicy(config);
    ctx.fiber.on("update", (next) => {
      currentPolicy = createPolicy(next);
    });
    const prefix = ctx.std.server[Service.resolveIntercept]().path ?? "";
    function locate(req, protocols, policy) {
      const path = req.path.slice(prefix.length).replace(/^\//, "");
      let url;
      try {
        url = new URL(policy.target + path + req.url.slice(req.path.length));
      } catch {
        return;
      }
      if (policy.contains(url) && protocols.includes(url.protocol)) return url;
    }
    __name(locate, "locate");
    const bodyMethods = /* @__PURE__ */ new Set(["POST", "PUT", "PATCH"]);
    function forwardRequestHeaders(incoming, policy, reserved = reservedRequestHeaders) {
      const blocked = blockedHeaders(incoming, reserved);
      const headers = new Headers();
      for (const [name, value] of incoming) {
        if (!blocked.has(name) && !policy.skipPassthrough.has(name)) headers.append(name, value);
      }
      for (const [name, source] of policy.headerSources) {
        if (blocked.has(name) || blocked.has(source)) continue;
        const value = incoming.get(source);
        if (value !== null) headers.set(name, value);
      }
      return headers;
    }
    __name(forwardRequestHeaders, "forwardRequestHeaders");
    ctx.std.server.all("{/*path}", async (req, res, next) => {
      const policy = currentPolicy;
      const url = locate(req, ["http:", "https:"], policy);
      if (!url) return new Response(null, { status: 400, statusText: "Bad Request" });
      ctx.get("std:logger")?.debug("%s %s -> %s", req.method, req.url, url.href);
      const response = await ctx.std.http(url.href, {
        method: req.method,
        headers: forwardRequestHeaders(req.headers, policy),
        data: bodyMethods.has(req.method) ? req.body : void 0,
        // a redirect is the upstream's answer, which the caller follows by itself
        redirect: "manual"
      });
      const blocked = blockedHeaders(response.headers, reservedResponseHeaders);
      const headers = new Headers();
      for (const [name, value] of response.headers) {
        if (!blocked.has(name)) headers.append(name, value);
      }
      if (policy.isolateOrigin) {
        headers.delete("set-cookie");
        headers.delete("clear-site-data");
        headers.append("content-security-policy", "sandbox");
        headers.set("x-content-type-options", "nosniff");
      }
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers
      });
    });
    ctx.std.server.ws("{/*path}", async (req, accept) => {
      const policy = currentPolicy;
      const wsUrl = locate(req, ["http:", "https:", "ws:", "wss:"], policy);
      if (!wsUrl) {
        ctx.get("std:logger")?.debug("WS %s is outside the target", req.url);
        return;
      }
      wsUrl.protocol = wsUrl.protocol.replace(/^http/, "ws");
      ctx.get("std:logger")?.debug("WS %s -> %s", req.url, wsUrl.href);
      const headers = forwardRequestHeaders(req.headers, policy, wsHandshakeHeaders);
      const upstream = ctx.std.http.ws(wsUrl.href, { headers });
      upstream.binaryType = "arraybuffer";
      const sanitizeCode = /* @__PURE__ */ __name((code) => code === 1e3 || code >= 3e3 && code < 5e3 ? code : 1e3, "sanitizeCode");
      try {
        await new Promise((resolve, reject) => {
          const onOpen = /* @__PURE__ */ __name(() => {
            cleanup();
            resolve();
          }, "onOpen");
          const onError = /* @__PURE__ */ __name(() => {
            cleanup();
            reject(new Error("upstream WebSocket error"));
          }, "onError");
          const onClose = /* @__PURE__ */ __name((e) => {
            cleanup();
            reject(new Error(`upstream closed before open (code ${e.code})`));
          }, "onClose");
          const cleanup = /* @__PURE__ */ __name(() => {
            upstream.removeEventListener("open", onOpen);
            upstream.removeEventListener("error", onError);
            upstream.removeEventListener("close", onClose);
          }, "cleanup");
          upstream.addEventListener("open", onOpen);
          upstream.addEventListener("error", onError);
          upstream.addEventListener("close", onClose);
        });
      } catch (error) {
        ctx.get("std:logger")?.warn(error);
        return;
      }
      const downstream = await accept();
      downstream.binaryType = "arraybuffer";
      downstream.addEventListener("message", ({ data }) => {
        upstream.send(data);
      });
      downstream.addEventListener("close", ({ code, reason }) => {
        upstream.close(sanitizeCode(code), reason);
      });
      downstream.addEventListener("error", ({ error }) => {
        ctx.get("std:logger")?.warn(error);
      });
      upstream.addEventListener("message", ({ data }) => {
        downstream.send(data);
      });
      upstream.addEventListener("close", ({ code, reason }) => {
        downstream.close(sanitizeCode(code), reason);
      });
      upstream.addEventListener("error", () => {
        downstream.close(1011, "upstream error");
      });
    });
  }
});
var index_default = Proxy2;
export {
  index_default as default
};
