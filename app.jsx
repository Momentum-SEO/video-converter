// Main App: state machine for queue, conversion simulation, tabs.

const { useState, useEffect, useRef, useMemo } = React;

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "accentHue": 240,
  "darkMode": false
}/*EDITMODE-END*/;

const SAMPLE_HISTORY = [
  {
    id: "h1", name: "Q4-品牌活动-横版-1080p.mov", sourceFormat: "MOV",
    renditions: ["1080p","720p","480p"], size: 842 * 1024 * 1024, outputSize: 312 * 1024 * 1024,
    elapsed: "2m 41s", completedAt: "2026-05-08 14:22", status: "done",
    outputPath: "/cdn/2026-05-08/Q4-pinpai-huodong/master.m3u8",
  },
  {
    id: "h2", name: "运营会议-内部分享-0506.mp4", sourceFormat: "MP4",
    renditions: ["720p","480p"], size: 1.4 * 1024 * 1024 * 1024, outputSize: 528 * 1024 * 1024,
    elapsed: "5m 12s", completedAt: "2026-05-08 11:08", status: "done",
    outputPath: "/cdn/2026-05-08/yunying-huiyi-0506/master.m3u8",
  },
  {
    id: "h3", name: "短视频-竖屏-A02.webm", sourceFormat: "WEBM",
    renditions: ["1080p","720p"], size: 96 * 1024 * 1024, outputSize: 38 * 1024 * 1024,
    elapsed: "44s", completedAt: "2026-05-07 18:55", status: "done",
    outputPath: "/cdn/2026-05-07/duanshipin-A02/master.m3u8",
  },
  {
    id: "h4", name: "客户访谈-原始素材-RAW.mxf", sourceFormat: "MXF",
    renditions: ["1080p"], size: 6.2 * 1024 * 1024 * 1024, outputSize: 0,
    elapsed: "12m 03s", completedAt: "2026-05-07 15:30", status: "failed",
    outputPath: "音轨缺失 · 任务中止",
  },
  {
    id: "h5", name: "课程-第3讲-合成版.mp4", sourceFormat: "MP4",
    renditions: ["1080p","720p","480p","360p"], size: 2.1 * 1024 * 1024 * 1024, outputSize: 720 * 1024 * 1024,
    elapsed: "8m 47s", completedAt: "2026-05-07 10:14", status: "done",
    outputPath: "/cdn/2026-05-07/kecheng-3jiang/master.m3u8",
  },
];

let _id = 0;
const newId = () => `f${++_id}`;

const fakeMeta = (name) => {
  const dur = 30 + Math.floor(Math.random() * 720);
  const m = Math.floor(dur / 60);
  const s = dur % 60;
  return {
    duration: `${m}:${s.toString().padStart(2,"0")}`,
    durationSec: dur,
    resolution: ["1920×1080","1280×720","3840×2160","1080×1920"][Math.floor(Math.random()*4)],
  };
};

