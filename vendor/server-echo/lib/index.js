// src/index.ts
import { Component } from "cordis";
import z from "schemastery";
var Config = z.object({});
var Echo = Component.define({
  name: "server:echo",
  inject: ["std:server"],
  Config,
  apply(ctx) {
    ctx.std.server.post("", async (req, res) => {
      const type = req.headers.get("content-type");
      if (type) res.headers.set("content-type", type);
      res.body = req.body;
    });
    ctx.std.server.ws("", async (req, accept) => {
      const ws = await accept();
      ws.on("message", (data, binary) => {
        ws.send(data, { binary });
      });
    });
  }
});
var index_default = Echo;
export {
  index_default as default
};
