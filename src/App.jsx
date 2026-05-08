import React, { useEffect, useRef, useState, useCallback } from "react";
import { Icon, Btn, formatBytes, formatDateTime, formatTime } from "./components.jsx";
import { Dropzone, FileRow, SettingsPanel, RENDITIONS } from "./conversion.jsx";
import { HistoryView, PreferencesView } from "./views.jsx";
import { LogDrawer, DiskBanner } from "./log-drawer.jsx";
import {
  startConvert, cancelConvert, probeInput, onProgress, onLog,
  openInFolder, pickDirectory,
} from "./bridge.js";

let _id = 0;
const newId = () => `f${Date.now().toString(36)}-${++_id}`;

const DEFAULT_CONFIG = {
  codec: "h264",
  segment: 6,
  audio: "aac-128",
  renditions: ["1080p", "720p", "480p"],
  encrypt: false,
  fastStart: true,
  thumbnails: false,
};

const DEFAULT_PREFS = {
  outputDir: "",
  cdnPrefix: "https://cdn.example.com/video/",
  parallel: 1,
  autoCopy: true,
  notify: true,
};

const loadJson = (k, fallback) => {
  try {
    const v = localStorage.getItem(k);
    return v ? { ...fallback, ...JSON.parse(v) } : fallback;
  } catch {
    return fallback;
  }
};
const saveJson = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch {}
};

