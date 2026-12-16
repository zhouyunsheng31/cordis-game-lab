var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.ts
import { DisposableList as DisposableList2, Service as Service2 } from "cordis";
import { hyphenate, Time } from "cosmokit";

// src/command.ts
import { DisposableList, Service } from "cordis";
import { camelize, defineProperty } from "cosmokit";
var CliSyntaxError = class extends Error {
  static {
    __name(this, "CliSyntaxError");
  }
  /** Name of the command being parsed or resolved when the error occurred. */
  command = "";
};
Object.defineProperty(CliSyntaxError.prototype, "name", {
  value: "CliSyntaxError",
  writable: true,
  configurable: true
});
var Command = class {
  constructor(ctx, name, source, desc, config) {
    this.ctx = ctx;
    this.config = config;
    defineProperty(this, Service.tracker, {
      property: "ctx"
    });
    this.description = desc;
    const self = this;
    this.dispose = ctx.effect(function* () {
      yield ctx.std.cli["_commands"].push(self);
      self._aliases[name] = {};
      ctx.std.cli["_aliases"][name] = self;
      yield () => {
        for (const name2 in self._aliases) {
          delete ctx.std.cli["_aliases"][name2];
        }
      };
    });
  }
  ctx;
  config;
  static {
    __name(this, "Command");
  }
  _arguments = [];
  _optionList = new DisposableList();
  _optionDict = /* @__PURE__ */ Object.create(null);
  _aliases = /* @__PURE__ */ Object.create(null);
  _action;
  /** Human-readable summary displayed in help output. */
  description;
  /** Remove this command and its aliases from the CLI service. */
  dispose;
  *[Service.init]() {
    yield this.ctx.std.cli["_commands"].push(this);
  }
  /** Register an alias for this command with optional preset arguments and options. */
  alias(name, alias) {
    const self = this;
    return this.ctx.effect(function* () {
      self._aliases[name] = alias;
      yield () => delete self._aliases[name];
      if (name.startsWith(".")) return;
      self.ctx.std.cli["_aliases"][name] = self;
      yield () => delete self.ctx.std.cli["_aliases"][name];
    });
  }
  option(source, ...args) {
    const description = typeof args[0] === "string" ? args.shift() : "";
    const { type, ...rest } = args[0] || {};
    let def = source.trimStart();
    let cap;
    const names = [];
    while (cap = /^(-+)([^\s,<\[]+)[,\s]*/.exec(def)) {
      if (cap[2].length > 1 && cap[1] === "-") {
        throw new TypeError("invalid option name");
      }
      def = def.slice(cap.index + cap[0].length);
      names.push(camelize(cap[2]));
    }
    const params = this.ctx.std.cli["parseParams"](def, "option");
    if (params.length > 1) {
      throw new TypeError("option accepts at most one argument");
    }
    const param = params[0];
    if (type) {
      if (!param) {
        throw new TypeError("option with type requires argument");
      }
      Object.assign(param, this.ctx.std.cli["parseType"](type));
    }
    const option = {
      ...rest,
      names,
      source,
      description,
      param
    };
    const conflicts = names.filter((name) => this._optionDict[name]);
    if (conflicts.length) {
      throw new TypeError(`duplicate option: ${conflicts.join(", ")}`);
    }
    const self = this;
    this.ctx.effect(function* () {
      yield self._optionList.push(option);
      for (const name of names) {
        self._optionDict[name] = option;
      }
      yield () => {
        for (const name of names) {
          delete self._optionDict[name];
        }
      };
    });
    return this;
  }
  /**
   * Parse positional arguments and options from `input` against this command's declarations.
   * Throws a `CliSyntaxError` on unknown options or missing/excess arguments.
   */
  parse(input, args = [], options = {}) {
    let variadic;
    let option;
    let names;
    let quotes;
    const _options = /* @__PURE__ */ Object.create(null);
    const isParam = /* @__PURE__ */ __name((content) => {
      return content[0] !== "-" || quotes || +content * 0 === 0 && this.config.unknownNegative !== "option" && !this._optionDict[content.slice(1)];
    }, "isParam");
    while (!input.isEmpty()) {
      const param = this._arguments[args.length] || variadic;
      if (param?.variadic) variadic = param;
      if (param?.greedy) {
        args.push(param.parse(input.drain()));
        break;
      }
      let { content, quotes: quotes2 } = input.next();
      if (isParam(content)) {
        if (!param) throw new CliSyntaxError("too many arguments");
        args.push(param.parse(content));
        continue;
      }
      let i = 0;
      for (; i < content.length; ++i) {
        if (content.charCodeAt(i) !== 45) break;
      }
      let j = i + 1;
      for (; j < content.length; j++) {
        if (content.charCodeAt(j) === 61) break;
      }
      const name = content.slice(i, j);
      names = i > 1 ? [camelize(name)] : name;
      content = content.slice(++j);
      quotes2 = void 0;
      if (!content) {
        option = this._optionDict[names[names.length - 1]];
        if (option) {
          if (option.param?.greedy) {
            content = input.drain();
          } else if (option.param) {
            const token = input.next();
            content = token.content;
            quotes2 = token.quotes;
          }
        } else if (i > 1 && name.startsWith("no-") && (option = this._optionDict[camelize(name.slice(3))])) {
          _options[option.source] = void 0;
          continue;
        } else if (!input.isEmpty() && this.config.unknownOption === "allow") {
          const token = input.next();
          if (isParam(token.content)) {
            content = token.content;
            quotes2 = token.quotes;
          } else {
            input.unshift(token);
          }
        }
      }
      for (let j2 = 0; j2 < names.length; j2++) {
        const name2 = names[j2];
        const option2 = this._optionDict[name2];
        const _content = j2 === names.length - 1 ? content : "";
        if (option2) {
          const value = option2.param ? option2.param.parse(_content) : true;
          if (option2.param?.variadic) {
            (_options[option2.source] ??= []).push(value);
          } else {
            _options[option2.source] = value;
          }
        } else if (this.config.unknownOption === "allow") {
          options[name2] = j2 === names.length - 1 || quotes2 ? _content : true;
        } else {
          throw new CliSyntaxError(`unknown option: "${name2}"`);
        }
      }
    }
    const requiredArgs = this._arguments.filter((arg) => arg.required);
    if (args.length < requiredArgs.length) {
      const extra = requiredArgs.slice(args.length);
      throw new CliSyntaxError(`missing arguments: ${extra.map((arg) => `"${arg.name}"`).join(", ")}`);
    }
    const missing = [];
    for (const option2 of this._optionList) {
      let value = _options[option2.source];
      if (value === void 0 && !(option2.source in _options)) {
        value = option2.default;
      }
      if (value === void 0) {
        if (option2.param?.required) missing.push(option2.source);
        continue;
      }
      for (const name of option2.names) {
        options[name] = value;
      }
    }
    if (missing.length) {
      throw new CliSyntaxError(`missing options: ${missing.map((source) => `"${source}"`).join(", ")}`);
    }
    return { args, options, command: this };
  }
  /** Set the handler invoked when this command executes. */
  action(action) {
    this._action = action;
  }
  /** Invoke this command's action handler with parsed `argv`. */
  async execute(argv) {
    return this._action?.(argv, ...argv.args);
  }
};

// src/parser.ts
var Input;
((Input2) => {
  const LEFT_QUOTES = `"'“‘`;
  const RIGHT_QUOTES = `"'”’`;
  class String {
    static {
      __name(this, "String");
    }
    buffer = [];
    input;
    constructor(input) {
      this.input = input.trimStart();
    }
    isEmpty() {
      return this.input.length === 0 && this.buffer.length === 0;
    }
    drain() {
      const content = this.buffer.map(({ content: content2, quotes }) => {
        return quotes ? `${quotes[0]}${content2}${quotes[1]} ` : content2 + " ";
      }).join("") + this.input;
      this.input = "";
      this.buffer = [];
      return content;
    }
    next() {
      if (this.buffer.length > 0) {
        return this.buffer.pop();
      }
      const quoteIndex = LEFT_QUOTES.indexOf(this.input[0]);
      const rightQuote = RIGHT_QUOTES[quoteIndex];
      const stopReg = new RegExp(rightQuote ? `${rightQuote}([\\s]+|$)|$` : `[\\s]+|$`);
      const capture = stopReg.exec(this.input);
      const content = this.input.slice(rightQuote ? 1 : 0, capture.index);
      this.input = this.input.slice(capture.index + capture[0].length);
      return {
        content,
        quotes: rightQuote ? [LEFT_QUOTES[quoteIndex], capture[0] === rightQuote ? rightQuote : ""] : void 0
      };
    }
    unshift(token) {
      this.buffer.push(token);
    }
  }
  Input2.String = String;
  class Argv {
    constructor(input = process.argv.slice(2)) {
      this.input = input;
    }
    input;
    static {
      __name(this, "Argv");
    }
    buffer = [];
    isEmpty() {
      return this.input.length === 0 && this.buffer.length === 0;
    }
    drain() {
      const input = this.input;
      this.input = [];
      return input.join(" ");
    }
    next() {
      if (this.buffer.length > 0) {
        return this.buffer.pop();
      }
      return {
        content: this.input.shift()
      };
    }
    unshift(token) {
      this.buffer.push(token);
    }
  }
  Input2.Argv = Argv;
})(Input || (Input = {}));

// src/help.ts
import { Component } from "cordis";
import kleur from "kleur";
var help_default = Component.define({
  name: "cli-help",
  inject: ["std:cli"],
  apply(ctx) {
    const cli = ctx.std.cli;
    cli.command("help [command:string]", "Print help for a command").option("-H, --show-hidden").action(({ args, options }) => {
      const showHidden = !!options.showHidden;
      const target = args[0];
      if (!target) return showCommandList(cli, showHidden);
      const parts = args;
      const resolved = resolveCommandName(cli, parts[0], parts.slice(1));
      if (!resolved) return kleur.bold().red("Error:") + ` command "${target}" not found`;
      return showCommandHelp(cli, resolved.command, resolved.name, showHidden);
    });
    ctx.on("cli/execute", (input) => {
      const tokens = [];
      while (!input.isEmpty()) {
        tokens.push(input.next());
      }
      if (tokens.length === 0) {
        const root = cli["_aliases"][""];
        if (root) {
          const subs = getSubcommands(cli, "");
          if (subs.length > 0) {
            const hasRequiredArgs = root["_arguments"].some((a) => a.required);
            if (!hasRequiredArgs) {
              return showCommandHelp(cli, root, "");
            }
          }
        }
        return showCommandList(cli);
      }
      const hasHelp = tokens.some((token) => !token.quotes && (token.content === "-h" || token.content === "--help"));
      if (hasHelp) {
        const nonHelp = tokens.filter((t) => t.content !== "-h" && t.content !== "--help");
        if (nonHelp.length) {
          const resolved = resolveCommandName(
            cli,
            nonHelp[0].content,
            nonHelp.slice(1).map((t) => t.content)
          );
          if (resolved) return showCommandHelp(cli, resolved.command, resolved.name);
        }
        const root = cli["_aliases"][""];
        if (root) return showCommandHelp(cli, root, "");
        return showCommandList(cli);
      }
      for (let i = tokens.length - 1; i >= 0; i--) {
        input.unshift(tokens[i]);
      }
    });
    ctx.on("cli/error", (command, next) => {
      let output = next("");
      const parts = command.split(".");
      const resolved = resolveCommandName(cli, parts[0], parts.slice(1));
      if (resolved) {
        const displayName = getDisplayName(cli, command);
        const optionList = Array.from(resolved.command["_optionList"]).filter((opt) => !opt.hidden);
        const hasOptions = optionList.length > 0;
        const subcommands = getSubcommands(cli, resolved.name);
        const argParts = resolved.command["_arguments"].map(formatArg);
        const usageParts = [kleur.bold().cyan(displayName)];
        if (hasOptions) usageParts.push(kleur.cyan("[OPTIONS]"));
        if (subcommands.length) usageParts.push(kleur.cyan("[COMMAND]"));
        usageParts.push(...argParts);
        output += "\n\n" + kleur.bold().green("Usage:") + " " + usageParts.join(" ");
      }
      output += "\n\nFor more information, try " + kleur.bold().cyan("'--help'") + ".";
      return output;
    });
  }
});
function resolveCommandName(cli, first, rest) {
  let command = cli["_aliases"][first];
  if (!command) return null;
  let name = first;
  for (const part of rest) {
    const sub = cli["_aliases"][`${name}.${part}`];
    if (!sub) break;
    command = sub;
    name = `${name}.${part}`;
  }
  return { command, name };
}
__name(resolveCommandName, "resolveCommandName");
function getSubcommands(cli, parentName, showHidden = false) {
  const subs = [];
  const seen = /* @__PURE__ */ new Set();
  if (parentName === "") {
    for (const cmd of cli["_commands"]) {
      if (seen.has(cmd)) continue;
      const name = Object.keys(cmd["_aliases"])[0];
      if (name === void 0 || name === "") continue;
      if (name.includes(".")) continue;
      if (!showHidden && cmd.config.hidden) continue;
      seen.add(cmd);
      subs.push({ command: cmd, name });
    }
  } else {
    const prefix = parentName + ".";
    for (const cmd of cli["_commands"]) {
      if (seen.has(cmd)) continue;
      const name = Object.keys(cmd["_aliases"])[0];
      if (!name?.startsWith(prefix)) continue;
      const rest = name.slice(prefix.length);
      if (rest.includes(".")) continue;
      if (!showHidden && cmd.config.hidden) continue;
      seen.add(cmd);
      subs.push({ command: cmd, name });
    }
  }
  return subs.sort((a, b) => a.name.localeCompare(b.name));
}
__name(getSubcommands, "getSubcommands");
function showCommandList(cli, showHidden = false) {
  const commands = Array.from(cli["_commands"]).filter((cmd) => {
    const name = Object.keys(cmd["_aliases"])[0] || "";
    if (name.includes(".")) return false;
    if (!showHidden && cmd.config.hidden) return false;
    return Object.keys(cmd["_aliases"]).length > 0;
  }).sort((a, b) => {
    const nameA = Object.keys(a["_aliases"])[0] || "";
    const nameB = Object.keys(b["_aliases"])[0] || "";
    return nameA.localeCompare(nameB);
  });
  const prefix = cli.config.name ? cli.config.name + " " : "";
  const lines = [kleur.bold().green("Usage:") + ` ${prefix}<COMMAND> [OPTIONS]`, ""];
  if (commands.length === 0) {
    lines.push("No commands available.");
    return lines.join("\n");
  }
  lines.push(kleur.bold().green("Commands:"));
  const entries = commands.map((cmd) => {
    const name = Object.keys(cmd["_aliases"])[0] || "";
    return { name, desc: cmd.description };
  });
  const maxLen = Math.max(...entries.map((e) => e.name.length));
  for (const entry of entries) {
    const pad = " ".repeat(Math.max(2, maxLen - entry.name.length + 4));
    const desc = entry.desc ? pad + entry.desc : "";
    lines.push("  " + kleur.bold().cyan(entry.name) + desc);
  }
  lines.push("", "See " + kleur.bold().cyan("'<command> --help'") + " for more information on a specific command.");
  return lines.join("\n");
}
__name(showCommandList, "showCommandList");
function getDisplayName(cli, name) {
  const prefix = cli.config.name || "";
  const commandName = name.replace(/\./g, " ");
  return [prefix, commandName].filter(Boolean).join(" ");
}
__name(getDisplayName, "getDisplayName");
function showCommandHelp(cli, command, name, showHidden = false) {
  const displayName = getDisplayName(cli, name);
  const argParts = command["_arguments"].map(formatArg);
  const optionList = Array.from(command["_optionList"]).filter((opt) => showHidden || !opt.hidden);
  const hasOptions = optionList.length > 0;
  const subcommands = getSubcommands(cli, name, showHidden);
  const lines = [];
  if (command.description) {
    lines.push(command.description, "");
  }
  const usageParts = [];
  if (displayName) usageParts.push(kleur.bold().cyan(displayName));
  if (hasOptions) usageParts.push(kleur.cyan("[OPTIONS]"));
  if (subcommands.length) usageParts.push(kleur.cyan("[COMMAND]"));
  usageParts.push(...argParts);
  lines.push(kleur.bold().green("Usage:") + " " + usageParts.join(" "));
  if (command["_arguments"].length > 0) {
    lines.push("", kleur.bold().green("Arguments:"));
    for (const arg of command["_arguments"]) {
      lines.push("  " + kleur.bold().cyan(formatArg(arg)));
    }
  }
  if (hasOptions) {
    lines.push("", kleur.bold().green("Options:"));
    const maxLen = Math.max(...optionList.map((o) => o.source.length));
    for (const option of optionList) {
      const pad = " ".repeat(Math.max(2, maxLen - option.source.length + 4));
      const desc = option.description ? pad + option.description : "";
      lines.push("  " + kleur.bold().cyan(option.source) + desc);
    }
  }
  if (subcommands.length) {
    lines.push("", kleur.bold().green("Commands:"));
    const stripLen = name ? name.length + 1 : 0;
    const maxLen = Math.max(...subcommands.map((s) => s.name.slice(stripLen).length));
    for (const sub of subcommands) {
      const subName = sub.name.slice(stripLen);
      const pad = " ".repeat(Math.max(2, maxLen - subName.length + 4));
      const desc = sub.command.description ? pad + sub.command.description : "";
      lines.push("  " + kleur.bold().cyan(subName) + desc);
    }
  }
  const aliases = Object.keys(command["_aliases"]).slice(1);
  if (aliases.length > 0) {
    lines.push("", kleur.bold().green("Aliases:") + " " + aliases.join(", "));
  }
  return lines.join("\n");
}
__name(showCommandHelp, "showCommandHelp");
function formatArg(arg) {
  const prefix = arg.variadic ? "..." : "";
  return arg.required ? `<${prefix}${arg.name}>` : `[${prefix}${arg.name}]`;
}
__name(formatArg, "formatArg");

// src/index.ts
import kleur2 from "kleur";
var isArray = Array.isArray;
var BRACKET_REGEXP = /<([^<>]+)>|\[([^\[\]]+)\]/g;
var Cli = class extends Service2 {
  constructor(ctx, config = {}) {
    super(ctx, "std:cli");
    this.config = config;
    this.define("string", (source) => source);
    this.define("text", (source) => source, { greedy: true });
    this.define("boolean", () => true);
    this.define("number", (source) => {
      const value = +source;
      if (Number.isFinite(value)) return value;
      throw new Error("internal.invalid-number");
    }, { numeric: true });
    this.define("integer", (source) => {
      const value = +source;
      if (value * 0 === 0 && Math.floor(value) === value) return value;
      throw new Error("internal.invalid-integer");
    }, { numeric: true });
    this.define("posint", (source) => {
      const value = +source;
      if (value * 0 === 0 && Math.floor(value) === value && value > 0) return value;
      throw new Error("internal.invalid-posint");
    }, { numeric: true });
    this.define("natural", (source) => {
      const value = +source;
      if (value * 0 === 0 && Math.floor(value) === value && value >= 0) return value;
      throw new Error("internal.invalid-natural");
    }, { numeric: true });
    this.define("date", (source) => {
      const timestamp = Time.parseDate(source);
      if (+timestamp) return timestamp;
      throw new Error("internal.invalid-date");
    });
    help_default.apply(ctx);
    const host = ctx[/* @__PURE__ */ Symbol.for("cordis.spec.host")];
    if (host?.settle) {
      ctx.effect(() => {
        let active = true;
        host.settle().then(() => {
          if (active) return this.executeArgv();
        }, () => {
        });
        return () => {
          active = false;
        };
      });
    }
  }
  config;
  static {
    __name(this, "Cli");
  }
  _builtin = {};
  _commands = new DisposableList2();
  _aliases = /* @__PURE__ */ Object.create(null);
  /** Register a named parameter type for command arguments and options. */
  define(name, parse, options) {
    return this.ctx.effect(() => {
      this._builtin[name] = { name, ...options, parse };
      return () => delete this._builtin[name];
    });
  }
  parseType(type) {
    if (typeof type === "string") {
      type = this._builtin[type];
      if (!type) throw new Error(`unknown type "${type}"`);
      return type;
    } else if (typeof type === "function") {
      return { parse: type };
    } else if (type instanceof RegExp) {
      const parse = /* @__PURE__ */ __name((source) => {
        if (type.test(source)) return source;
        throw new Error();
      }, "parse");
      return { parse };
    } else if (isArray(type)) {
      const parse = /* @__PURE__ */ __name((source) => {
        if (type.includes(source)) return source;
        throw new Error();
      }, "parse");
      return { parse };
    }
    return type ?? { parse: /* @__PURE__ */ __name((source) => source, "parse") };
  }
  parseParams(source, kind) {
    let cap;
    const args = [];
    while (cap = BRACKET_REGEXP.exec(source)) {
      let rawName = cap[1] || cap[2];
      let variadic = false;
      if (rawName.startsWith("...")) {
        rawName = rawName.slice(3);
        variadic = true;
      }
      const [name, rawType] = rawName.split(":");
      args.push({
        ...this.parseType(rawType),
        name,
        kind,
        variadic,
        required: cap[0][0] === "<"
      });
    }
    return args;
  }
  command(source, ...args) {
    const desc = typeof args[0] === "string" ? args.shift() : "";
    const config = args[0] || {};
    const [path] = source.split(/(?=[\s<\[])/, 1);
    source = source.slice(path.length).trimStart();
    const command = new Command(this.ctx, hyphenate(path), source, desc, config);
    command["_arguments"] = this.parseParams(source, "argument");
    return command;
  }
  /**
   * Resolve and execute a command from `input`, returning its output string if any.
   * Throws a `CliSyntaxError` if command resolution or parsing fails.
   */
  async execute(input, args = [], options = {}) {
    const intercepted = this.ctx.bail("cli/execute", input);
    if (intercepted !== void 0) return intercepted;
    let resolved = this._aliases[""];
    let name = "";
    while (!input.isEmpty()) {
      const token = input.next();
      const subName = name ? `${name}.${token.content}` : token.content;
      const sub = this._aliases[subName];
      if (sub) {
        resolved = sub;
        name = subName;
      } else {
        input.unshift(token);
        break;
      }
    }
    if (!resolved) {
      if (input.isEmpty()) throw new CliSyntaxError("no command provided");
      throw new CliSyntaxError(`command "${input.next().content}" not found`);
    }
    try {
      const argv = resolved.parse(input, args, options);
      return await resolved.execute(argv);
    } catch (error) {
      if (error instanceof CliSyntaxError) {
        if (error.message === "too many arguments") {
          const prefix = name ? name + "." : "";
          for (const cmd of this._commands) {
            const cmdName = Object.keys(cmd["_aliases"])[0];
            if (cmdName !== void 0 && cmdName.startsWith(prefix) && cmdName !== name) {
              error.message = `unknown command`;
              break;
            }
          }
        }
        error.command ||= name;
      }
      throw error;
    }
  }
  /**
   * Execute `process.argv.slice(2)`, writing output to stdout or formatted errors
   * to stderr and exiting with code `1` on failure.
   */
  async executeArgv() {
    const input = new Input.Argv();
    try {
      const output = await this.execute(input);
      if (output) console.log(output);
    } catch (error) {
      if (error instanceof CliSyntaxError) {
        const output = this.ctx.cascade("cli/error", error.command, () => {
          return kleur2.bold().red("Error:") + " " + error.message;
        });
        console.error(output);
      } else {
        console.error(error);
      }
      process.exit(1);
    }
  }
};
var index_default = Cli;
export {
  Cli,
  CliSyntaxError,
  Command,
  Input,
  index_default as default
};
