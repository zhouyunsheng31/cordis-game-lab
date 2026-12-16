import { AccessMode, FsProvider, ReadOptions, ReadResult, Stats, Watcher, WriteOptions, WriteResult } from '@cordisjs/fs';
import { Context } from 'cordis';
/**
 * A file system in memory, mounted at `config.mount`. Each root of a URL, such
 * as `memory://app` or `memory://`, is a directory that always exists.
 *
 * A read returns the content of the file when it is called, as one chunk. A
 * write replaces the content of a file at once, after its body is consumed, so
 * a read observes either the previous or the new content. A watch reports a
 * `change` synchronously with each write, copy and rename that gives content
 * to a file at or below its location.
 *
 * The modification time of a file is that of the write or the copy that gave
 * its content, and that of a directory is the last time an entry was added to
 * or removed from it. The file system has no symbolic links.
 *
 * The version of a file is a revision, which each write and copy that gives
 * content to a file allocates anew, and which a rename moves with the file.
 * It identifies the content exactly. A conditional write compares it and
 * replaces the file at once, after its body is consumed.
 *
 * A subclass can override the operations, e.g. to inject failures in tests.
 */
declare class MemoryFs implements FsProvider {
    private ctx;
    /** Services required by `MemoryFs`. */
    static inject: string[];
    readonly capabilities: FsProvider.Capabilities;
    private _roots;
    private _revision;
    private _subscriptions;
    constructor(ctx: Context, config?: MemoryFs.Config);
    private _populate;
    private _createFile;
    /**
     * Find the entry at `location`. A missing parent directory fails with
     * `NotFound` unless `create` is set, and a parent that is a file fails with
     * `NotADirectory`.
     */
    private _lookup;
    private _find;
    private _target;
    private _match;
    read(url: URL, { start, end, ifMatch }?: ReadOptions): Promise<ReadResult>;
    write(url: URL, body: ReadableStream<Uint8Array>, { exclusive, ifMatch }: WriteOptions): Promise<WriteResult>;
    access(url: URL, mode: AccessMode): Promise<void>;
    rename(src: URL, dest: URL): Promise<void>;
    remove(url: URL, options: {
        recursive: boolean;
    }): Promise<void>;
    stat(url: URL, options: {
        follow: boolean;
    }): Promise<Stats>;
    readdir(url: URL): AsyncGenerator<{
        name: string;
        type: "file" | "directory";
    }, void, unknown>;
    mkdir(url: URL, options: {
        recursive: boolean;
    }): Promise<void>;
    copy(src: URL, dest: URL, options: {
        exclusive: boolean;
    }): Promise<void>;
    watch(watcher: Watcher): () => void;
    private _notifyTree;
    private _notify;
}
declare namespace MemoryFs {
    /**
     * A tree of entries. A string or a `Uint8Array` is the content of a file,
     * and an object is a directory; missing parent directories are created.
     *
     * Each key is a location of `Path` in `@cordisjs/fs`, resolved against the
     * directory of its parent, or at the top level against the mount
     * (`<scheme>:///` for a mount at a scheme). At the top level of a mount at
     * the empty string, or at a scheme whose URLs require a host, such as
     * `https:`, a key is an absolute URL. A key outside the mount fails.
     */
    interface Tree {
        [key: string]: string | Uint8Array | Tree;
    }
    interface Config {
        /** a scheme, a URL, or the empty string for every location; `memory:` by default */
        mount?: string;
        /** the initial entries */
        files?: Tree;
    }
}
export default MemoryFs;
