var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.ts
import { Context } from "cordis";
import { deepEqual } from "cosmokit";
import { isRawValue, Spec, validateSpecConfig } from "@cordisjs/spec";
function validateGroupConfig(value) {
  if (!Array.isArray(value)) return [{ message: "group config must be an array", path: [] }];
  const issues = [];
  const counts = /* @__PURE__ */ new Map();
  for (const decl of value) counts.set(decl?.id, (counts.get(decl?.id) ?? 0) + 1);
  for (let index = 0; index < value.length; index++) {
    const decl = value[index];
    for (const { message, path } of validateSpecConfig(decl)) {
      issues.push({ message, path: [index, ...path ?? []] });
    }
    if (!decl || typeof decl !== "object") continue;
    if (decl.id === void 0 || decl.id === null) {
      issues.push({ message: "id is required", path: [index, "id"] });
    } else if (typeof decl.id === "string" && counts.get(decl.id) > 1) {
      issues.push({ message: `duplicate id ${decl.id}`, path: [index, "id"] });
    }
  }
  return issues;
}
__name(validateGroupConfig, "validateGroupConfig");
var Group = class _Group {
  constructor(ctx, config) {
    this.ctx = ctx;
    this.config = config;
    if (!ctx[Spec.hostKey]) throw new TypeError("spec host is not available on the context");
    ctx[_Group.key] = this;
    ctx.effect(() => async () => {
      if (ctx[_Group.key] === this) delete ctx[_Group.key];
      await Promise.allSettled(this._dying);
    }, "group");
    this.config = [];
    ctx.fiber.on("update", (next) => {
      this._update(next);
    });
    this._update(config);
  }
  ctx;
  config;
  static {
    __name(this, "Group");
  }
  /** @internal */
  static key = /* @__PURE__ */ Symbol.for("cordis.group");
  /** {@link https://standardschema.dev/ | Standard Schema} validator for a group's `SpecConfig[]` declarations. */
  static Config = {
    "~standard": {
      version: 1,
      vendor: "cordis",
      validate(value) {
        const issues = validateGroupConfig(value);
        return issues.length ? { issues } : { value };
      }
    }
  };
  /** The spec fiber of each child, by `id`. */
  _children = /* @__PURE__ */ new Map();
  /** The unloading of the spec fibers of the removed children. */
  _dying = /* @__PURE__ */ new Set();
  /** Incremented on every reconciliation and write-back. */
  _revision = 0;
  _update(next) {
    const prev = new Map(this.config.map((decl) => [decl.id, decl]));
    this.config = next;
    this._revision++;
    const ids = /* @__PURE__ */ new Set();
    for (const decl of next) {
      ids.add(decl.id);
      const fiber = this._children.get(decl.id);
      if (!fiber) {
        this._children.set(decl.id, this._create(decl));
      } else if (!deepEqual(prev.get(decl.id), decl)) {
        fiber.update(decl);
      }
    }
    for (const [id, fiber] of this._children) {
      if (ids.has(id)) continue;
      this._children.delete(id);
      fiber.dispose();
      const task = fiber.then();
      const remove = /* @__PURE__ */ __name(() => this._dying.delete(task), "remove");
      this._dying.add(task);
      task.then(remove, remove);
    }
  }
  _create(decl) {
    const group = this;
    const id = decl.id;
    return this.ctx[Context.components].use(Spec, decl, {
      getStack: this.ctx.fiber.options.getStack,
      commit(next) {
        if (group._children.get(id) !== this) return;
        if (group.config.find((item) => item.id === id) === next) return;
        group.config = group.config.map((item) => item.id === id ? next : item);
        group._revision++;
        const fiber = group.ctx.fiber;
        fiber.config = isRawValue(fiber.config) ? { __rawValue: group.config } : group.config;
      }
    });
  }
  /**
   * Wait until the group has realized its current declarations and every child has settled.
   * Rejects with an `AggregateError` of the failures of the children.
   */
  async settle() {
    while (true) {
      const fiber = this.ctx.fiber;
      if (fiber.inertia) {
        await fiber.inertia;
        continue;
      }
      if (this._dying.size) {
        await Promise.allSettled(this._dying);
        continue;
      }
      const revision = this._revision;
      const children = [...this._children.values()];
      const results = await Promise.allSettled(children);
      if (fiber.inertia || this._revision !== revision) continue;
      const errors = results.flatMap((result) => result.status === "rejected" ? [result.reason] : []);
      if (errors.length) throw new AggregateError(errors, `${errors.length} of ${children.length} specs failed`);
      return;
    }
  }
};
var index_default = Group;
export {
  Group,
  index_default as default
};
