import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { writeTextFile, mkdir, exists } from "@tauri-apps/plugin-fs";
import { openPath, revealItemInDir } from "@tauri-apps/plugin-opener";

export const pickVideos = () =>
  open({
    multiple: true,
    directory: false,
    filters: [
      {
        name: "Video",
        extensions: ["mp4", "mov", "mkv", "avi", "webm", "flv", "ts", "wmv", "mxf", "m4v"],
      },
    ],
  });

export const pickDirectory = () =>
  open({ multiple: false, directory: true });

export const probeInput = (inputPath) =>
  invoke("probe_input", { inputPath });

export const startConvert = (options) =>
  invoke("convert", { options });

export const cancelConvert = (id) =>
  invoke("cancel_convert", { id });

export const onProgress = (cb) =>
  listen("convert-progress", (e) => cb(e.payload));

export const onLog = (cb) =>
  listen("convert-log", (e) => cb(e.payload));

export const openInFolder = (path) => revealItemInDir(path);
export const openWithDefault = (path) => openPath(path);

export { writeTextFile, mkdir, exists };
