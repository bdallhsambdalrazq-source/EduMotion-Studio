declare module 'electron' {
  export interface BrowserWindowConstructorOptions {
    width?: number;
    height?: number;
    minWidth?: number;
    minHeight?: number;
    title?: string;
    autoHideMenuBar?: boolean;
    backgroundColor?: string;
    show?: boolean;
    webPreferences?: {
      preload?: string;
      contextIsolation?: boolean;
      nodeIntegration?: boolean;
      sandbox?: boolean;
    };
  }

  export class BrowserWindow {
    constructor(options?: BrowserWindowConstructorOptions);
    loadURL(url: string): Promise<void>;
    once(event: string, listener: () => void): this;
    on(event: string, listener: (...args: unknown[]) => void): this;
    show(): void;
    isDestroyed(): boolean;
    close(): void;
    readonly webContents: {
      setWindowOpenHandler(
        handler: (details: { url: string }) => { action: 'allow' | 'deny' }
      ): void;
      send(channel: string, ...args: unknown[]): void;
      on(
        event: 'will-navigate',
        listener: (event: { preventDefault(): void }, navigationUrl: string) => void
      ): void;
    };
  }

  export const app: {
    whenReady(): Promise<void>;
    getPath(name: 'userData' | 'temp' | 'desktop' | 'documents'): string;
    isPackaged: boolean;
    quit(): void;
    on(event: string, listener: (...args: unknown[]) => void): void;
  };

  export const safeStorage: {
    isEncryptionAvailable(): boolean;
    encryptString(plainText: string): Buffer;
    decryptString(encrypted: Buffer): string;
  };

  export const ipcMain: {
    handle(
      channel: string,
      listener: (event: unknown, ...args: unknown[]) => unknown
    ): void;
  };

  export const contextBridge: {
    exposeInMainWorld(apiKey: string, api: Record<string, unknown>): void;
  };

  export const ipcRenderer: {
    invoke(channel: string, ...args: unknown[]): Promise<unknown>;
    on(channel: string, listener: (event: unknown, ...args: unknown[]) => void): void;
    removeListener(channel: string, listener: (event: unknown, ...args: unknown[]) => void): void;
  };

  export const shell: {
    openExternal(url: string): Promise<void>;
  };
}
