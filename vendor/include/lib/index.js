var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.ts
import { Context, Service, ValidationError } from "cordis";
import { FsError } from "@cordisjs/fs";
import { deepEqual as deepEqual2, omit } from "cosmokit";
import { extname } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { isJsExpr as isJsExpr2, isRawValue as isRawValue4, Spec, validateSpecConfig } from "@cordisjs/spec";
import { Group } from "@cordisjs/group";

// src/journal.ts
import { deepEqual } from "cosmokit";
import { isRawValue } from "@cordisjs/spec";
var GROUP_NAME = "@cordisjs/group";
function members(options) {
  if (options?.name !== GROUP_NAME) return;
  const config = options.config;
  if (isRawValue(config) && Array.isArray(config.__rawValue)) return config.__rawValue;
}
__name(members, "members");
function diffOptions(legacy, options) {
  const changes = {};
  for (const key of /* @__PURE__ */ new Set([...Object.keys(legacy), ...Object.keys(options)])) {
    if (key === "id") continue;
    if (deepEqual(legacy[key], options[key])) continue;
    changes[key] = options[key];
  }
  return changes;
}
__name(diffOptions, "diffOptions");
function mergeRecords(older, newer) {
  if (!older) return newer;
  if (newer.kind === "remove") {
    return older.kind === "upsert" && older.created ? void 0 : newer;
  }
  if (older.kind === "remove") {
    return { ...newer, created: false };
  }
  const relocated = newer.parent !== void 0;
  return {
    kind: "upsert",
    created: older.created,
    parent: relocated ? newer.parent : older.parent,
    position: relocated ? newer.position : older.position,
    changes: { ...older.changes, ...newer.changes }
  };
}
__name(mergeRecords, "mergeRecords");
function merge(journal, id, record) {
  const merged = mergeRecords(journal.get(id), record);
  if (merged) {
    journal.set(id, merged);
  } else {
    journal.delete(id);
  }
}
__name(merge, "merge");
function flatten(data, parent = null, result = /* @__PURE__ */ new Map()) {
  data.forEach((options, position) => {
    if (options?.id) result.set(options.id, { parent, position, options, list: data });
    const list = members(options);
    if (list) flatten(list, options.id ?? null, result);
  });
  return result;
}
__name(flatten, "flatten");
function findEntry(list, id) {
  for (const [index, options] of list.entries()) {
    if (options?.id === id) return [index];
    const children = members(options);
    if (!children) continue;
    const path = findEntry(children, id);
    if (path) return [index, "config", ...path];
  }
}
__name(findEntry, "findEntry");
function applyChanges(options, changes, filter) {
  for (const [key, value] of Object.entries(changes)) {
    if (filter && !filter(key)) continue;
    if (value === void 0) {
      delete options[key];
    } else {
      options[key] = structuredClone(value);
    }
  }
}
__name(applyChanges, "applyChanges");
function detach(data, id) {
  const flat = flatten(data).get(id);
  if (!flat) return;
  flat.list.splice(flat.list.indexOf(flat.options), 1);
  return flat.options;
}
__name(detach, "detach");
function place(data, options, parent, position) {
  let list = data;
  if (parent !== null) {
    const group = flatten(data).get(parent);
    list = group && members(group.options);
    if (!list) return false;
  }
  list.splice(Math.min(position, list.length), 0, options);
  return true;
}
__name(place, "place");
function applyJournal(data, journal, filter = () => true, warn = () => {
}) {
  for (const [id, record] of journal) {
    if (!filter(id, null)) continue;
    if (record.kind === "remove") {
      detach(data, id);
      continue;
    }
    const flat = flatten(data).get(id);
    if (!flat) {
      const options = { id };
      applyChanges(options, record.changes, (key) => filter(id, key));
      const parent = record.parent ?? null;
      if (!place(data, options, parent, record.position)) {
        warn("cannot place entry %C: group %C not found", id, parent);
      }
      continue;
    }
    applyChanges(flat.options, record.changes, (key) => filter(id, key));
    if (record.parent !== void 0 && flat.parent !== record.parent) {
      detach(data, id);
      if (!place(data, flat.options, record.parent, record.position)) {
        warn("cannot transfer entry %C: group %C not found", id, record.parent);
        place(data, flat.options, flat.parent, flat.position);
      }
    }
  }
  return data;
}
__name(applyJournal, "applyJournal");
function reconcile(journal, base, theirs, fileOwned) {
  const conflicts = [];
  for (const [id, record] of journal) {
    if (!fileOwned(id, null)) continue;
    const b = base.get(id);
    const t = theirs.get(id);
    if (record.kind === "remove") {
      if (!t) {
        journal.delete(id);
      } else if (!b || !deepEqual(t.options, b.options)) {
        conflicts.push({ id, reason: b ? "modified in file, removed at runtime" : "added in file, removed at runtime" });
        journal.delete(id);
      }
      continue;
    }
    if (!t) {
      if (b) {
        conflicts.push({ id, reason: "removed in file, modified at runtime" });
        journal.delete(id);
      }
      continue;
    }
    if (record.created) record.created = false;
    for (const key of Object.keys(record.changes)) {
      if (!fileOwned(id, key)) continue;
      const bv = b?.options[key];
      const tv = t.options[key];
      if (deepEqual(bv, tv) || deepEqual(tv, record.changes[key])) continue;
      conflicts.push({ id, reason: `key "${key}" modified both in file and at runtime` });
      delete record.changes[key];
    }
    if (record.parent !== void 0 && b && t.parent !== b.parent && t.parent !== record.parent) {
      conflicts.push({ id, reason: "transferred both in file and at runtime" });
      record.parent = void 0;
    }
    const transferred = record.parent !== void 0 && record.parent !== t.parent;
    if (!Object.keys(record.changes).length && !transferred) {
      journal.delete(id);
    }
  }
  return conflicts;
}
__name(reconcile, "reconcile");

