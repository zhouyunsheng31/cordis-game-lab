// src/index.ts
import { Component } from "cordis";
import { parse } from "dotenv";
import { expand } from "dotenv-expand";
import { FsError } from "@cordisjs/fs";
import z from "schemastery";
var Config = z.object({
  populate: z.boolean().default(false).description("Also assign the variables of the env files to `process.env` while the component is active.")
});
var Env = Component.define({
  name: "env",
  inject: ["std:fs"],
  Config,
  async apply(ctx, config = {}) {
    const mode = process.env.NODE_ENV ?? "development";
    const files = [
      "./.env",
      "./.env.local",
      `./.env.${mode}`,
      `./.env.${mode}.local`
    ];
    const contents = await Promise.all(files.map(async (file) => {
      try {
        return await ctx.std.fs.file(file).text();
      } catch (error) {
        if (error instanceof FsError && error.code === "NotFound") return;
        throw error;
      }
    }));
    const merged = {};
    for (const content of contents) {
      if (content !== void 0) Object.assign(merged, parse(content));
    }
    const env = { ...process.env };
    expand({ parsed: merged, processEnv: env });
    Object.assign(env, process.env);
    if (config.populate) {
      ctx.effect(() => {
        const previous = /* @__PURE__ */ new Map();
        for (const key of Object.keys(merged)) {
          if (process.env[key] === env[key]) continue;
          previous.set(key, process.env[key]);
          process.env[key] = env[key];
        }
        return () => {
          for (const [key, value] of previous) {
            if (process.env[key] !== env[key]) continue;
            if (value === void 0) {
              delete process.env[key];
            } else {
              process.env[key] = value;
            }
          }
        };
      }, "env.populate");
    }
    ctx.provide("std:env", Object.freeze(env));
  }
});
var index_default = Env;
export {
  index_default as default
};
