export declare class FileBackup {
    private files;
    private constructor();
    static create(paths: Iterable<string>): Promise<FileBackup>;
    restore(): Promise<void>;
}
