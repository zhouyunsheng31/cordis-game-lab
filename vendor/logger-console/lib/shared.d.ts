import { Context } from 'cordis';
import { Exporter, Formatter, Message } from '@cordisjs/logger';
import z from 'schemastery';
export type ColorSupportLevel = 0 | 1 | 2 | 3;
export interface LabelStyle {
    /** Minimum padded width of logger names. */
    width?: number;
    /** Number of spaces separating the type prefix, logger name and message. */
    margin?: number;
    /** Horizontal alignment of logger names within `width`. */
    align?: 'left' | 'right';
}
export declare namespace ConsoleExporter {
    interface Config {
        /** Color support level (`false` or `0` for none, `1` for 16 colors, `2` or `3` for 256 colors). */
        colors?: false | ColorSupportLevel;
        /** Maximum rendered line length before truncation. */
        maxLength?: number;
        /** Per-logger maximum log levels; `default` applies to unlisted loggers. */
        levels?: Record<string, number>;
        /** Append the elapsed time since the previous rendered message. */
        showDiff?: boolean;
        /** Timestamp format template prefixed to each message; empty string omits timestamps. */
        showTime?: string;
        /** Layout options for logger name labels. */
        label?: LabelStyle;
    }
}
/** Log exporter that formats and prints Cordis log messages to the console. */
export declare class ConsoleExporter implements Exporter {
    /** Component name. */
    static readonly name = "logger-console";
    /** Services required by `ConsoleExporter`. */
    static inject: string[];
    /** Configuration schema for `ConsoleExporter`. */
    static readonly Config: z<ConsoleExporter.Config>;
    colors: false | ColorSupportLevel;
    maxLength?: number;
    levels?: Record<string, number>;
    /** Whether to append the time elapsed since the previous message. */
    protected showDiff: boolean;
    /** Timestamp format template prefixed to each message. */
    protected showTime: string;
    /** Layout options for logger name labels. */
    label?: LabelStyle;
    private timestamp;
    formatters: Record<string, Formatter>;
    constructor(ctx: Context, config?: ConsoleExporter.Config);
    /** Return default exporter options merged before applying user `config`. */
    protected getDefaults(): {
        colors: false | ColorSupportLevel;
        showTime: string;
        showDiff: boolean;
    };
    export(message: Message): void;
    /** Format a log `message` into a single console output string. */
    render(message: Message): string;
}
export default ConsoleExporter;
