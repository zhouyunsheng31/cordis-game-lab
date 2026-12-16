var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.ts
import { Component } from "cordis";
import z from "schemastery";
var LOOPBACK_HOSTS = /* @__PURE__ */ new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
function stripPort(host) {
  host = host.toLowerCase();
  if (host.startsWith("[")) {
    const end = host.indexOf("]");
    return end >= 0 ? host.slice(0, end + 1) : host;
  }
  const i = host.indexOf(":");
  return i >= 0 ? host.slice(0, i) : host;
}
__name(stripPort, "stripPort");
function matchHost(pattern, host) {
  pattern = pattern.toLowerCase();
  if (pattern.startsWith(".")) {
    return host === pattern.slice(1) || host.endsWith(pattern);
  }
  return pattern === host;
}
__name(matchHost, "matchHost");
function isAllowed(allowed, hostHeader) {
  if (allowed === void 0 || allowed === true) return true;
  const host = stripPort(hostHeader ?? "");
  if (LOOPBACK_HOSTS.has(host)) return true;
  if (allowed === false) return false;
  return allowed.some((p) => matchHost(p, host));
}
__name(isAllowed, "isAllowed");
var Config = z.object({
  allowedHosts: z.union([
    z.boolean(),
    z.array(String)
  ]).description("The hosts allowed to access the routes. `true` allows any host, and `false` allows the loopback hosts only. A list allows the loopback hosts and the listed ones, where an entry such as `.example.com` matches the domain and its subdomains. The `allowedHosts` option of a route overrides it.")
});
var Acl = Component.define({
  name: "server:acl",
  inject: ["std:server"],
  Config,
  apply(ctx, config) {
    ctx.on("server/route-check", (req, route) => {
      const allowed = route.options.allowedHosts ?? config.allowedHosts;
      const host = req.headers.get("host");
      if (!isAllowed(allowed, host)) {
        ctx.get("std:logger")?.debug("skip %s (host=%s)", req.url, host);
        return true;
      }
    });
  }
});
var index_default = Acl;
export {
  index_default as default
};
