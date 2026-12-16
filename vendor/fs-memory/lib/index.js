var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.ts
import { createFilter, FsError } from "@cordisjs/fs";
function locate(url) {
  const { href, protocol, pathname } = url;
  if (!pathname.startsWith("/") && !href.startsWith(protocol + "//")) {
    throw new FsError("InvalidPath", url, `expected a URL with a hierarchical path, got ${JSON.stringify(href)}`);
  }
  return {
    url,
    root: href.slice(0, href.length - pathname.length),
    // empty segments are removed, as by a POSIX path resolution
    names: pathname.split("/").filter(Boolean).map(decodeURIComponent),
    directory: pathname.endsWith("/")
  };
}
__name(locate, "locate");
function createDirectory() {
  return { type: "directory", children: /* @__PURE__ */ new Map(), mtime: /* @__PURE__ */ new Date() };
}
__name(createDirectory, "createDirectory");
function place(parent, name, entry) {
  const previous = parent.children.get(name);
  parent.children.set(name, entry);
  if (previous?.type !== "file" || entry.type !== "file") parent.mtime = /* @__PURE__ */ new Date();
}
__name(place, "place");
function unlink(parent, name) {
  parent.children.delete(name);
  parent.mtime = /* @__PURE__ */ new Date();
}
__name(unlink, "unlink");
function toScope(mount) {
  if (mount === "") return { contains: /* @__PURE__ */ __name(() => true, "contains") };
  if (/^[a-zA-Z][a-zA-Z\d+.-]*:$/.test(mount)) {
    const protocol = mount.toLowerCase();
    const contains = /* @__PURE__ */ __name((url) => url.protocol === protocol, "contains");
    try {
      return { base: new URL(protocol + "///"), contains };
    } catch {
      return { contains };
    }
  }
  try {
    const { href } = new URL(mount);
    const prefix = href.endsWith("/") ? href : href + "/";
    return { base: new URL(prefix), contains: /* @__PURE__ */ __name((url) => url.href.startsWith(prefix) || url.href + "/" === prefix, "contains") };
  } catch (error) {
    throw new TypeError(`expected a scheme or a URL as the mount, got ${JSON.stringify(mount)}`, { cause: error });
  }
}
__name(toScope, "toScope");
function startsWith(names, base) {
  return base.length <= names.length && base.every((name, index) => names[index] === name);
}
__name(startsWith, "startsWith");
function toBytes(content) {
  return typeof content === "string" ? new TextEncoder().encode(content) : new Uint8Array(content);
}
__name(toBytes, "toBytes");
async function collect(body) {
  const chunks = [];
  let length = 0;
  for await (const chunk of body) {
    chunks.push(new Uint8Array(chunk));
    length += chunk.byteLength;
  }
  const content = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    content.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return content;
}
__name(collect, "collect");
var MemoryFs = class {
  constructor(ctx, config = {}) {
    this.ctx = ctx;
    const mount = config.mount ?? "memory:";
    const scope = toScope(mount);
    this._populate(config.files ?? {}, scope, scope.base);
    ctx.std.fs.mount(mount, this);
  }
  ctx;
  static {
    __name(this, "MemoryFs");
  }
  /** Services required by `MemoryFs`. */
  static inject = ["std:fs"];
  capabilities = {
    range: "signed",
    atomic: true,
    exclusive: true,
    conditional: { stat: true, read: true, write: true }
  };
  _roots = /* @__PURE__ */ new Map();
  _revision = 0;
  _subscriptions = /* @__PURE__ */ new Set();
  _populate(tree, scope, base) {
    for (const [key, value] of Object.entries(tree)) {
      let url;
      try {
        url = this.ctx.std.fs.resolve(key, base ?? new URL("about:blank"));
      } catch (error) {
        const message = base ? `invalid key ${JSON.stringify(key)}` : `expected an absolute URL as a key of the top level, as the mount has no base URL, got ${JSON.stringify(key)}`;
        throw new TypeError(message, { cause: error });
      }
      if (!scope.contains(url)) {
        throw new TypeError(`expected a location of the mount, got ${JSON.stringify(key)} at ${url.href}`);
      }
      if (typeof value === "string" || value instanceof Uint8Array) {
        const location = locate(url);
        const { parent, name, entry } = this._lookup(location, true);
        if (location.directory || !parent || entry?.type === "directory") {
          throw new FsError("IsADirectory", url, `expected a file at ${url.href}`);
        }
        parent.children.set(name, this._createFile(toBytes(value)));
      } else {
        if (!url.pathname.endsWith("/")) url.pathname += "/";
        const location = locate(url);
        const { parent, name, entry } = this._lookup(location, true);
        if (entry?.type === "file") throw new FsError("NotADirectory", url, `expected a directory at ${url.href}`);
        if (!entry) parent.children.set(name, createDirectory());
        this._populate(value, scope, url);
      }
    }
  }
  _createFile(content) {
    return { type: "file", content, mtime: /* @__PURE__ */ new Date(), version: String(++this._revision) };
  }
  /**
   * Find the entry at `location`. A missing parent directory fails with
   * `NotFound` unless `create` is set, and a parent that is a file fails with
   * `NotADirectory`.
   */
  _lookup(location, create = false) {
    let root = this._roots.get(location.root);
    if (!root) {
      root = createDirectory();
      this._roots.set(location.root, root);
    }
    let directory = root;
    const { names, url } = location;
    if (!names.length) return { entry: directory };
    for (const name2 of names.slice(0, -1)) {
      let entry = directory.children.get(name2);
      if (!entry && create) {
        entry = createDirectory();
        place(directory, name2, entry);
      }
      if (!entry) throw new FsError("NotFound", url, `no such file or directory: ${url.href}`);
      if (entry.type === "file") throw new FsError("NotADirectory", url, `not a directory: ${url.href}`);
      directory = entry;
    }
    const name = names[names.length - 1];
    return { parent: directory, name, entry: directory.children.get(name) };
  }
  // the existing entry at `location`, which is a directory if the location names one
  _find(location) {
    const lookup = this._lookup(location);
    const { url } = location;
    if (!lookup.entry) throw new FsError("NotFound", url, `no such file or directory: ${url.href}`);
    if (location.directory && lookup.entry.type !== "directory") {
      throw new FsError("NotADirectory", url, `not a directory: ${url.href}`);
    }
    return lookup;
  }
  // the parent directory and the name of a file to be written at `location`
  _target(location, exclusive = false) {
    const { url } = location;
    const { parent, name, entry } = this._lookup(location);
    if (!parent || entry?.type === "directory") {
      throw new FsError("IsADirectory", url, `is a directory: ${url.href}`);
    }
    if (exclusive && entry) throw new FsError("AlreadyExists", url, `file already exists: ${url.href}`);
    return { parent, name };
  }
  // Fails unless the entry at `location` is a file of the version `ifMatch`.
  _match(location, entry, ifMatch) {
    const { url } = location;
    if (entry?.type !== "file" || entry.version !== ifMatch) {
      const found = !entry ? "no entry" : entry.type === "file" ? `version ${JSON.stringify(entry.version)}` : `a ${entry.type}`;
      throw new FsError("VersionMismatch", url, `expected a file of version ${JSON.stringify(ifMatch)} at ${url.href}, found ${found}`);
    }
  }
  // The stream is created when the method is called, so that it has the content at the time of the call.
  async read(url, { start, end, ifMatch } = {}) {
    const location = locate(url);
    if (location.directory) throw new FsError("IsADirectory", url, `is a directory: ${url.href}`);
    const { entry } = this._find(location);
    if (ifMatch !== void 0) this._match(location, entry, ifMatch);
    if (entry.type === "directory") throw new FsError("IsADirectory", url, `is a directory: ${url.href}`);
    const bytes = entry.content.slice(start, end);
    const stream = new ReadableStream({
      start(controller) {
        if (bytes.length) controller.enqueue(bytes);
        controller.close();
      }
    });
    return this.capabilities.conditional?.read ? { stream, version: entry.version } : { stream };
  }
  async write(url, body, { exclusive, ifMatch }) {
    const location = locate(url);
    if (location.directory) throw new FsError("IsADirectory", url, `is a directory: ${url.href}`);
    const target = /* @__PURE__ */ __name(() => {
      if (ifMatch !== void 0) {
        let entry;
        try {
          entry = this._lookup(location).entry;
        } catch (error) {
          if (!(error instanceof FsError) || error.code !== "NotFound") throw error;
        }
        this._match(location, entry, ifMatch);
      }
      return this._target(location, exclusive);
    }, "target");
    target();
    const content = await collect(body);
    const { parent, name } = target();
    const file = this._createFile(content);
    place(parent, name, file);
    this._notify(location.root, location.names, false);
    return { version: file.version };
  }
  async access(url, mode) {
    this._find(locate(url));
  }
  async rename(src, dest) {
    const from = locate(src);
    const to = locate(dest);
    const source = this._find(from);
    if (!source.parent) throw new FsError("PermissionDenied", src, `cannot rename the root ${src.href}`);
    const target = this._lookup(to);
    if (!target.parent) throw new FsError("PermissionDenied", dest, `cannot replace the root ${dest.href}`);
    if (to.directory && source.entry.type !== "directory") {
      throw new FsError("NotADirectory", dest, `not a directory: ${dest.href}`);
    }
    if (source.entry === target.entry) return;
    if (from.root === to.root && startsWith(to.names, from.names)) {
      throw new FsError("InvalidPath", dest, `cannot move ${src.href} into itself`);
    }
    if (target.entry) {
      if (source.entry.type === "file" && target.entry.type === "directory") {
        throw new FsError("IsADirectory", dest, `is a directory: ${dest.href}`);
      }
      if (source.entry.type === "directory" && target.entry.type === "file") {
        throw new FsError("NotADirectory", dest, `not a directory: ${dest.href}`);
      }
      if (target.entry.type === "directory" && target.entry.children.size) {
        throw new FsError("DirectoryNotEmpty", dest, `directory not empty: ${dest.href}`);
      }
    }
    unlink(source.parent, source.name);
    target.parent.children.set(target.name, source.entry);
    target.parent.mtime = /* @__PURE__ */ new Date();
    this._notifyTree(to.root, to.names, source.entry);
  }
  async remove(url, options) {
    const location = locate(url);
    const { parent, name, entry } = this._find(location);
    if (!parent) throw new FsError("PermissionDenied", url, `cannot remove the root ${url.href}`);
    if (entry.type === "directory" && entry.children.size && !options.recursive) {
      throw new FsError("DirectoryNotEmpty", url, `directory not empty: ${url.href}`);
    }
    unlink(parent, name);
  }
  async stat(url, options) {
    const location = locate(url);
    const { entry } = this._find(location);
    const stats = {
      type: entry.type,
      size: entry.type === "file" ? entry.content.byteLength : 0,
      mtime: new Date(entry.mtime)
    };
    if (entry.type === "file" && this.capabilities.conditional?.stat) stats.version = entry.version;
    return stats;
  }
  async *readdir(url) {
    const location = locate(url);
    const { entry } = this._find(location);
    if (entry.type !== "directory") throw new FsError("NotADirectory", url, `not a directory: ${url.href}`);
    for (const [name, child] of [...entry.children]) {
      yield { name, type: child.type };
    }
  }
  async mkdir(url, options) {
    const location = locate(url);
    if (!options.recursive) {
      const { parent: parent2, name: name2, entry: entry2 } = this._lookup(location);
      if (entry2) throw new FsError("AlreadyExists", url, `file already exists: ${url.href}`);
      place(parent2, name2, createDirectory());
      return;
    }
    const { parent, name, entry } = this._lookup(location, true);
    if (entry?.type === "file") throw new FsError("AlreadyExists", url, `file already exists: ${url.href}`);
    if (!entry) place(parent, name, createDirectory());
  }
  async copy(src, dest, options) {
    const from = locate(src);
    const to = locate(dest);
    if (from.directory) throw new FsError("IsADirectory", src, `is a directory: ${src.href}`);
    if (to.directory) throw new FsError("IsADirectory", dest, `is a directory: ${dest.href}`);
    const { entry } = this._find(from);
    if (entry.type === "directory") throw new FsError("IsADirectory", src, `is a directory: ${src.href}`);
    const { parent, name } = this._target(to, options.exclusive);
    place(parent, name, this._createFile(entry.content));
    this._notify(to.root, to.names, false);
  }
  watch(watcher) {
    const { filter } = watcher.options;
    const subscription = {
      watcher,
      location: locate(watcher.url),
      keep: filter && createFilter(filter)
    };
    this._subscriptions.add(subscription);
    watcher.emit("ready");
    return () => {
      this._subscriptions.delete(subscription);
    };
  }
  // reports a change of each file of `entry`, which is placed at `names`
  _notifyTree(root, names, entry) {
    if (entry.type === "file") return this._notify(root, names, false);
    for (const [name, child] of entry.children) {
      this._notifyTree(root, [...names, name], child);
    }
  }
  _notify(root, names, isDirectory) {
    let url;
    for (const { watcher, location, keep } of [...this._subscriptions]) {
      if (location.root !== root || !startsWith(names, location.names)) continue;
      if (keep) {
        try {
          const base = location.names.length;
          let kept = true;
          for (let end = base + 1; kept && end <= names.length; end++) {
            kept = keep(names.slice(base, end).join("/"), end < names.length || isDirectory);
          }
          if (!kept) continue;
        } catch (error) {
          watcher.emit("error", error);
          continue;
        }
      }
      watcher.emit("change", url ??= this.ctx.std.fs.resolve(names, new URL(root + "/")));
    }
  }
};
var index_default = MemoryFs;
export {
  index_default as default
};
