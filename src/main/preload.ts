import { contextBridge, ipcRenderer } from "electron";
import type { AppSettings } from "./types";

contextBridge.exposeInMainWorld("aiUsageMonitor", {
  getSettings: () => ipcRenderer.invoke("settings:get") as Promise<AppSettings>,
  updateSettings: (patch: Partial<AppSettings>) => ipcRenderer.invoke("settings:update", patch) as Promise<AppSettings>,
  getUsage: () => ipcRenderer.invoke("usage:get") as Promise<unknown>,
  refreshUsage: () => ipcRenderer.invoke("usage:refresh") as Promise<unknown>,
  onUsageUpdate: (callback: (snapshot: unknown) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, snapshot: unknown) => callback(snapshot);
    ipcRenderer.on("usage:update", listener);
    return () => ipcRenderer.removeListener("usage:update", listener);
  }
});
