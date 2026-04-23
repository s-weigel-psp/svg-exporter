import type {
  PlatformAdapter,
  CustomizationRecord,
  RecentFile,
} from './types.js';

export class BrowserAdapter implements PlatformAdapter {
  readonly kind = 'browser' as const;

  async readCustomizations(_hash: string): Promise<CustomizationRecord | null> {
    throw new Error('BrowserAdapter.readCustomizations: not implemented — Wave 2 task 01');
  }
  async writeCustomizations(_hash: string, _record: CustomizationRecord): Promise<void> {
    throw new Error('BrowserAdapter.writeCustomizations: not implemented — Wave 2 task 01');
  }
  async deleteCustomizations(_hash: string): Promise<void> {
    throw new Error('BrowserAdapter.deleteCustomizations: not implemented — Wave 2 task 01');
  }
  async readRecentFiles(): Promise<RecentFile[]> {
    throw new Error('BrowserAdapter.readRecentFiles: not implemented — Wave 2 task 01');
  }
  async pushRecentFile(_entry: RecentFile): Promise<void> {
    throw new Error('BrowserAdapter.pushRecentFile: not implemented — Wave 2 task 01');
  }
  async removeRecentFile(_hash: string): Promise<void> {
    throw new Error('BrowserAdapter.removeRecentFile: not implemented — Wave 2 task 01');
  }
  async clearRecentFiles(): Promise<void> {
    throw new Error('BrowserAdapter.clearRecentFiles: not implemented — Wave 2 task 01');
  }
}
