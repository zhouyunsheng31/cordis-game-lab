var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/worker/index.ts
import { Context } from "cordis";
import { noop } from "cosmokit";
import Fs from "@cordisjs/fs";
import NodeFs from "@cordisjs/fs-node";
import Include from "@cordisjs/include";
import Logger from "@cordisjs/logger";
import { Spec } from "@cordisjs/spec";

// src/worker/daemon.ts
import { Component } from "cordis";
var closedErrors = ["EPIPE", "ECONNRESET", "ERR_IPC_CHANNEL_CLOSED"];
var daemon_default = Component.define({
  name: "daemon",
  *apply(ctx, config = {}) {
    let exiting = false;
    function send(message) {
      process.send?.(message, (error) => {
        if (!error || closedErrors.includes(error.code)) return;
        ctx.get("std:logger")?.warn(error);
      });
    }
    __name(send, "send");
    function exit(signal, reason) {
      if (exiting) return;
      exiting = true;
      setTimeout(() => process.exit(1), config.exitTimeout ?? 1e4).unref();
      ctx.get("std:logger")?.info(reason);
      ctx.emitAsync("exit", signal).finally(() => process.exit());
    }
    __name(exit, "exit");
    function handleSignal(signal) {
      process.stderr.write("\x1B[2K\r");
      send({ type: "exit" });
      exit(signal, `terminated by ${signal}`);
    }
    __name(handleSignal, "handleSignal");
    function handleDisconnect() {
      exit("SIGHUP", "parent process disconnected");
    }
    __name(handleDisconnect, "handleDisconnect");
    process.on("SIGINT", handleSignal);
    yield () => process.off("SIGINT", handleSignal);
    process.on("SIGTERM", handleSignal);
    yield () => process.off("SIGTERM", handleSignal);
    process.on("disconnect", handleDisconnect);
    yield () => process.off("disconnect", handleDisconnect);
    if (process.send && !process.connected) {
      handleDisconnect();
      return;
    }
    send({ type: "start", body: config });
    if (config.heartbeatInterval) {
      const timer = setInterval(() => {
        send({ type: "heartbeat" });
      }, config.heartbeatInterval);
      yield () => clearInterval(timer);
    }
  }
});

// src/worker/index.ts
async function start(config) {
  const ctx = new Context();
  await ctx.use(Logger);
  process.stdout.on("error", noop);
  process.stderr.on("error", noop);
  process.on("uncaughtException", (error) => {
    ctx.get("std:logger")?.error(error);
    process.exitCode = 1;
  });
  process.on("unhandledRejection", (error) => {
    ctx.get("std:logger")?.warn(error);
  });
  await ctx.use(Fs, { baseUrl: config.baseUrl });
  await ctx.use(NodeFs);
  if (config.prelude?.length) {
    const hosted = ctx.extend({ [Spec.hostKey]: { ctx } });
    for (const item of config.prelude) {
      await hosted.use(Spec, item);
    }
  }
  await ctx.use(Include, {
    path: config.path,
    logger: true
  });
  if (config.daemon.enabled) {
    await ctx.use(daemon_default, config.daemon);
  }
}
__name(start, "start");
export {
  start
};