// src/patch.ts
import { isRawValue as isRawValue2 } from "@cordisjs/spec";
var FILE = { type: "file" };
function embeddedList(patches, owner) {
  const value = patches[owner.index]?.[owner.key];
  const list = owner.key === "config" ? isRawValue2(value) ? value.__rawValue : void 0 : value;
  return Array.isArray(list) ? list : void 0;
}
__name(embeddedList, "embeddedList");
var PatchIndex = class {
  constructor(owners, keys) {
    this.owners = owners;
    this.keys = keys;
  }
  owners;
  keys;
  static {
    __name(this, "PatchIndex");
  }
  /** Owner of the entry as a whole. */
  entry(id) {
    if (id === null) return FILE;
    return this.owners.get(id) ?? FILE;
  }
  /** Owner of one key of an entry. */
  key(id, key) {
    const index = this.keys.get(id)?.get(key);
    return index === void 0 ? this.entry(id) : { type: "patch", index };
  }
  fileOwned(id, key) {
    return (key === null ? this.entry(id) : this.key(id, key)).type === "file";
  }
};
function applyPatches(data, patches, warn = () => {
}) {
  data = structuredClone(data);
  const entries = /* @__PURE__ */ new Map();
  const owners = /* @__PURE__ */ new Map();
  const keys = /* @__PURE__ */ new Map();
  const mount = /* @__PURE__ */ __name((list, owner) => {
    for (const options of list) {
      if (options?.id) {
        entries.set(options.id, options);
        owners.set(options.id, owner);
        keys.delete(options.id);
      }
      const children = members(options);
      if (children) mount(children, owner);
    }
  }, "mount");
  const unmount = /* @__PURE__ */ __name((list) => {
    for (const options of list) {
      if (options?.id) {
        entries.delete(options.id);
        owners.delete(options.id);
        keys.delete(options.id);
      }
      const children = members(options);
      if (children) unmount(children);
    }
  }, "unmount");
  mount(data, FILE);
  patches.forEach((patch, index) => {
    const { id, insert, name, ...overrides } = patch;
    const target = id ? entries.get(id) : void 0;
    if (insert) {
      if (id && !target) return warn("patch insert: entry %C not found", id);
      const list = target ? members(target) : data;
      if (!list) return warn("patch insert: entry %C is not a group", id);
      const clone = structuredClone(insert);
      list.push(...clone);
      mount(clone, { type: "embedded", index, key: "insert" });
      return;
    }
    if (!id) return warn("patch: id is required for non-insert patches");
    if (!target) return warn("patch: entry %C not found", id);
    if (name !== void 0 && name !== target.name) {
      return warn("patch: name mismatch for %C (expected %C, got %C), skipping", id, target.name, name);
    }
    const replaced = "config" in overrides ? members(target) : void 0;
    if (replaced) unmount(replaced);
    const overridden = keys.get(id) ?? /* @__PURE__ */ new Map();
    keys.set(id, overridden);
    for (const [key, value] of Object.entries(overrides)) {
      target[key] = value;
      overridden.set(key, index);
    }
    const supplied = "config" in overrides ? members(target) : void 0;
    if (supplied) {
      const clone = structuredClone(supplied);
      target.config = { __rawValue: clone };
      mount(clone, { type: "embedded", index, key: "config" });
    }
  });
  return { data, index: new PatchIndex(owners, keys) };
}
__name(applyPatches, "applyPatches");
function routeJournal(journal, data, patches, warn) {
  let { data: tree, index } = applyPatches(data, patches);
  let patched = false;
  const reindex = /* @__PURE__ */ __name(() => {
    ({ data: tree, index } = applyPatches(data, patches));
  }, "reindex");
  const container = /* @__PURE__ */ __name((owner) => {
    if (owner.type === "file") return { list: data, parent: null };
    return { list: embeddedList(patches, owner) ?? [], parent: patches[owner.index].id ?? null };
  }, "container");
  const children = /* @__PURE__ */ __name((parent) => {
    const owner = index.key(parent, "config");
    if (owner.type === "file") return;
    if (owner.type === "patch") {
      const config = patches[owner.index].config;
      return isRawValue2(config) && Array.isArray(config.__rawValue) ? config.__rawValue : void 0;
    }
    const found = flatten(container(owner).list).get(parent);
    return found && members(found.options);
  }, "children");
  const destination = /* @__PURE__ */ __name((parent) => {
    if (parent === null) return { list: data, embedded: false };
    if (!members(flatten(tree).get(parent)?.options)) return;
    const list = children(parent);
    if (list) return { list, embedded: true };
    const found = flatten(data).get(parent);
    const own = found && members(found.options);
    return own && { list: own, embedded: false };
  }, "destination");
  const insert = /* @__PURE__ */ __name((target, options, position) => {
    target.list.splice(Math.min(position, target.list.length), 0, options);
    patched ||= target.embedded;
  }, "insert");
  const applyRecord = /* @__PURE__ */ __name((options, id, changes) => {
    const patchChanges = {};
    applyChanges(options, changes, (key) => {
      const keyOwner = index.key(id, key);
      if (keyOwner.type !== "patch") return true;
      (patchChanges[keyOwner.index] ??= {})[key] = changes[key];
      return false;
    });
    for (const [i, changes2] of Object.entries(patchChanges)) {
      applyChanges(patches[i], changes2);
      patched = true;
    }
  }, "applyRecord");
  for (const [id, record] of journal) {
    const owner = index.entry(id);
    const { list, parent: base } = container(owner);
    const embedded = owner.type === "embedded";
    if (record.kind === "remove") {
      detach(list, id);
      patched ||= embedded;
      reindex();
      continue;
    }
    const current = flatten(list).get(id);
    if (!current) {
      const options = { id };
      applyChanges(options, record.changes);
      const target = destination(record.parent ?? null);
      if (target) {
        insert(target, options, record.position);
      } else {
        warn("cannot place entry %C: group %C not found", id, record.parent ?? null);
      }
      reindex();
      continue;
    }
    applyRecord(current.options, id, record.changes);
    patched ||= embedded;
    if (record.parent !== void 0 && (current.parent ?? base) !== record.parent) {
      const target = destination(record.parent);
      if (!target) {
        warn("cannot transfer entry %C: group %C not found", id, record.parent);
        continue;
      }
      detach(list, id);
      insert(target, current.options, record.position);
      reindex();
    }
  }
  return patched;
}
__name(routeJournal, "routeJournal");

