// Conversion-related views: dropzone, queue rows, output settings panel.

const RENDITIONS = [
  { name: "1080p", width: 1920, height: 1080, bw: 5000 },
  { name: "720p",  width: 1280, height: 720,  bw: 2800 },
  { name: "480p",  width: 854,  height: 480,  bw: 1400 },
  { name: "360p",  width: 640,  height: 360,  bw: 800 },
];

const Dropzone = ({ onAdd }) => {
  const [drag, setDrag] = React.useState(false);
  const inputRef = React.useRef(null);
  const fakeFiles = [
    "宣发-2024Q4-主推视频.mov",
    "活动直播-回放-1015.mp4",
    "课程-第3讲-原始素材.mkv",
    "产品演示-横版.avi",
    "短视频-竖屏-9x16.webm",
    "发布会-主舞台-机位A.mp4",
  ];
  const onDrop = (e) => {
    e.preventDefault(); setDrag(false);
    const files = Array.from(e.dataTransfer.files).map(f => ({
      name: f.name, size: f.size,
    }));
    if (files.length) onAdd(files);
    else {
      // demo fallback
      const pick = fakeFiles[Math.floor(Math.random()*fakeFiles.length)];
      onAdd([{ name: pick, size: Math.floor(50e6 + Math.random()*900e6) }]);
    }
  };
  const onPick = (e) => {
    const files = Array.from(e.target.files || []).map(f => ({ name: f.name, size: f.size }));
    if (files.length) onAdd(files);
    e.target.value = "";
  };
  const onClick = () => {
    // also allow demo: add a sample file when clicked without a real file picker
    inputRef.current?.click();
  };
  const addSample = (e) => {
    e.stopPropagation();
    const pick = fakeFiles[Math.floor(Math.random()*fakeFiles.length)];
    onAdd([{ name: pick, size: Math.floor(50e6 + Math.random()*900e6) }]);
  };
  return (
    <div
      className={"dropzone" + (drag ? " dragging" : "")}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={onDrop}
      onClick={onClick}
    >
      <input ref={inputRef} type="file" multiple accept="video/*" style={{display:"none"}} onChange={onPick} />
      <div className="dropzone-icon"><Icon name="upload" size={20}/></div>
      <h2>拖拽视频到此处上传</h2>
      <p>或 <span className="accent">点击浏览</span> · 支持批量 · 单文件最大 5GB</p>
      <div className="dropzone-formats">
        {["MP4","MOV","AVI","MKV","WEBM","FLV","TS","WMV"].map(f => (
          <span key={f} className="format-chip">{f}</span>
        ))}
      </div>
    </div>
  );
};

const ImportActions = ({ onAdd }) => {
  const fakeFiles = [
    "宣发-2024Q4-主推视频.mov",
    "活动直播-回放-1015.mp4",
    "课程-第3讲-原始素材.mkv",
    "产品演示-横版.avi",
    "短视频-竖屏-9x16.webm",
    "发布会-主舞台-机位A.mp4",
    "客户访谈-原片-RAW.mxf",
  ];
  const addSample = () => {
    onAdd([{ name: fakeFiles[Math.floor(Math.random()*fakeFiles.length)], size: Math.floor(50e6 + Math.random()*900e6) }]);
  };
  const importFolder = () => {
    const batch = fakeFiles.slice(0, 3 + Math.floor(Math.random()*3)).map(name => ({
      name, size: Math.floor(50e6 + Math.random()*900e6),
    }));
    onAdd(batch);
  };
  return (
    <div className="import-actions">
      <Btn size="sm" icon="folder" onClick={importFolder}>导入整个文件夹</Btn>
      <Btn size="sm" variant="ghost" icon="plus" onClick={addSample}>添加示例文件</Btn>
    </div>
  );
};