const App = () => {
  const [theme, setTheme] = useState(() => localStorage.getItem("theme") || "light");
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("theme", theme);
  }, [theme]);

  const [tab, setTab] = useState("convert");
  const [queue, setQueue] = useState([]);
  const [history, setHistory] = useState(() => loadJson("history", []) || []);
  const [config, setConfig] = useState(() => loadJson("config", DEFAULT_CONFIG));
  const [prefs, setPrefs] = useState(() => loadJson("prefs", DEFAULT_PREFS));
  const [drawerId, setDrawerId] = useState(null);
  const [logsById, setLogsById] = useState({});

  useEffect(() => saveJson("history", history), [history]);
  useEffect(() => saveJson("config", config), [config]);
  useEffect(() => saveJson("prefs", prefs), [prefs]);

  const queueRef = useRef(queue);
  queueRef.current = queue;
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const configRef = useRef(config);
  configRef.current = config;

  // Listen for Tauri events
  useEffect(() => {
    let unProg, unLog;
    onProgress((p) => {
      setQueue(prev => prev.map(f => {
        if (f.id !== p.id) return f;
        const hist = [...(f.bitrateHistory || []), p.bitrate_kbps / 1000].slice(-30);
        return {
          ...f,
          status: p.stage || f.status,
          progress: p.progress,
          fps: p.fps,
          bitrate: p.bitrate_kbps,
          speed: p.speed,
          eta: p.eta_sec,
          bitrateHistory: hist,
        };
      }));
    }).then(u => unProg = u);
    onLog(({ id, line }) => {
      setLogsById(prev => {
        const arr = prev[id] || [];
        const next = [...arr, ...line.split(/\r?\n/).filter(s => s.length > 0)].slice(-1000);
        return { ...prev, [id]: next };
      });
    }).then(u => unLog = u);
    return () => {
      if (unProg) unProg();
      if (unLog) unLog();
    };
  }, []);

  const addFiles = async (files) => {
    const enriched = await Promise.all(files.map(async f => {
      let size = f.size || 0;
      try {
        if (f.path) {
          const meta = await probeInput(f.path);
          size = meta.size || size;
        }
      } catch {}
      return {
        id: newId(),
        name: f.name,
        path: f.path,
        size,
        status: "queued",
        progress: 0,
      };
    }));
    setQueue(prev => [...prev, ...enriched]);
  };

  const runOne = useCallback(async (item) => {
    if (!prefsRef.current.outputDir) {
      alert("请先在「设置」里选择输出目录");
      setTab("settings");
      return;
    }
    setQueue(prev => prev.map(f => f.id === item.id ? { ...f, status: "analyzing", progress: 0 } : f));
    setLogsById(prev => ({ ...prev, [item.id]: [] }));
    const opts = {
      id: item.id,
      input_path: item.path,
      output_dir: prefsRef.current.outputDir,
      codec: configRef.current.codec,
      segment: configRef.current.segment,
      audio: configRef.current.audio,
      renditions: configRef.current.renditions,
      encrypt: configRef.current.encrypt,
      fast_start: configRef.current.fastStart,
      thumbnails: configRef.current.thumbnails,
    };
    const startTs = Date.now();
    try {
      const res = await startConvert(opts);
      setQueue(prev => prev.map(f => f.id === item.id
        ? { ...f, status: "done", progress: 100, outputPath: res.output_path, outputSize: res.output_size, elapsedSec: res.elapsed_sec }
        : f));
      // Auto-archive to history + auto-copy
      setHistory(h => [{
        id: item.id,
        name: item.name,
        sourceFormat: (item.name.split(".").pop() || "").toUpperCase(),
        renditions: configRef.current.renditions,
        size: item.size,
        outputSize: res.output_size,
        elapsed: formatTime(res.elapsed_sec),
        completedAt: formatDateTime(new Date()),
        status: "done",
        outputPath: res.output_path,
      }, ...h]);
      if (prefsRef.current.autoCopy) {
        try { await navigator.clipboard.writeText(res.output_path); } catch {}
      }
      if (prefsRef.current.notify) {
        try { new Notification("转码完成", { body: item.name }); } catch {}
      }
    } catch (e) {
      const errMsg = String(e?.message || e);
      setQueue(prev => prev.map(f => f.id === item.id
        ? { ...f, status: "failed", error: errMsg, progress: 100 }
        : f));
    }
  }, []);

  // Sequential queue runner (parallel respects prefs.parallel)
  const runningRef = useRef(0);
  useEffect(() => {
    const tryRun = () => {
      const limit = prefsRef.current.parallel || 1;
      while (runningRef.current < limit) {
        const next = queueRef.current.find(f => f.status === "pending-start");
        if (!next) break;
        runningRef.current += 1;
        runOne(next).finally(() => {
          runningRef.current -= 1;
          tryRun();
        });
      }
    };
    tryRun();
  }, [queue, runOne]);

  const startAll = () => {
    setQueue(prev => prev.map(f => f.status === "queued" ? { ...f, status: "pending-start" } : f));
  };

  const cancelFile = async (id) => {
    try { await cancelConvert(id); } catch {}
    setQueue(prev => prev.map(f => f.id === id ? { ...f, status: "failed", error: "已取消", progress: 100 } : f));
  };
  const retryFile = (id) => {
    setQueue(prev => prev.map(f => f.id === id ? { ...f, status: "queued", progress: 0, error: undefined } : f));
  };
  const removeFile = (id) => {
    setQueue(prev => prev.filter(f => f.id !== id));
  };
  const clearDone = () => {
    setQueue(prev => prev.filter(f => f.status !== "done"));
  };

  const copyUrl = async (file) => {
    const url = file.outputPath || "";
    const cdn = prefs.cdnPrefix || "";
    // If user set a CDN prefix, build a virtual URL. Otherwise copy local path.
    const text = cdn
      ? cdn.replace(/\/$/, "") + "/" + (file.name || "").replace(/\.[^.]+$/, "") + "/master.m3u8"
      : url;
    try { await navigator.clipboard.writeText(text); } catch {}
  };
  const reveal = async (path) => {
    if (!path) return;
    try { await openInFolder(path); } catch {}
  };

  const active = queue.filter(f => ["analyzing","converting","pending-start"].includes(f.status));
  const queued = queue.filter(f => f.status === "queued");
  const finished = queue.filter(f => ["done","failed"].includes(f.status));

  const queueStats = {
    pending: queued.length,
    totalBytes: queued.reduce((a,b) => a + (b.size || 0), 0),
  };

  const drawerFile = drawerId ? queue.find(f => f.id === drawerId) : null;
  const drawerLogs = drawerId ? (logsById[drawerId] || []) : [];

  const requiredGB = queue.reduce((a,b) => a + (b.size || 0), 0) / 1e9 * 0.5;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">M3</div>
          <span>Streamline</span>
          <span className="brand-sub">Video → HLS</span>
        </div>
        <nav className="tabs">
          <button className={"tab" + (tab === "convert" ? " active" : "")} onClick={() => setTab("convert")}>
            <Icon name="convert"/> 转换
            {(active.length + queued.length) > 0 && <span className="tab-badge">{active.length + queued.length}</span>}
          </button>
          <button className={"tab" + (tab === "history" ? " active" : "")} onClick={() => setTab("history")}>
            <Icon name="history"/> 历史
            {history.length > 0 && <span className="tab-badge">{history.length}</span>}
          </button>
          <button className={"tab" + (tab === "settings" ? " active" : "")} onClick={() => setTab("settings")}>
            <Icon name="settings"/> 设置
          </button>
        </nav>
        <div className="top-actions">
          <button className="icon-btn" title={theme === "dark" ? "切换到浅色" : "切换到深色"}
                  onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
            <Icon name={theme === "dark" ? "sun" : "moon"}/>
          </button>
        </div>
      </header>

      {tab === "convert" && (
        <div className="main">
          <div className="workspace">
            {!prefs.outputDir && (
              <div className="disk-banner bad" style={{marginBottom: 16}}>
                <div className="db-icon"><Icon name="info" size={14}/></div>
                <div className="db-body">
                  <div className="db-title">未设置输出目录
                    <span className="db-sub">点击右侧按钮选择一个目录用于保存 m3u8 输出</span>
                  </div>
                </div>
                <Btn size="sm" icon="folder" onClick={async () => {
                  const dir = await pickDirectory();
                  if (dir) setPrefs({ ...prefs, outputDir: dir });
                }}>选择目录</Btn>
              </div>
            )}
            {prefs.outputDir && queue.length > 0 && (
              <DiskBanner free={84.2} required={Math.max(0.1, requiredGB)} />
            )}
            <Dropzone onAdd={addFiles} />

            {active.length > 0 && (
              <>
                <div className="section-head">
                  <h3>正在处理</h3>
                  <span className="count">{active.length} 个</span>
                </div>
                <div className="queue">
                  {active.map(f => <FileRow key={f.id} file={f}
                    onCancel={cancelFile} onRetry={retryFile} onRemove={removeFile}
                    onShowLog={(file) => setDrawerId(file.id)}
                    onCopyUrl={copyUrl} onReveal={reveal} />)}
                </div>
              </>
            )}

            {queued.length > 0 && (
              <>
                <div className="section-head">
                  <h3>等待中</h3>
                  <span className="count">{queued.length} 个</span>
                  <div className="head-actions">
                    <Btn size="sm" icon="trash" onClick={() => setQueue(prev => prev.filter(f => f.status !== "queued"))}>清空队列</Btn>
                  </div>
                </div>
                <div className="queue">
                  {queued.map(f => <FileRow key={f.id} file={f}
                    onCancel={cancelFile} onRetry={retryFile} onRemove={removeFile}
                    onShowLog={(file) => setDrawerId(file.id)}
                    onCopyUrl={copyUrl} onReveal={reveal} />)}
                </div>
              </>
            )}

            {finished.length > 0 && (
              <>
                <div className="section-head">
                  <h3>已完成</h3>
                  <span className="count">{finished.length} 个</span>
                  <div className="head-actions">
                    <Btn size="sm" onClick={clearDone}>清除已完成</Btn>
                  </div>
                </div>
                <div className="queue">
                  {finished.map(f => <FileRow key={f.id} file={f}
                    onCancel={cancelFile} onRetry={retryFile} onRemove={removeFile}
                    onShowLog={(file) => setDrawerId(file.id)}
                    onCopyUrl={copyUrl} onReveal={reveal} />)}
                </div>
              </>
            )}

            {queue.length === 0 && (
              <div className="empty" style={{marginTop: 60}}>
                <div className="em-mark"><Icon name="queue"/></div>
                <h4>队列为空</h4>
                <p>拖拽视频文件至上方区域开始转码</p>
              </div>
            )}
          </div>

          <aside className="sidebar">
            <SettingsPanel
              config={config}
              setConfig={setConfig}
              queueStats={queueStats}
              onStartAll={startAll}
            />
          </aside>
        </div>
      )}

      {tab === "history" && (
        <div className="main" style={{gridTemplateColumns: "1fr"}}>
          <div className="workspace" style={{borderRight: "none"}}>
            <HistoryView items={history} onClear={() => setHistory([])} onCopyUrl={copyUrl} onReveal={reveal} />
          </div>
        </div>
      )}

      {tab === "settings" && (
        <div className="main" style={{gridTemplateColumns: "1fr"}}>
          <div className="workspace" style={{borderRight: "none"}}>
            <PreferencesView prefs={prefs} setPrefs={setPrefs} />
          </div>
        </div>
      )}

      <footer className="statusbar">
        <div className="sb-item"><span className="dot"/><span>FFmpeg 6.0 · 就绪</span></div>
        <div className="sb-item"><span className="v">活跃</span> {active.length}</div>
        <div className="sb-item"><span className="v">已完成</span> {history.filter(h => h.status === "done").length}</div>
        <div className="spacer"/>
        <div className="sb-item">输出 <span className="v">{prefs.outputDir || "未设置"}</span></div>
      </footer>

      {drawerFile && <LogDrawer file={drawerFile} lines={drawerLogs} onClose={() => setDrawerId(null)} />}
    </div>
  );
};

export default App;
