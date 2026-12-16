import { Dict } from 'cosmokit';
import { SpecConfig } from '@cordisjs/spec';
/** The name of the component by which an entry is a group. */
export declare const GROUP_NAME = "@cordisjs/group";
/** The members of a group entry, or `undefined` for any other entry. */
export declare function members(options: SpecConfig): SpecConfig[] | undefined;
/** One change that has not reached the file yet, keyed by entry id. */
export type JournalRecord = JournalRecord.Remove | JournalRecord.Upsert;
export declare namespace JournalRecord {
    interface Remove {
        kind: 'remove';
    }
    interface Upsert {
        kind: 'upsert';
        /** The entry was created at runtime and is not in the file yet. */
        created: boolean;
        /** The group to place the entry in (`null` for the root list), or `undefined` when it stays in place. */
        parent: string | null | undefined;
        /** The index within `parent`, used on creation and transfer. */
        position: number;
        /** The changed keys; a key whose value is `undefined` is deleted. */
        changes: Dict;
    }
}
export type Journal = Map<string, JournalRecord>;
/** The changed keys of `options` relative to `legacy`, without `id`. */
export declare function diffOptions(legacy: SpecConfig, options: SpecConfig): Dict;
/** Fold a later record into an earlier one for the same entry. */
export declare function mergeRecords(older: JournalRecord | undefined, newer: JournalRecord): JournalRecord | undefined;
export declare function merge(journal: Journal, id: string, record: JournalRecord): void;
export interface FlatEntry {
    /** The id of the parent group, or `null` for the root list. */
    parent: string | null;
    position: number;
    options: SpecConfig;
    /** The list that holds the entry. */
    list: SpecConfig[];
}
/** Index every entry, members included, by id. */
export declare function flatten(data: SpecConfig[], parent?: string | null, result?: Map<string, FlatEntry>): Map<string, FlatEntry>;
/** The index path of an entry in a list, entering group entries only. */
export declare function findEntry(list: SpecConfig[], id: string): PropertyKey[] | undefined;
export declare function applyChanges(options: SpecConfig, changes: Dict, filter?: (key: string) => boolean): void;
export declare function detach(data: SpecConfig[], id: string): SpecConfig | undefined;
/**
 * Insert `options` under `parent` (a group id, or `null` for the root list)
 * at `position`, clamped to the length of the list. Returns `false` when
 * `parent` does not exist or is not a group.
 */
export declare function place(data: SpecConfig[], options: SpecConfig, parent: string | null, position: number): boolean;
/**
 * Overlay a journal onto `data` in place. `filter(id, key)` restricts which
 * changes apply; `key` is `null` when asking about the entry as a whole
 * (creation, removal, transfer).
 */
export declare function applyJournal(data: SpecConfig[], journal: Journal, filter?: (id: string, key: string | null) => boolean, warn?: (format: string, ...args: any[]) => void): SpecConfig[];
export interface Conflict {
    id: string;
    reason: string;
}
/**
 * Three-way reconciliation of a journal against a new file state. The file
 * wins every conflict: conflicting keys are dropped from the journal so that
 * the tree follows the file, and each drop is reported.
 *
 * `fileOwned(id, key)` scopes the check to what the file can actually express
 * (patch-owned keys and patch-inserted entries live elsewhere).
 */
export declare function reconcile(journal: Journal, base: Map<string, FlatEntry>, theirs: Map<string, FlatEntry>, fileOwned: (id: string, key: string | null) => boolean): Conflict[];
