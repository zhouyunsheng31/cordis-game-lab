import { Context } from 'cordis';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { SpecConfig } from '@cordisjs/spec';
declare module 'cordis' {
    interface Context {
    }
}
/**
 * Realizes a list of declarations, each by a child spec identified by its `id`,
 * under the spec host provided by the context.
 */
export declare class Group {
    /** Context associated with this group fiber. */
    protected ctx: Context;
    /** Current child spec declarations managed by this group. */
    protected config: SpecConfig[];
    /** {@link https://standardschema.dev/ | Standard Schema} validator for a group's `SpecConfig[]` declarations. */
    static Config: StandardSchemaV1<SpecConfig[]>;
    /** The spec fiber of each child, by `id`. */
    private _children;
    /** The unloading of the spec fibers of the removed children. */
    private _dying;
    /** Incremented on every reconciliation and write-back. */
    private _revision;
    constructor(
    /** Context associated with this group fiber. */
    ctx: Context, 
    /** Current child spec declarations managed by this group. */
    config: SpecConfig[]);
    private _update;
    private _create;
    /**
     * Wait until the group has realized its current declarations and every child has settled.
     * Rejects with an `AggregateError` of the failures of the children.
     */
    settle(): Promise<void>;
}
export default Group;
