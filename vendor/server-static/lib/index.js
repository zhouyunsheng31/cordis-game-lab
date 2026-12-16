var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.ts
import { Component } from "cordis";
import { FsError } from "@cordisjs/fs";
import { fileTypeFromStream } from "file-type";
import { contentType } from "mime-types";
import picomatch from "picomatch";
import z from "schemastery";
var Config = z.object({
  root: z.string().required().description("The directory to serve, resolved against `ctx.std.fs.baseUrl`."),
  disposition: z.union(["attachment", "inline"]).description("The `Content-Disposition` of the files: `attachment` for a download, and `inline` for display. Without it, none is sent."),
  fallthrough: z.boolean().description("Pass a request for a missing file to the next route, instead of responding with 404."),
  exclude: z.array(String).description("Files that are not served, in glob patterns relative to `root`. A request for such a file is answered as for a missing one."),
  index: z.array(String).default(["index.html", "index.htm"]).description("The files to serve for a request for a directory, in the order they are tried."),
  redirect: z.boolean().default(true).description("Redirect a request for a directory without a trailing slash to the path with one."),
  extensions: z.array(String).description("Extensions to append to the path of a missing file, in the order they are tried, such as `.html`."),
  errorPages: z.dict(String).description("The pages to serve for error statuses, keyed by status, in paths relative to `root`. A page is served with the status it stands for.")
});
function encodePath(path) {
  return path.split("/").map(encodeURIComponent).join("/");
}
__name(encodePath, "encodePath");
function getStatus(error) {
  switch (error?.code) {
    case void 0:
    case "NotFound":
    case "NotADirectory":
    case "IsADirectory":
    case "InvalidPath":
      return [404, "Not Found"];
    case "PermissionDenied":
      return [403, "Forbidden"];
    default:
      return [500, "Internal Server Error"];
  }
}
__name(getStatus, "getStatus");
var Static = Component.define({
  name: "server:static",
  inject: ["std:server", "std:fs"],
  Config,
  apply(ctx, config) {
    const root = ctx.intercept("std:fs", { baseUrl: config.root }).std.fs.baseUrl;
    const isExcluded = config.exclude.length ? picomatch(config.exclude, { dot: true }) : () => false;
    function locate(path, base = root) {
      const url = new URL(encodePath(path), base);
      if (url.href.startsWith(root.href)) return url;
    }
    __name(locate, "locate");
    function relativePath(url) {
      return decodeURIComponent(url.pathname.slice(root.pathname.length));
    }
    __name(relativePath, "relativePath");
    async function detectType(url) {
      let reader;
      try {
        const source = reader = ctx.std.fs.file(url).stream().getReader();
        const probe = new ReadableStream({
          async pull(controller) {
            const { done, value } = await source.read();
            if (done) return controller.close();
            controller.enqueue(value);
          }
        });
        return (await fileTypeFromStream(probe))?.mime;
      } catch {
        return void 0;
      } finally {
        await reader?.cancel().catch(() => {
        });
      }
    }
    __name(detectType, "detectType");
    async function read(url, disposition) {
      let reader;
      let first;
      try {
        reader = ctx.std.fs.file(url).stream().getReader();
        first = await reader.read();
      } catch (error) {
        if (!(error instanceof FsError)) throw error;
        if (getStatus(error)[0] === 500) ctx.get("std:logger")?.warn(error);
        return error;
      }
      const body = new ReadableStream({
        start(controller) {
          if (first.done) return controller.close();
          controller.enqueue(first.value);
        },
        async pull(controller) {
          const { done, value } = await reader.read();
          if (done) return controller.close();
          controller.enqueue(value);
        },
        cancel(reason) {
          return reader.cancel(reason);
        }
      });
      const filename = decodeURIComponent(url.pathname.slice(url.pathname.lastIndexOf("/") + 1));
      const mime = first.done ? void 0 : await detectType(url);
      const headers = new Headers({
        "content-type": mime || contentType(filename) || "application/octet-stream"
      });
      if (disposition === "attachment") {
        headers.set("content-disposition", `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`);
      } else if (disposition === "inline") {
        headers.set("content-disposition", "inline");
      }
      return new Response(body, { status: 200, statusText: "OK", headers });
    }
    __name(read, "read");
    async function tryFile(url) {
      let result;
      if (!isExcluded(relativePath(url))) {
        result = await read(url, config.disposition);
        if (result instanceof Response) return result;
        if (result?.code === "IsADirectory") return result;
      }
      for (const ext of config.extensions) {
        const candidate = new URL(url.href + encodeURIComponent(ext));
        if (isExcluded(relativePath(candidate))) continue;
        const response = await read(candidate, config.disposition);
        if (response instanceof Response) return response;
      }
      return result;
    }
    __name(tryFile, "tryFile");
    ctx.std.server.get("{/*path}", async (req, res, next) => {
      const url = locate(req.params.path?.replace(/^\/+/, "") ?? "");
      let status, statusText;
      if (!url) {
        status = 403;
        statusText = "Forbidden";
      } else if (url.pathname.endsWith("/")) {
        ;
        [status, statusText] = getStatus();
        for (const index of config.index) {
          const location = locate(index, url);
          const response = location && await tryFile(location);
          if (response instanceof Response) return response;
        }
      } else {
        const result = await tryFile(url);
        if (result instanceof Response) return result;
        [status, statusText] = getStatus(result);
        if (result?.code === "IsADirectory" && config.redirect && !req.path.endsWith("/")) {
          return new Response(null, {
            status: 301,
            statusText: "Moved Permanently",
            headers: { Location: req.path + "/" }
          });
        }
      }
      if (status === 404 && config.fallthrough) return next();
      const errorPagePath = config.errorPages[status];
      if (errorPagePath) {
        const errorPage = await read(new URL(encodePath(errorPagePath), root));
        if (errorPage instanceof Response) {
          return new Response(errorPage.body, {
            status,
            statusText,
            headers: errorPage.headers
          });
        }
      }
      return new Response(null, { status, statusText });
    });
  }
});
var index_default = Static;
export {
  index_default as default
};
