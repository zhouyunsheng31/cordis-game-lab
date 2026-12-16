import { Message } from '@cordisjs/logger';
import { ConsoleExporter as Base } from './shared.js';
export * from './shared.js';
/** Browser console log exporter delegating to `console.log`, `console.warn` and `console.error`. */
export declare class ConsoleExporter extends Base {
    export(message: Message): void;
}
export default ConsoleExporter;
