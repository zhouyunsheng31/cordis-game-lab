export declare class ModuleNotFoundError extends Error {
    specifier: string;
    code: string;
    constructor(specifier: string, message: string);
}
/**
 * The `import` method of Node's internal ESM loader.
 * @experimental
 */
export type Importer = (specifier: string, parentURL: string | undefined, importAttributes: ImportAttributes) => Promise<any>;
/**
 * The importer through which components are imported, if any.
 * @experimental
 */
export declare function getImporter(): Importer | undefined;
/**
 * Replace the importer; `undefined` imports with the dynamic `import()`.
 * @returns the previous importer.
 * @experimental
 */
export declare function setImporter(value: Importer | undefined): Importer | undefined;
/**
 * Get the component exported by a module namespace.
 * @experimental
 */
export declare function unwrapExports(exports: any): any;
/**
 * Import a module in the same way as a spec imports its component.
 * A relative `name` is resolved against `baseUrl`, which defaults to the working directory.
 * @experimental
 */
export declare function importModule(name: string, baseUrl?: string, 
/**
 * The frames of the declaration, appended to the stack of a `ModuleNotFoundError`.
 * @hidden
 */
getStack?: () => string[]): Promise<any>;