const FileRow = ({ file, onCancel, onRetry, onRemove, onShowLog }) => {
  const isActive = ["converting","uploading","analyzing","uploading_cdn"].includes(file.status);
  const isDone = file.status === "done" || file.status === "uploaded";
  const isFailed = file.status === "failed";
  const ext = (file.name.split(".").pop() || "").toUpperCase().slice(0,4);

  const statusText = {
    queued:        "排队中",
    uploading:     "读取中",
    analyzing:     "解析中",
    converting:    `转码中 · ${file.fps || 0} fps`,
    uploading_cdn: `上传 CDN · ${Math.floor(file.uploadProgress || 0)}%`,
    done:          "已完成",
    uploaded:      "已上传",
    failed:        "失败",
  }[file.status] || file.status;

  return (
    <div className={`file-row ${isActive ? "active" : ""} ${isDone ? "done" : ""} ${isFailed ? "failed" : ""}`}>
      <div className={`file-thumb ${isDone ? "done" : ""} ${isFailed ? "failed" : ""}`}>
        {isDone ? <Icon name="check" size={14}/> : isFailed ? <Icon name="x" size={14}/> : ext}
      </div>
      <div className="file-body">
        <div className="file-name">{file.name}</div>
        <div className="file-meta">
          <span>{formatBytes(file.size)}</span>
          <span className="sep">·</span>
          <span>{file.duration || "—"}</span>
          <span className="sep">·</span>
          <span>{file.resolution || "1920×1080"}</span>
          <span className="sep">·</span>
          <span className={`status ${file.status}`}>{statusText}</span>
          {isDone && file.outputSize && (
            <>
              <span className="sep">·</span>
              <span>压缩率 {file.compression}%</span>
            </>
          )}
          {isActive && file.eta != null && (
            <>
              <span className="sep">·</span>
              <span>剩余 {formatTime(file.eta)}</span>
            </>
          )}
        </div>
      </div>
      <div className="file-actions">
        {isActive && (
          <>
            <Btn variant="icon" icon="info" title="查看日志" onClick={() => onShowLog(file)} />
            <span className="file-pct">{Math.floor(file.status === "uploading_cdn" ? file.uploadProgress : file.progress)}%</span>
            <Btn variant="icon" icon="x" title="取消" onClick={() => onCancel(file.id)} />
          </>
        )}
        {isDone && (
          <>
            <Btn variant="icon" icon="info" title="查看日志" onClick={() => onShowLog(file)} />
            <Btn size="sm" icon="eye">预览</Btn>
            <Btn size="sm" variant="primary" icon="copy">复制 URL</Btn>
          </>
        )}
        {isFailed && (
          <>
            <Btn size="sm" icon="refresh" onClick={() => onRetry(file.id)}>重试</Btn>
            <Btn variant="icon" icon="trash" onClick={() => onRemove(file.id)} />
          </>
        )}
        {file.status === "queued" && (
          <Btn variant="icon" icon="trash" onClick={() => onRemove(file.id)} />
        )}
      </div>
      {isActive && <div className="progress" style={{ width: `${file.status === "uploading_cdn" ? (file.uploadProgress||0) : file.progress}%` }} />}
      {isDone && <div className="progress" style={{ width: "100%" }} />}
      {isFailed && <div className="progress" style={{ width: "100%" }} />}
    </div>
  );
};