const App = () => {
  const t = useTweaks(TWEAK_DEFAULTS);

  // Apply tweaks
  useEffect(() => {
    document.documentElement.dataset.theme = t.darkMode ? "dark" : "light";
    document.documentElement.style.setProperty("--accent-h", String(t.accentHue));
  }, [t.darkMode, t.accentHue]);

  const [tab, setTab] = useState("convert");
  const [queue, setQueue] = useState([]);
  const [history, setHistory] = useState(SAMPLE_HISTORY);
  const [drawerFile, setDrawerFile] = useState(null);
  const liveDrawerFile = drawerFile ? queue.find(f => f.id === drawerFile.id) || drawerFile : null;
  const [config, setConfig] = useState({
    codec: "h264",
    segment: 6,
    audio: "aac-128",
    renditions: ["1080p", "720p", "480p"],
    encrypt: false,
    fastStart: true,
    thumbnails: true,
  });
  const [prefs, setPrefs] = useState({
    outputDir: "~/VideoOutput",
    cdnPrefix: "https://cdn.example.com/video/",
    naming: "{date}/{name}/master.m3u8",
    parallel: 2,
    autoUpload: true,
    deleteOriginal: false,
    notify: true,
  });

  const queueRef = useRef(queue);
  queueRef.current = queue;
  const configRef = useRef(config);
  configRef.current = config;
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  // Conversion simulator: tick all "converting" tasks each 200ms
  useEffect(() => {
    const interval = setInterval(() => {
      setQueue(prev => {
        let changed = false;
        const next = prev.map(f => {
          if (f.status === "uploading") {
            const np = Math.min(100, f.progress + 8 + Math.random() * 14);
            changed = true;
            if (np >= 100) {
              return { ...f, progress: 100, status: "analyzing" };
            }
            return { ...f, progress: np };
          }
          if (f.status === "analyzing") {
            // just hold for a tick then convert
            changed = true;
            return { ...f, status: "converting", progress: 0, fps: 0 };
          }
          if (f.status === "converting") {
            const inc = 0.6 + Math.random() * 1.4;
            const np = Math.min(100, f.progress + inc);
            const fps = 24 + Math.floor(Math.random() * 80);
            const eta = (100 - np) / Math.max(0.1, inc) * 0.2;
            const bitrate = 4 + Math.random() * 2;
            const newHist = [...(f.bitrateHistory || []), bitrate].slice(-30);
            changed = true;
            if (np >= 100) {
              const compressionPct = 55 + Math.floor(Math.random() * 30);
              const outputSize = Math.floor(f.size * (1 - compressionPct/100));
              return {
                ...f, progress: 100, status: configRef.current && prefsRef.current.autoUpload ? "uploading_cdn" : "done",
                fps, outputSize, compression: compressionPct, uploadProgress: 0,
                bitrateHistory: newHist,
              };
            }
            return { ...f, progress: np, fps, eta, bitrateHistory: newHist };
          }
          if (f.status === "uploading_cdn") {
            const np = Math.min(100, (f.uploadProgress || 0) + 6 + Math.random() * 12);
            changed = true;
            if (np >= 100) {
              return { ...f, uploadProgress: 100, status: "uploaded",
                cdnUrl: prefsRef.current.cdnPrefix + f.name.replace(/\.[^.]+$/, "") + "/master.m3u8" };
            }
            return { ...f, uploadProgress: np };
          }
          return f;
        });
        return changed ? next : prev;
      });
    }, 220);
    return () => clearInterval(interval);
  }, []);

  // Add to queue (don't auto-start; user clicks 开始转码)
  const addFiles = (files) => {
    const meta = files.map(f => ({
      id: newId(),
      name: f.name,
      size: f.size,
      status: "queued",
      progress: 0,
      ...fakeMeta(f.name),
    }));
    setQueue(prev => [...prev, ...meta]);
  };

  const startAll = () => {
    setQueue(prev => prev.map(f => f.status === "queued" ? { ...f, status: "uploading" } : f));
  };

  const cancelFile = (id) => {
    setQueue(prev => prev.map(f => f.id === id ? { ...f, status: "failed", progress: 100 } : f));
  };
  const retryFile = (id) => {
    setQueue(prev => prev.map(f => f.id === id ? { ...f, status: "queued", progress: 0 } : f));
  };
  const removeFile = (id) => {
    setQueue(prev => prev.filter(f => f.id !== id));
  };
  const clearDone = () => {
    setQueue(prev => {
      const completed = prev.filter(f => f.status === "done");
      // archive to history
      const newHist = completed.map(f => ({
        id: f.id, name: f.name,
        sourceFormat: (f.name.split(".").pop() || "").toUpperCase(),
        renditions: config.renditions,
        size: f.size,
        outputSize: f.outputSize || Math.floor(f.size * 0.4),
        elapsed: "—",
        completedAt: formatDateTime(new Date()),
        status: "done",
        outputPath: prefs.cdnPrefix + f.name.replace(/\.[^.]+$/, "") + "/master.m3u8",
      }));
      setHistory(h => [...newHist, ...h]);
      return prev.filter(f => f.status !== "done");
    });
  };

  // group queue by status
  const active = queue.filter(f => ["uploading","analyzing","converting","uploading_cdn"].includes(f.status));
  const queued = queue.filter(f => f.status === "queued");
  const finished = queue.filter(f => ["done","uploaded","failed"].includes(f.status));

  const queueStats = {
    pending: queued.length,
    totalBytes: queued.reduce((a,b) => a + b.size, 0),
  };

  const doneCount = history.filter(h => h.status === "done").length;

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
            <span className="tab-badge">{history.length}</span>
          </button>
          <button className={"tab" + (tab === "settings" ? " active" : "")} onClick={() => setTab("settings")}>
            <Icon name="settings"/> 设置
          </button>
        </nav>
        <div className="top-actions">
          <a href="handoff.html" target="_blank" rel="noopener" className="icon-btn" title="技术交付文档" style={{textDecoration: "none"}}>
            <Icon name="file"/>
          </a>
          <button className="icon-btn" title={t.darkMode ? "切换到浅色" : "切换到深色"} onClick={() => t.set("darkMode", !t.darkMode)}>
            <Icon name={t.darkMode ? "sun" : "moon"}/>
          </button>
        </div>
      </header>

      {tab === "convert" && (
        <div className="main">
          <div className="workspace">
            <DiskBanner free={84.2} required={Math.max(2, queue.reduce((a,b)=>a+b.size,0)/1e9 * 0.5)} />
            <Dropzone onAdd={addFiles} />
            <ImportActions onAdd={addFiles} />

            {active.length > 0 && (
              <>
                <div className="section-head">
                  <h3>正在处理</h3>
                  <span className="count">{active.length} 个</span>
                </div>
                <div className="queue">
                  {active.map(f => <FileRow key={f.id} file={f} onCancel={cancelFile} onRetry={retryFile} onRemove={removeFile} onShowLog={setDrawerFile} />)}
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
                  {queued.map(f => <FileRow key={f.id} file={f} onCancel={cancelFile} onRetry={retryFile} onRemove={removeFile} onShowLog={setDrawerFile} />)}
                </div>
              </>
            )}

            {finished.length > 0 && (
              <>
                <div className="section-head">
                  <h3>已完成</h3>
                  <span className="count">{finished.length} 个</span>
                  <div className="head-actions">
                    <Btn size="sm" onClick={clearDone}>归档至历史</Btn>
                  </div>
                </div>
                <div className="queue">
                  {finished.map(f => <FileRow key={f.id} file={f} onCancel={cancelFile} onRetry={retryFile} onRemove={removeFile} onShowLog={setDrawerFile} />)}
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
            <HistoryView items={history} onClear={() => setHistory([])} />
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
        <div className="sb-item"><span className="dot"/><span>FFmpeg 6.1 · 就绪</span></div>
        <div className="sb-item"><span className="v">CPU</span> 38%</div>
        <div className="sb-item"><span className="v">GPU</span> 62%</div>
        <div className="sb-item"><span className="v">已完成</span> {doneCount}</div>
        <div className="spacer"/>
        <div className="sb-item">输出 <span className="v">{prefs.outputDir}</span></div>
        <div className="sb-item"><span className="kbd">⌘O</span> 打开</div>
        <div className="sb-item"><span className="kbd">⌘↵</span> 开始</div>
      </footer>

      {liveDrawerFile && <LogDrawer file={liveDrawerFile} onClose={() => setDrawerFile(null)} />}

      <TweaksPanel title="Tweaks">
        <TweakSection title="主题">
          <TweakRadio
            label="模式"
            value={t.darkMode ? "dark" : "light"}
            onChange={(v) => t.set("darkMode", v === "dark")}
            options={[
              { value: "light", label: "浅色" },
              { value: "dark", label: "深色" },
            ]}
          />
          <TweakSlider
            label="主题色调 (Hue)"
            value={t.accentHue}
            onChange={(v) => t.set("accentHue", v)}
            min={0} max={360} step={5}
            unit="°"
          />
          <div style={{display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap"}}>
            {[
              { name: "石板蓝", h: 240 },
              { name: "森林绿", h: 150 },
              { name: "赤陶橙", h: 35 },
              { name: "覆盆子", h: 5 },
              { name: "兰花紫", h: 295 },
              { name: "青瓷", h: 195 },
            ].map(s => (
              <button
                key={s.name}
                onClick={() => t.set("accentHue", s.h)}
                style={{
                  flex: "1 1 30%",
                  padding: "6px 8px",
                  border: t.accentHue === s.h ? "1px solid var(--text)" : "1px solid var(--border)",
                  borderRadius: 4,
                  background: "var(--bg)",
                  color: "var(--text)",
                  fontSize: 11,
                  display: "flex", alignItems: "center", gap: 6,
                  cursor: "pointer",
                }}
              >
                <span style={{
                  width: 12, height: 12, borderRadius: 3,
                  background: `oklch(0.55 0.13 ${s.h})`,
                }}/>
                {s.name}
              </button>
            ))}
          </div>
        </TweakSection>
      </TweaksPanel>
    </div>
  );
};

ReactDOM.createRoot(document.getElementById("root")).render(<App/>);