// src/yaml.ts
import {
  isAlias,
  isMap,
  isNode,
  isScalar,
  isSeq,
  LineCounter,
  parseDocument,
  Scalar,
  stringify,
  visit,
  YAMLMap,
  YAMLParseError,
  YAMLSeq
} from "yaml";
import { stringifyString } from "yaml/util";
import { isJsExpr, isRawValue as isRawValue3 } from "@cordisjs/spec";
var RAW = "tag:yaml.org,2002:raw";
var JsExpr = {
  tag: "tag:yaml.org,2002:js",
  identify: isJsExpr,
  resolve: /* @__PURE__ */ __name((source) => ({ __jsExpr: source }), "resolve"),
  // quoted like any other string
  stringify: /* @__PURE__ */ __name((item, ctx, onComment, onChompKeep) => {
    const scalar = new Scalar(item.value.__jsExpr);
    return stringifyString(Object.assign(scalar, { type: item.type }), ctx, onComment, onChompKeep);
  }, "stringify")
};
var RawSeq = class extends YAMLSeq {
  static {
    __name(this, "RawSeq");
  }
  toJSON(_, ctx) {
    const result = {};
    ctx?.onCreate?.(result);
    result.__rawValue = super.toJSON(_, ctx);
    return result;
  }
};
var RawMap = class extends YAMLMap {
  static {
    __name(this, "RawMap");
  }
  toJSON(_, ctx) {
    const result = {};
    ctx?.onCreate?.(result);
    result.__rawValue = super.toJSON(_, ctx);
    return result;
  }
};
var RawSeqTag = {
  tag: RAW,
  collection: "seq",
  default: false,
  nodeClass: RawSeq,
  identify: /* @__PURE__ */ __name((value) => isRawValue3(value) && Array.isArray(value.__rawValue), "identify"),
  createNode: /* @__PURE__ */ __name((schema, value, ctx) => {
    const node = YAMLSeq.from(schema, value.__rawValue, ctx);
    return Object.assign(new RawSeq(schema), node, { tag: RAW });
  }, "createNode"),
  resolve: /* @__PURE__ */ __name((seq) => Object.assign(new RawSeq(), seq), "resolve")
};
var RawMapTag = {
  tag: RAW,
  collection: "map",
  default: false,
  nodeClass: RawMap,
  identify: /* @__PURE__ */ __name((value) => isRawValue3(value) && !!value.__rawValue && typeof value.__rawValue === "object" && !Array.isArray(value.__rawValue), "identify"),
  createNode: /* @__PURE__ */ __name((schema, value, ctx) => {
    const node = YAMLMap.from(schema, value.__rawValue, ctx);
    return Object.assign(new RawMap(schema), node, { tag: RAW });
  }, "createNode"),
  resolve: /* @__PURE__ */ __name((map) => Object.assign(new RawMap(), map), "resolve")
};
var RawScalarTag = {
  tag: RAW,
  identify: /* @__PURE__ */ __name((value) => isRawValue3(value) && (value.__rawValue === null || typeof value.__rawValue !== "object"), "identify"),
  resolve: /* @__PURE__ */ __name((source) => ({ __rawValue: source }), "resolve"),
  // the tags share a name, so a node carries the unwrapped value and is stringified by its type
  createNode: /* @__PURE__ */ __name((_, value) => Object.assign(new Scalar(value.__rawValue), { tag: RAW }), "createNode")
};
var yamlOptions = {
  schema: "core",
  customTags: [JsExpr, RawSeqTag, RawMapTag, RawScalarTag]
};
function dumpYaml(data) {
  return stringify(data, { ...yamlOptions, singleQuote: true });
}
__name(dumpYaml, "dumpYaml");
function parseSyntax(content) {
  const lines = new LineCounter();
  const document = parseDocument(content, { ...yamlOptions, prettyErrors: false, lineCounter: lines });
  return { document, lines };
}
__name(parseSyntax, "parseSyntax");
function unresolvedAliases(document) {
  const anchors = /* @__PURE__ */ new Set();
  const unresolved = [];
  visit(document, (_, node) => {
    if (isAlias(node)) {
      if (!anchors.has(node.source)) unresolved.push(node);
    } else if (isNode(node) && node.anchor) {
      anchors.add(node.anchor);
    }
  });
  return unresolved.map((node) => {
    const [start, end] = node.range;
    const message = anchors.has(node.source) ? `Alias *${node.source} must follow its anchor` : `Unresolved alias: *${node.source}`;
    return new YAMLParseError([start, end], "BAD_ALIAS", message);
  });
}
__name(unresolvedAliases, "unresolvedAliases");
function keyOf(pair) {
  return String(isScalar(pair.key) ? pair.key.value : pair.key);
}
__name(keyOf, "keyOf");
function walk(document, path) {
  let node = document.contents;
  let anchor = isNode(node) ? node.range : void 0;
  let complete = true;
  for (const key of path) {
    if (isAlias(node)) node = node.resolve(document);
    if (isMap(node) && String(key) !== "__rawValue" && node.items.length === 1 && keyOf(node.items[0]) === "__rawValue") {
      node = node.items[0].value;
      if (isAlias(node)) node = node.resolve(document);
    }
    if (isMap(node)) {
      const pair = node.items.find((pair2) => keyOf(pair2) === String(key));
      if (!pair) {
        complete = false;
        break;
      }
      node = pair.value;
      if (isNode(pair.key)) anchor = pair.key.range;
    } else if (isSeq(node)) {
      const item = node.items[key];
      if (!isNode(item)) {
        complete = false;
        break;
      }
      node = item;
      anchor = item.range;
    } else {
      complete = false;
      break;
    }
  }
  if (isAlias(node)) node = node.resolve(document);
  if (isScalar(node)) anchor = node.range;
  return { node, anchor, complete };
}
__name(walk, "walk");
function seek(document, path) {
  return walk(document, path).anchor;
}
__name(seek, "seek");
var isBlank = /* @__PURE__ */ __name((char) => char === " " || char === "	" || char === "\n" || char === "\r", "isBlank");
var escapes = Object.fromEntries([
  "0\0",
  "a\x07",
  "b\b",
  "t	",
  "		",
  "n\n",
  "v\v",
  "f\f",
  "r\r",
  "e\x1B",
  "  ",
  '""',
  "//",
  "\\\\",
  "N",
  "_ ",
  "L\u2028",
  "P\u2029"
].map(([key, value]) => [key, value]));
var hexLengths = { x: 2, u: 4, U: 8 };
function scanScalar(content, node) {
  const [start, end] = node.range;
  const units = [];
  let index = start;
  let stop = end;
  if (node.type === Scalar.BLOCK_LITERAL || node.type === Scalar.BLOCK_FOLDED) {
    index = content.indexOf("\n", start);
    if (index === -1) return units;
  } else if (node.type === Scalar.QUOTE_DOUBLE || node.type === Scalar.QUOTE_SINGLE) {
    index += 1;
    stop -= 1;
  }
  while (index < stop) {
    const char = content[index];
    if (node.type === Scalar.QUOTE_DOUBLE && char === "\\") {
      const next = content[index + 1];
      const length = hexLengths[next];
      let decoded = "";
      if (length) {
        decoded = String.fromCodePoint(parseInt(content.slice(index + 2, index + 2 + length), 16));
      } else if (next in escapes) {
        decoded = escapes[next];
      }
      for (const unit of decoded.split("")) {
        if (!isBlank(unit)) units.push(index);
      }
      index += 2 + (length ?? 0);
    } else if (node.type === Scalar.QUOTE_SINGLE && char === "'" && content[index + 1] === "'") {
      units.push(index);
      index += 2;
    } else {
      if (!isBlank(char)) units.push(index);
      index += 1;
    }
  }
  return units;
}
__name(scanScalar, "scanScalar");
function seekExpr(content, document, path, expr, offset) {
  const { complete, ...rest } = walk(document, path);
  let { node } = rest;
  if (complete && isMap(node)) {
    const pair = node.items.find((pair2) => isScalar(pair2.key) && pair2.key.value === "__jsExpr");
    if (isScalar(pair?.value)) node = pair.value;
  }
  if (!complete || !isScalar(node) || !node.range) return;
  const value = isJsExpr(node.value) ? node.value.__jsExpr : node.value;
  if (value !== expr) return;
  let rank = 0;
  let total = 0;
  for (let index = 0; index < value.length; index++) {
    if (isBlank(value[index])) continue;
    if (index < offset) rank += 1;
    total += 1;
  }
  const units = scanScalar(content, node);
  if (units.length !== total || rank >= total) return node.range[0];
  return units[rank];
}
__name(seekExpr, "seekExpr");

