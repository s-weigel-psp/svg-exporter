/** PlatformAdapter interface — see .planning/phases/03-platform-adapter-color-customization-persistence/03-CONTEXT.md D-15 + D-16. */

export interface CustomizationRecord {
  version: 1;
  tokens: Record<string, string>; // tokenId -> new hex
  updatedAt: string; // ISO-8601
}

export interface RecentFile {
  hash: string; // 16-char hex
  filename: string;
  firstSeenAt: string; // ISO-8601
  lastOpenedAt: string; // ISO-8601
  svgMarkup: string; // full markup — enables re-open without user re-dropping
}

export interface PlatformAdapter {
  readonly kind: 'browser' | 'tauri';
  readCustomizations(hash: string): Promise<CustomizationRecord | null>;
  writeCustomizations(hash: string, record: CustomizationRecord): Promise<void>;
  deleteCustomizations(hash: string): Promise<void>;
  removeRecentFile(hash: string): Promise<void>;
  readRecentFiles(): Promise<RecentFile[]>;
  pushRecentFile(entry: RecentFile): Promise<void>;
  clearRecentFiles(): Promise<void>;
}
