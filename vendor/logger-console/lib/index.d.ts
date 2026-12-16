import { Formatter } from '@cordisjs/logger';
import { ConsoleExporter as Base } from './shared.js';
export * from './shared.js';
/** Node.js console log exporter with `node:util` object inspection and automatic color detection. */
export declare class ConsoleExporter extends Base {
    formatters: Record<string, Formatter>;
    protected getDefaults(): {
        colors: false | 0 | 1 | 2 | 3;
        showTime: string;
        showDiff: boolean;
    };
}
export default ConsoleExporter;