// src/index.ts
var types = {
  ".json": "application/json",
  ".yaml": "application/yaml",
  ".yml": "application/yaml"
};
var jsonPosition = /\s+at position (\d+)(?: \(line \d+ column \d+\))?$/;
var ConfigFileError = class extends Error {
  constructor(stage, path, cause, issues = []) {
    super([`failed to ${stage} config file ${path}`, ...issues.map(({ message, location }) => {
      if (!location) return `  - ${message}`;
      return `  - ${message} (at ${location.filename}:${location.line}:${location.column})`;
    })].join("\n"), { cause });
    this.stage = stage;
    this.issues = issues;
  }
  stage;
  issues;
  static {
    __name(this, "ConfigFileError");
  }
};
Object.defineProperty(ConfigFileError.prototype, "name", {
  value: "ConfigFileError",
  writable: true,
  configurable: true
});
var StaleWriteError = class extends Error {
  static {
    __name(this, "StaleWriteError");
  }
};
Object.defineProperty(StaleWriteError.prototype, "name", {
  value: "StaleWriteError",
  writable: true,
  configurable: true
});
function isNotFound(error) {
  return error instanceof FsError && error.code === "NotFound";
}
__name(isNotFound, "isNotFound");
var RENAME_RETRIES = 10;
var RENAME_BACKOFF = 20;
function isTransientRenameError(error) {
  return error instanceof FsError && error.code === "Busy";
}
__name(isTransientRenameError, "isTransientRenameError");
function isObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
__name(isObject, "isObject");
function findInvalidEntries(entries, prefix = []) {
  return entries.flatMap((options, index) => {
    if (!isObject(options)) return [[...prefix, index]];
    const list = members(options);
    return list ? findInvalidEntries(list, [...prefix, index, "config"]) : [];
  });
}
__name(findInvalidEntries, "findInvalidEntries");
function validateTree(tree, prefix = [], seen = /* @__PURE__ */ new Set()) {
  const issues = [];
  const walk2 = /* @__PURE__ */ __name((list, prefix2) => list.forEach((options, index) => {
    const path = [...prefix2, index];
    for (const issue of validateSpecConfig(options)) {
      if (issue.path?.[0] === "id") continue;
      issues.push({ message: issue.message, path: [...path, ...issue.path ?? []] });
    }
    if (!isObject(options)) return;
    if (typeof options.id !== "string" || !options.id) {
      issues.push({ message: "id is required", path: [...path, "id"] });
    } else if (seen.has(options.id)) {
      issues.push({ message: `duplicate id "${options.id}"`, path: [...path, "id"], duplicate: options.id });
    } else {
      seen.add(options.id);
    }
    if (options.name !== GROUP_NAME) return;
    const children = members(options);
    if (!children) {
      issues.push({ message: "config of a group must be a !!raw array", path: [...path, "config"] });
    } else {
      walk2(children, [...path, "config"]);
    }
  }), "walk");
  walk2(tree, prefix);
  return issues;
}
__name(validateTree, "validateTree");
function validatePatches(patches) {
  if (!Array.isArray(patches)) return [{ message: "patches must be an array", path: [] }];
  const issues = [];
  const seen = /* @__PURE__ */ new Set();
  patches.forEach((patch, index) => {
    if (!isObject(patch)) return issues.push({ message: "patch must be an object", path: [index] });
    if (!("insert" in patch)) return;
    if (!Array.isArray(patch.insert)) return issues.push({ message: "insert must be an array", path: [index, "insert"] });
    issues.push(...validateTree(patch.insert, [index, "insert"], seen));
  });
  return issues;
}
__name(validatePatches, "validatePatches");
function entriesOn(tree, path) {
  const chain = [];
  let list = tree;
  for (let i = 0; list && typeof path[i] === "number" && isObject(list[path[i]]); i += 2) {
    const options = list[path[i]];
    chain.push({ options, end: i + 1 });
    if (path[i + 1] !== "config") break;
    list = members(options);
  }
  return chain;
}
__name(entriesOn, "entriesOn");
function separateMembers(list, seen = /* @__PURE__ */ new Set()) {
  for (const options of list) {
    let children = members(options);
    if (!children) continue;
    if (seen.has(children)) options.config = { __rawValue: children = structuredClone(children) };
    seen.add(children);
    separateMembers(children, seen);
  }
}
__name(separateMembers, "separateMembers");
function valueAt(data, path) {
  let node = data;
  for (const key of path) {
    if (isRawValue4(node) && key !== "__rawValue") node = node.__rawValue;
    node = node?.[key];
  }
  return node;
}
__name(valueAt, "valueAt");
function mergeOptions(options, patch) {
  const result = { ...options };
  for (const [key, value] of Object.entries(patch)) {
    if (value === null || value === void 0) {
      delete result[key];
    } else {
      result[key] = value;
    }
  }
  return result;
}
__name(mergeOptions, "mergeOptions");
var Include = class {
  constructor(ctx, config) {
    this.config = config;
    this.url = ctx.std.fs.resolve(config.path);
    this.filename = this.url.protocol === "file:" ? fileURLToPath(this.url) : this.url.href;
    const ext = extname(this.url.pathname);
    if (!types[ext]) throw new Error(`extension "${ext}" not supported`);
    this.type = types[ext];
    ctx[Spec.hostKey] = this;
    this.ctx = ctx.intercept("std:fs", { baseUrl: new URL(".", this.url).href });
    ctx.fiber.on("update", (config2, next) => {
      if (config2.path !== this.config.path || !config2.watch !== !this.config.watch) return next();
      this.config = config2;
      const patches = config2.patches ?? [];
      if (!deepEqual2(patches, this._applied?.patches ?? [])) this._scheduleApply(patches);
    });
    if (config.watch) {
      ctx.std.fs.watch(this.url).on("change", () => this.refresh());
    }
  }
  config;
  static {
    __name(this, "Include");
  }
  /** Services required by `Include`. */
  static inject = ["std:fs"];
  /** The host context, whose `std:fs` resolves against the directory of the file. */
  ctx;
  /** Resolved URL of the included configuration file. */
  url;
  filename;
  type;
  /** The last file state we read or wrote. */
  cache;
  /** Changes that have not reached the file yet. */
  journal = /* @__PURE__ */ new Map();
  /** Changes that are being written; merged into `cache` on success, and back into `journal` on failure. */
  _writing;
  /** The last accepted effective tree, with its owner index and the patches it is built from. */
  _applied;
  dirtyRead = false;
  dirtyWrite = false;
  _draining;
  _seq = 0;
  /** `stop()` has begun, and the root group is not reconciled anymore. */
  _disposed = false;
  _rootFiber;
  /** Incremented on each update of the root group. */
  _revision = 0;
  /** The live declarations: id → the current `Spec` of the id. */
  _specs = /* @__PURE__ */ new Map();
  /** The unloading of the dying declarations, removed once settled. */
  _dying = /* @__PURE__ */ new Set();
  get _logger() {
    return this.ctx[Context.root].get("std:logger")?.("spec");
  }
  warn = /* @__PURE__ */ __name((format, ...args) => {
    this._logger?.warn(format, ...args);
  }, "warn");
  async *[Service.init]() {
    const issues = this._checkPatches(this.config.patches ?? []);
    if (issues.length) throw new ConfigFileError("validate", this.filename, void 0, issues);
    await this._readInitial();
    if (this.dirtyRead) this._drain();
    const fiber = this.ctx[Context.components].use(Group, [], {
      getStack: this.ctx.fiber.options.getStack
    }).ctx.fiber;
    this.ctx.fiber.leak(fiber.dispose);
    this._rootFiber = fiber;
    this._scheduleApply();
    yield () => this.stop();
  }
  async stop() {
    this._disposed = true;
    if (this.journal.size) {
      this.dirtyWrite = true;
      this._drain();
    }
    await this.flush();
    await this._rootFiber?.dispose();
  }
  /**
   * Wait until the running read and write loop has finished. After a failed
   * read, the loop stops with any pending write retained for the next trigger.
   */
  async flush() {
    while (this._draining) await this._draining;
  }
  /**
   * Re-read the file, reconcile the tree with it, and wait for the read and write loop to finish.
   * @experimental
   */
  refresh() {
    this.dirtyRead = true;
    if (this.cache) this._drain();
    return this.flush();
  }
  /** @experimental */
  locate(spec, path, offset) {
    const id = spec.config.id;
    if (!id || this._specs.get(id) !== spec || !this.cache || !this._applied) return;
    for (const journal of [this._writing, this.journal]) {
      const record = journal?.get(id);
      if (record?.kind === "remove") return;
      if (path.length && record && String(path[0]) in record.changes) return;
    }
    const route = this._route(id, path, this.cache.data, this._applied.patches, this._applied.index);
    return route && this._at(route, this.cache, offset);
  }
  /** @experimental */
  report(type, fiber, spec) {
    if (!this.config.logger || spec.config.name === GROUP_NAME) return;
    this._logger?.info("%s component %C", type, spec.config.name);
  }
  /** @experimental */
  commit(spec, patch) {
    const id = spec.config.id;
    if (!id || this._specs.get(id) !== spec) return;
    const flat = this._flatten().get(id);
    if (!flat) return;
    merge(this.journal, id, { kind: "upsert", created: false, parent: void 0, position: flat.position, changes: patch });
    this._commit();
  }
  /** @experimental */
  attach(spec) {
    const id = spec.config.id;
    if (id && this._owns(spec)) this._specs.set(id, spec);
  }
  /** @experimental */
  detach(spec, task) {
    const id = spec.config.id;
    if (id && this._specs.get(id) === spec) this._specs.delete(id);
    this._dying.add(task);
    task.then(() => this._dying.delete(task));
  }
  /**
   * Wait until the read and write loop has finished, the root group has no
   * pending update, the dying declarations have unloaded, and every current
   * declaration has settled in the last round in which the tree did not
   * change. Rejects with the failures of the current declarations.
   */
  async settle() {
    while (true) {
      await this.flush();
      const root = this._rootFiber;
      if (root?.inertia) {
        await root.inertia;
        continue;
      }
      if (this._dying.size) {
        await Promise.allSettled(this._dying);
        continue;
      }
      const revision = this._revision;
      const specs = [...this._specs.values()];
      const results = await Promise.allSettled(specs);
      if (this._draining || root?.inertia || this._dying.size || this._revision !== revision) continue;
      const current = [...this._specs.values()];
      if (current.length !== specs.length || current.some((spec) => !specs.includes(spec) || spec.inertia)) continue;
      const errors = results.flatMap((result) => result.status === "rejected" ? [result.reason] : []);
      if (errors.length) throw new AggregateError(errors, `${errors.length} of ${specs.length} specs failed`);
      return;
    }
  }
  /** Return the live `Spec` instance with the given declaration `id`, if present. */
  resolve(id) {
    return this._specs.get(id);
  }
  /**
   * Add a new declaration to the configuration, reconcile the runtime tree and
   * schedule a file write, returning its assigned `id`.
   */
  create(config, parent = null, position = Infinity) {
    const id = config.id ?? this._generateId();
    const options = { ...config, id };
    this._validate(options, parent, true);
    merge(this.journal, id, { kind: "upsert", created: true, parent, position, changes: omit(options, ["id"]) });
    this._commit();
    return id;
  }
  /**
   * Patch an existing declaration by `id` (optionally moving it to `parent` at
   * `position`), reconcile the runtime tree and schedule a file write.
   */
  update(id, patch, parent, position = Infinity) {
    const flat = this._flatten().get(id);
    if (!flat) throw new Error(`cannot resolve declaration ${id}`);
    const options = mergeOptions(flat.options, patch);
    this._validate(options, parent === void 0 ? flat.parent : parent, false);
    merge(this.journal, id, {
      kind: "upsert",
      created: false,
      parent,
      position: parent === void 0 ? flat.position : position,
      changes: diffOptions(flat.options, options)
    });
    this._commit();
  }
  /** Remove the declaration with the given `id`, reconcile the runtime tree and schedule a file write. */
  remove(id) {
    if (!this._flatten().has(id)) throw new Error(`cannot resolve declaration ${id}`);
    merge(this.journal, id, { kind: "remove" });
    this._commit();
  }
  _commit() {
    this._scheduleApply();
    this.dirtyWrite = true;
    this._drain();
  }
  _flatten() {
    return flatten(this._applied?.tree ?? []);
  }
  _generateId() {
    const flat = this._flatten();
    let id;
    do {
      id = Math.floor(Math.random() * 2 ** 32).toString(16).padStart(8, "0");
    } while (flat.has(id) || this.journal.has(id));
    return id;
  }
  _validate(options, parent, created) {
    const flat = this._flatten();
    const issues = validateTree([options]).map(({ message, path }) => ({ message, path: path.slice(1) }));
    if (!issues.length) {
      for (const id of flatten([options]).keys()) {
        const existing = flat.get(id);
        if (!existing) continue;
        if (!created && (id === options.id || this._isWithin(flat, id, options.id))) continue;
        issues.push({ message: `duplicate id "${id}"`, path: [...findEntry([options], id).slice(1), "id"] });
      }
    }
    if (issues.length) throw new ValidationError(issues);
    if (parent === null) return;
    const group = flat.get(parent);
    if (!group || !members(group.options)) throw new Error(`cannot resolve group ${parent}`);
    if (!created && (parent === options.id || this._isWithin(flat, parent, options.id))) {
      throw new Error(`cannot transfer ${options.id} into itself`);
    }
  }
  /** Whether the entry `id` is a member of `ancestor`, directly or not. */
  _isWithin(flat, id, ancestor) {
    for (let parent = flat.get(id)?.parent; parent; parent = flat.get(parent)?.parent) {
      if (parent === ancestor) return true;
    }
    return false;
  }
  /** Whether `spec` is created by the root group, or by the group of a registered group entry. */
  _owns(spec) {
    const parent = spec.ctx.fiber.parent.fiber;
    if (parent === this._rootFiber) return true;
    const group = parent.ctx[Spec.key];
    return !!group && group.config.name === GROUP_NAME && this._specs.get(group.config.id) === group;
  }
  /**
   * Reconcile the root group with the accepted input. With `patches`, try
   * them in place of the accepted patches first, which keeps the accepted
   * input if they are rejected. Returns whether the root group is updated.
   */
  _scheduleApply(patches) {
    if (this._disposed || !this.cache || !this._rootFiber) return false;
    if (patches && this._logIssues(this._checkPatches(patches))) return false;
    const input = patches ?? this._applied?.patches ?? this.config.patches ?? [];
    const { data, index } = applyPatches(this.cache.data, input, this.warn);
    if (this._writing) applyJournal(data, this._writing, void 0, this.warn);
    const tree = applyJournal(data, this.journal, void 0, this.warn);
    if (patches && this._logIssues(this._checkTree(tree, index, "patches", this.cache, input))) return false;
    this._applied = { tree, index, patches: input };
    this._revision++;
    this._rootFiber.update(tree);
    return true;
  }
  /** Check the entry lists of `patches` (3.8, step 1). */
  _checkPatches(patches) {
    return validatePatches(patches).map(({ message, path }) => ({
      message,
      location: this._at({ outer: true, path }, this.cache)
    }));
  }
  /** Check an effective tree whose sources are valid on their own (3.8, step 2). */
  _checkTree(tree, index, newcomer, snapshot, patches) {
    return validateTree(tree).map(({ message, path, duplicate }) => {
      let route;
      if (duplicate) {
        if (newcomer === "file") {
          const prefix = findEntry(snapshot.data, duplicate);
          route = prefix && { outer: false, path: [...prefix, "id"] };
        } else {
          const owner = index.entry(duplicate);
          if (owner.type === "embedded") {
            const prefix = findEntry(embeddedList(patches, owner) ?? [], duplicate);
            route = prefix && { outer: true, path: [owner.index, owner.key, ...prefix, "id"] };
          }
        }
      } else {
        const anchor = entriesOn(tree, path).findLast(({ options }) => typeof options.id === "string" && options.id);
        route = anchor && this._route(anchor.options.id, path.slice(anchor.end), snapshot.data, patches, index);
      }
      return { message, location: route && this._at(route, snapshot) };
    });
  }
  /** Log `issues` and return `true`, or return `false` if there is none. */
  _logIssues(issues) {
    if (!issues.length) return false;
    this.ctx.get("std:logger")?.error(new ConfigFileError("validate", this.filename, void 0, issues));
    return true;
  }
  /** Where the value at `path` of the entry `id` is written. */
  _route(id, path, data, patches, index) {
    const owner = path.length ? index.key(id, String(path[0])) : index.entry(id);
    if (owner.type === "patch") return { outer: true, path: [owner.index, ...path] };
    if (owner.type === "embedded") {
      const prefix2 = findEntry(embeddedList(patches, owner) ?? [], id);
      return prefix2 && { outer: true, path: [owner.index, owner.key, ...prefix2, ...path] };
    }
    const prefix = findEntry(data, id);
    return prefix && { outer: false, path: [...prefix, ...path] };
  }
  /** The location of a route; a route into the outer declaration is located by the outer host. */
  _at(route, snapshot, offset) {
    if (route.outer) {
      const outer = this.ctx[Spec.key];
      return outer?.host.locate?.(outer, ["config", "patches", ...route.path], offset);
    }
    if (!snapshot) return;
    const { document, lines } = snapshot.syntax ??= parseSyntax(snapshot.content);
    if (offset === void 0) {
      const range = seek(document, route.path);
      return range ? this._locate(lines, range[0]) : void 0;
    }
    const expr = valueAt(snapshot.data, route.path);
    if (!isJsExpr2(expr)) return;
    const position = seekExpr(snapshot.content, document, route.path, expr.__jsExpr, offset);
    if (position !== void 0) return this._locate(lines, position);
  }
  _locate(lines, offset) {
    const { line, col } = lines.linePos(offset);
    return { filename: this.filename, line, column: col };
  }
  async _readInitial() {
    try {
      await this._read();
    } catch (error) {
      const cause = error instanceof ConfigFileError && error.stage === "read" ? error.cause : void 0;
      if (!isNotFound(cause)) throw error;
      if (!this.config.initial) throw new Error(`config file not found: ${this.filename}`);
      await this._writeText(this.dump(structuredClone(this.config.initial)));
      await this._read();
    }
  }
  _drain() {
    if (this._draining) return;
    this._draining = this._loop();
  }
  async _loop() {
    await Promise.resolve();
    try {
      while (this.dirtyRead || this.dirtyWrite) {
        if (this.dirtyRead) {
          this.dirtyRead = false;
          try {
            await this._read();
          } catch (error) {
            this.ctx.get("std:logger")?.warn(error);
            if (this.dirtyRead) continue;
            return;
          }
        }
        if (this.dirtyWrite) {
          this.dirtyWrite = false;
          try {
            await this._write();
          } catch (error) {
            this.ctx.get("std:logger")?.error(error);
          }
        }
      }
    } finally {
      this._draining = void 0;
    }
  }
  async _read() {
    let content;
    try {
      content = await this.ctx.std.fs.file(this.url).text();
    } catch (error) {
      throw new ConfigFileError("read", this.filename, error);
    }
    if (content === this.cache?.content) return;
    let data;
    let syntax;
    if (this.type === "application/yaml") {
      syntax = parseSyntax(content);
      const { document, lines } = syntax;
      const errors = [...document.errors, ...document.warnings, ...unresolvedAliases(document)];
      if (errors.length) {
        const issues = errors.map((error) => ({ message: error.message, location: this._locate(lines, error.pos[0]) }));
        throw new ConfigFileError("parse", this.filename, void 0, issues);
      }
      data = document.toJS();
    } else {
      try {
        data = JSON.parse(content);
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw new ConfigFileError("parse", this.filename, error);
        const match = error.message.match(jsonPosition);
        const message = match ? error.message.slice(0, match.index) : error.message;
        const location = this._locate(parseSyntax(content).lines, match ? +match[1] : content.length);
        throw new ConfigFileError("parse", this.filename, void 0, [{ message, location }]);
      }
    }
    const snapshot = { content, data, syntax };
    const fail = /* @__PURE__ */ __name((issues) => new ConfigFileError("validate", this.filename, void 0, issues), "fail");
    if (!Array.isArray(data)) {
      const message = "config file must be a top-level array";
      const range = (snapshot.syntax ??= parseSyntax(content)).document.contents?.range;
      if (!range) throw new ConfigFileError("validate", this.filename, new TypeError(message));
      throw fail([{ message, location: this._locate(snapshot.syntax.lines, range[0]) }]);
    }
    const invalid = findInvalidEntries(data);
    if (invalid.length) {
      throw fail(invalid.map((path) => ({
        message: "entry must be an object",
        location: this._at({ outer: false, path }, snapshot)
      })));
    }
    separateMembers(data);
    const fileIssues = validateTree(data);
    if (fileIssues.length) {
      throw fail(fileIssues.map(({ message, path }) => ({ message, location: this._at({ outer: false, path }, snapshot) })));
    }
    const patches = this._applied?.patches ?? this.config.patches ?? [];
    const { data: tree, index } = applyPatches(data, patches);
    const treeIssues = this._checkTree(tree, index, "file", snapshot, patches);
    if (treeIssues.length) throw fail(treeIssues);
    if (this.cache) {
      const conflicts = reconcile(this.journal, flatten(this.cache.data), flatten(data), (id, key) => index.fileOwned(id, key));
      for (const { id, reason } of conflicts) {
        this.ctx.get("std:logger")?.error("config conflict in %C: entry %C %s; file wins", this.filename, id, reason);
      }
    }
    this.cache = snapshot;
    this._scheduleApply();
    if (this.journal.size) this.dirtyWrite = true;
  }
  async _readText() {
    return this.ctx.std.fs.file(this.url).text().catch((error) => {
      if (isNotFound(error)) return void 0;
      throw error;
    });
  }
  async _write() {
    if (!this.cache || !this.journal.size) return;
    const current = await this._readText();
    if (current === void 0) {
      this.ctx.get("std:logger")?.warn("config file %C is missing, %d pending change(s) kept in memory", this.filename, this.journal.size);
      return;
    }
    if (current !== this.cache.content) {
      this.dirtyRead = true;
      this.dirtyWrite = true;
      return;
    }
    const batch = this._writing = this.journal;
    this.journal = /* @__PURE__ */ new Map();
    const restore = /* @__PURE__ */ __name(() => {
      for (const [id, record] of this.journal) merge(batch, id, record);
      this.journal = batch;
      this._writing = void 0;
    }, "restore");
    const before = this.cache.data;
    const data = structuredClone(before);
    const base = this._applied?.patches ?? this.config.patches ?? [];
    let patches = structuredClone(base);
    const patched = routeJournal(batch, data, patches, this.warn);
    const accept = /* @__PURE__ */ __name(() => {
      this._writing = void 0;
      if (!patched) {
        this._scheduleApply();
        return;
      }
      const accepted = this._applied?.patches ?? base;
      if (accepted !== base) {
        patches = structuredClone(accepted);
        const rerouted = structuredClone(before);
        routeJournal(batch, rerouted, patches, this.warn);
        if (!deepEqual2(rerouted, this.cache.data)) {
          const later = this.journal;
          this.journal = new Map(batch);
          for (const [id, record] of later) merge(this.journal, id, record);
          this.dirtyWrite = true;
        }
      }
      if (this._scheduleApply(patches)) this._persistPatches(patches);
    }, "accept");
    if (deepEqual2(data, this.cache.data)) return accept();
    const text = this.dump(data);
    try {
      await this.ctx.std.fs.access(this.url, "write");
    } catch {
      restore();
      this.ctx.get("std:logger")?.warn("config file %C is read-only, %d pending change(s) kept in memory", this.filename, this.journal.size);
      return;
    }
    try {
      await this._writeText(text, this.cache.content);
    } catch (error) {
      restore();
      if (error instanceof StaleWriteError) {
        this.dirtyRead = true;
        this.dirtyWrite = true;
        return;
      }
      this.ctx.get("std:logger")?.warn("failed to write config file %C, %d pending change(s) kept in memory", this.filename, this.journal.size);
      throw error;
    }
    this.cache = { content: text, data };
    accept();
  }
  /** Persist the patches through the outer declaration, keeping the `RawValue` wrapper of `patches`. */
  _persistPatches(patches) {
    const fiber = this.ctx.fiber;
    const raw = fiber.config;
    fiber.update({ ...raw, patches: isRawValue4(raw?.patches) ? { __rawValue: patches } : patches });
  }
  /**
   * Write through a temp file and a rename, so that no reader ever sees a
   * truncated file. When `expected` is given, the rename (and every retry of
   * it) only goes ahead while the file still holds that content.
   */
  async _writeText(text, expected) {
    const name = this.ctx.std.fs.file(this.url).name;
    const tmp = new URL(`.${encodeURIComponent(name)}.${process.pid}.${this._seq++}.tmp`, this.url);
    try {
      await this.ctx.std.fs.file(tmp).write(text);
      for (let attempt = 0; ; attempt++) {
        if (expected !== void 0 && await this._readText() !== expected) throw new StaleWriteError();
        try {
          await this.ctx.std.fs.rename(tmp, this.url);
          return;
        } catch (error) {
          if (attempt >= RENAME_RETRIES || !isTransientRenameError(error)) throw error;
        }
        await sleep(RENAME_BACKOFF * (attempt + 1));
      }
    } catch (error) {
      await this.ctx.std.fs.remove(tmp, { force: true }).catch(() => {
      });
      throw error;
    }
  }
  dump(data) {
    return this.type === "application/yaml" ? dumpYaml(data) : JSON.stringify(data, null, 2);
  }
};
var index_default = Include;
export {
  ConfigFileError,
  Include,
  index_default as default
};
