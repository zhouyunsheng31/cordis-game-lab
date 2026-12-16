var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.ts
import { inspect } from "node:util";
import supportsColor from "supports-color";

// src/shared.ts
import { Logger } from "@cordisjs/logger";
import { Time } from "cosmokit";
import z from "schemastery";
var ConsoleExporter = class {
  /** Component name. */
  static name = "logger-console";
  /** Services required by `ConsoleExporter`. */
  static inject = ["std:logger"];
  /** Configuration schema for `ConsoleExporter`. */
  static Config = z.object({
    colors: z.union([z.const(false), z.number()]).description("The color support level: `false` or `0` for no colors, `1` for 16 colors, and `2` or `3` for 256 colors with text decorations."),
    maxLength: z.number().description("The maximum length of a line, beyond which the line is truncated. Defaults to 10240."),
    levels: z.dict(z.number()).description("The maximum levels of the messages to print, keyed by logger name. The `default` key applies to the loggers that are not listed."),
    showDiff: z.boolean().default(false).description("Append the time elapsed since the previous message."),
    showTime: z.string().default("yyyy-MM-dd hh:mm:ss ").description("The template of the timestamp prefixed to each message. An empty string omits the timestamp."),
    label: z.object({
      width: z.number().description("The width to which logger names are padded."),
      margin: z.number().description("The number of spaces that separate the type prefix, the logger name and the message. Defaults to 1."),
      align: z.union(["left", "right"]).description("The alignment of logger names within `width`.")
    }).description("The layout of logger names.")
  });
  colors;
  maxLength;
  levels;
  /** Whether to append the time elapsed since the previous message. */
  showDiff;
  /** Timestamp format template prefixed to each message. */
  showTime;
  /** Layout options for logger name labels. */
  label;
  timestamp;
  formatters = {};
  constructor(ctx, config = {}) {
    Object.assign(this, this.getDefaults(), config);
    this.timestamp = Date.now();
    ctx["std:logger"].exporter(this);
  }
  /** Return default exporter options merged before applying user `config`. */
  getDefaults() {
    return {
      colors: false,
      showTime: "yyyy-MM-dd hh:mm:ss ",
      showDiff: false
    };
  }
  export(message) {
    console.log(this.render(message));
  }
  /** Format a log `message` into a single console output string. */
  render(message) {
    const prefix = `[${message.type[0].toUpperCase()}]`;
    const space = " ".repeat(this.label?.margin ?? 1);
    let indent = 3 + space.length, output = "";
    if (this.showTime) {
      indent += this.showTime.length;
      output += Logger.color(this, 8, Time.template(this.showTime));
    }
    const code = Logger.code(message.name, this.colors);
    const label = Logger.color(this, code, message.name, ";1");
    const padLength = (this.label?.width ?? 0) + label.length - message.name.length;
    if (this.label?.align === "right") {
      output += label.padStart(padLength) + space + prefix + space;
      indent += (this.label.width ?? 0) + space.length;
    } else {
      output += prefix + space + label.padEnd(padLength) + space;
    }
    output += Logger.format(this, message).replace(/\n/g, "\n" + " ".repeat(indent));
    if (this.showDiff && this.timestamp) {
      const diff = message.ts - this.timestamp;
      output += Logger.color(this, code, " +" + Time.format(diff));
    }
    this.timestamp = message.ts;
    return output;
  }
};

// src/index.ts
var inspectFormatter = /* @__PURE__ */ __name((value, target) => {
  return inspect(value, { colors: !!target.colors, depth: Infinity, compact: true, breakLength: Infinity });
}, "inspectFormatter");
var ConsoleExporter2 = class extends ConsoleExporter {
  static {
    __name(this, "ConsoleExporter");
  }
  formatters = {
    o: inspectFormatter,
    O: inspectFormatter
  };
  getDefaults() {
    return {
      ...super.getDefaults(),
      colors: supportsColor.stdout ? supportsColor.stdout.level : 0
    };
  }
};
var index_default = ConsoleExporter2;
export {
  ConsoleExporter2 as ConsoleExporter,
  index_default as default
};
