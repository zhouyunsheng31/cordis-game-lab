var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.ts
import { fork } from "node:child_process";
import { extname, resolve } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { Component } from "cordis";
import kleur from "kleur";
var CliCordis = Component.define({
  name: "cli-cordis",
  inject: ["std:cli", "std:fs"],
  apply(ctx, config) {
    ctx.std.cli.command("", "Meta-framework of spatiotemporal composability").option("-v, --version", "Show version").action(({ options }) => {
      if (options.version) {
        const require2 = createRequire(import.meta.url);
        const { version } = require2("cordis/package.json");
        return `cordis ${version}`;
      }
    });
    ctx.std.cli.command("run [url]", "Start a Cordis application").option("-d, --daemon", "Run as daemon", { default: config.daemon.enabled }).action(async ({ args, options }) => {
      const workerConfig = { ...config };
      workerConfig.baseUrl ??= ctx.std.fs.baseUrl?.href;
      if (args[0]) {
        workerConfig.path = args[0];
      }
      if (options.daemon) {
        createWorker(workerConfig);
      } else {
        const { start } = await import("./worker/index.js");
        await start(workerConfig);
      }
    });
  }
});
var index_default = CliCordis;
var child;
function createWorker(config) {
  let timer;
  let started = false;
  let exiting = false;
  process.env.CORDIS_SHARED = JSON.stringify({
    startTime: Date.now()
  });
  const filename = fileURLToPath(import.meta.url);
  child = fork(resolve(filename, `../worker/main${extname(filename)}`), [], {
    execArgv: [
      ...process.execArgv,
      ...config.execArgv || [],
      "--expose-internals"
    ],
    env: {
      ...process.env,
      CORDIS_LOADER_OPTIONS: JSON.stringify(config)
    }
  });
  child.on("message", (message) => {
    if (message.type === "start") {
      started = true;
      timer = config.daemon?.heartbeatTimeout && setTimeout(() => {
        console.log(kleur.red("daemon: heartbeat timeout"));
        child.kill("SIGKILL");
      }, config.daemon?.heartbeatTimeout);
    } else if (message.type === "shared") {
      process.env.CORDIS_SHARED = message.body;
    } else if (message.type === "heartbeat") {
      if (timer) timer.refresh();
    } else if (message.type === "exit") {
      exiting = true;
    }
  });
  const signals = [
    "SIGABRT",
    "SIGBREAK",
    "SIGBUS",
    "SIGFPE",
    "SIGHUP",
    "SIGILL",
    "SIGINT",
    "SIGKILL",
    "SIGSEGV",
    "SIGSTOP",
    "SIGTERM"
  ];
  function shouldExit(code, signal) {
    if (!started) return true;
    if (exiting) return true;
    if (code === 0) return true;
    if (signals.includes(signal)) return true;
    if (code === 51) return false;
    if (code === 52) return true;
    return !config.daemon?.autoRestart;
  }
  __name(shouldExit, "shouldExit");
  child.on("exit", (code, signal) => {
    if (shouldExit(code, signal)) {
      process.exit(code);
    }
    createWorker(config);
  });
}
__name(createWorker, "createWorker");
export {
  index_default as default
};