const SettingsPanel = ({ config, setConfig, queueStats, onStartAll }) => {
  const update = (patch) => setConfig({ ...config, ...patch });
  const toggleRendition = (name) => {
    const set = new Set(config.renditions);
    if (set.has(name)) set.delete(name); else set.add(name);
    update({ renditions: Array.from(set) });
  };

  const totalBw = config.renditions
    .map(n => RENDITIONS.find(r => r.name === n)?.bw || 0)
    .reduce((a,b) => a+b, 0);

  return (
    <>
      <div className="panel">
        <div className="panel-head">
          <h3>输出格式</h3>
          <span className="panel-pill live">HLS · M3U8</span>
        </div>
        <div className="field">
          <label>编码器</label>
          <Segmented
            value={config.codec}
            onChange={(v) => update({ codec: v })}
            options={[
              { value: "h264", label: "H.264" },
              { value: "h265", label: "H.265" },
              { value: "av1",  label: "AV1" },
            ]}
          />
        </div>
        <div className="field">
          <label>切片时长 <span className="hint">{config.segment}s</span></label>
          <Segmented
            value={config.segment}
            onChange={(v) => update({ segment: v })}
            options={[
              { value: 4, label: "4s" },
              { value: 6, label: "6s" },
              { value: 10, label: "10s" },
            ]}
          />
        </div>
        <div className="field">
          <label>音频</label>
          <select className="select" value={config.audio} onChange={(e) => update({ audio: e.target.value })}>
            <option value="aac-128">AAC · 128 kbps · 44.1 kHz</option>
            <option value="aac-192">AAC · 192 kbps · 48 kHz</option>
            <option value="aac-64">AAC · 64 kbps · 单声道</option>
            <option value="copy">保持源音轨</option>
          </select>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h3>码率方案</h3>
          <span className="panel-pill">自适应</span>
        </div>
        <div className="renditions">
          {RENDITIONS.map(r => {
            const on = config.renditions.includes(r.name);
            return (
              <label key={r.name} className={"rendition" + (on ? " on" : "")}>
                <input type="checkbox" checked={on} onChange={() => toggleRendition(r.name)} />
                <span className="name">{r.name} <span className="bw">· {r.width}×{r.height}</span></span>
                <span className="bw">{(r.bw/1000).toFixed(1)} Mbps</span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="panel">
        <div className="panel-head"><h3>高级</h3></div>
        <label className="check-row">
          <input type="checkbox" checked={config.encrypt} onChange={(e) => update({ encrypt: e.target.checked })} />
          <div className="check-text">
            <div className="t1">AES-128 加密</div>
            <div className="t2">为切片生成密钥并嵌入 #EXT-X-KEY</div>
          </div>
        </label>
        <label className="check-row">
          <input type="checkbox" checked={config.fastStart} onChange={(e) => update({ fastStart: e.target.checked })} />
          <div className="check-text">
            <div className="t1">硬件加速</div>
            <div className="t2">使用 NVENC / VideoToolbox 转码</div>
          </div>
        </label>
        <label className="check-row">
          <input type="checkbox" checked={config.thumbnails} onChange={(e) => update({ thumbnails: e.target.checked })} />
          <div className="check-text">
            <div className="t1">生成预览缩略图</div>
            <div className="t2">每 10 秒一张 WebVTT 缩略图轨</div>
          </div>
        </label>
      </div>

      <div className="panel">
        <div className="panel-head"><h3>输出预览</h3></div>
        <div className="output-preview">
          <div><span className="k">主清单 </span><span className="v">master.m3u8</span></div>
          <div><span className="k">编码 </span><span className="v">{config.codec.toUpperCase()}</span> <span className="k">/ 切片 </span><span className="v">{config.segment}s</span></div>
          <div><span className="k">码率 </span><span className="h">{(totalBw/1000).toFixed(1)} Mbps</span> <span className="k">总和</span></div>
          <div><span className="k">输出 </span><span className="v">{config.renditions.length}</span><span className="k"> 个清晰度档位</span></div>
        </div>
      </div>

      <div className="sidebar-cta">
        <div className="cta-summary">
          <span>队列待处理</span>
          <span className="v">{queueStats.pending} 个 · {formatBytes(queueStats.totalBytes)}</span>
        </div>
        <Btn variant="accent" icon="convert" onClick={onStartAll} disabled={queueStats.pending === 0}>
          开始转码 ({queueStats.pending})
        </Btn>
      </div>
    </>
  );
};

Object.assign(window, { Dropzone, FileRow, SettingsPanel, ImportActions, RENDITIONS });
