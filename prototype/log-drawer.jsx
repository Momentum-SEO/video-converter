// FFmpeg log drawer + bitrate sparkline.

const Sparkline = ({ data, width = 80, height = 20, stroke = "currentColor" }) => {
  if (!data || data.length < 2) return <svg width={width} height={height}/>;
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const range = Math.max(0.001, max - min);
  const step = width / (data.length - 1);
  const path = data.map((v, i) => {
    const x = i * step;
    const y = height - ((v - min) / range) * (height - 2) - 1;
    return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  return (
    <svg width={width} height={height} style={{display: "block"}}>
      <path d={path} fill="none" stroke={stroke} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
};

const fakeLogLines = (file, progress) => {
  const lines = [
    `ffmpeg version 6.1 Copyright (c) 2000-2024 the FFmpeg developers`,
    `  built with Apple clang version 15.0.0 (clang-1500.3.9.4)`,
    `  configuration: --enable-videotoolbox --enable-libx264 --enable-libx265`,
    `Input #0, mov,mp4,m4a,3gp,3g2,mj2, from '${file.name}':`,
    `  Metadata:`,
    `    major_brand     : isom`,
    `    creation_time   : 2026-05-08T11:42:18.000000Z`,
    `  Duration: 00:${file.duration || "03:24"}.00, start: 0.000000, bitrate: 12384 kb/s`,
    `  Stream #0:0(und): Video: h264 (High), yuv420p, ${file.resolution || "1920x1080"}, 12120 kb/s, 29.97 fps`,
    `  Stream #0:1(und): Audio: aac (LC), 48000 Hz, stereo, fltp, 256 kb/s`,
    `Stream mapping:`,
    `  Stream #0:0 -> #0:0 (h264 → h264 (h264_videotoolbox))`,
    `  Stream #0:0 -> #1:0 (h264 → h264 (h264_videotoolbox))`,
    `  Stream #0:0 -> #2:0 (h264 → h264 (h264_videotoolbox))`,
    `  Stream #0:1 -> #0:1 (aac → aac native)`,
    `Press [q] to stop, [?] for help`,
    `Output #0, hls, to 'output_0.m3u8':`,
    `  Stream #0:0: Video: h264 (h264_videotoolbox), yuv420p, 1920x1080, q=-1--1, 5000 kb/s, 29.97 fps`,
    `  Stream #0:1: Audio: aac, 48000 Hz, stereo, fltp, 128 kb/s`,
    `Output #1, hls, to 'output_1.m3u8':`,
    `  Stream #1:0: Video: h264 (h264_videotoolbox), yuv420p, 1280x720, q=-1--1, 2800 kb/s, 29.97 fps`,
  ];
  // append progress lines
  const pct = Math.floor(progress);
  for (let p = 1; p <= Math.min(pct, 99); p += 3) {
    const frame = Math.floor(p * 18.5);
    const fps = 24 + Math.floor(Math.random() * 80);
    const time = formatTime((p / 100) * 204);
    const bitrate = (4500 + Math.random() * 800).toFixed(1);
    const speed = (1.2 + Math.random() * 1.5).toFixed(2);
    lines.push(`frame=${String(frame).padStart(5)} fps=${String(fps).padStart(3)} q=24.0 size=  ${(p*42).toFixed(0)}kB time=00:${time} bitrate=${bitrate}kbits/s speed=${speed}x`);
  }
  return lines;
};

const LogDrawer = ({ file, onClose }) => {
  const ref = useRef(null);
  if (!file) return null;
  const lines = fakeLogLines(file, file.progress || 100);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [file]);
  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <div>
            <div style={{fontSize: 11, color: "var(--text-3)", textTransform: "uppercase", letterSpacing: "0.08em"}}>FFmpeg 日志</div>
            <div style={{fontWeight: 600, fontSize: 14, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 480}}>{file.name}</div>
          </div>
          <Btn variant="icon" icon="x" onClick={onClose}/>
        </div>
        <div className="drawer-meta">
          <div className="meta-cell"><div className="k">状态</div><div className="v">{file.status}</div></div>
          <div className="meta-cell"><div className="k">分辨率</div><div className="v">{file.resolution}</div></div>
          <div className="meta-cell"><div className="k">时长</div><div className="v">{file.duration}</div></div>
          <div className="meta-cell"><div className="k">FPS</div><div className="v">{file.fps || "—"}</div></div>
          <div className="meta-cell"><div className="k">进度</div><div className="v">{Math.floor(file.progress)}%</div></div>
          <div className="meta-cell">
            <div className="k">瞬时码率</div>
            <div className="v" style={{display: "flex", alignItems: "center", gap: 8}}>
              <span style={{color: "var(--accent)"}}>
                <Sparkline data={file.bitrateHistory || [4.2, 4.8, 5.1, 4.6, 5.3, 4.9, 5.0, 5.4, 4.7, 5.2]} width={80} height={20}/>
              </span>
              <span style={{fontFamily: "var(--font-mono)", fontSize: 11}}>5.1 Mbps</span>
            </div>
          </div>
        </div>
        <div className="drawer-log" ref={ref}>
          {lines.map((l, i) => {
            const isFrame = l.startsWith("frame=");
            const isInput = l.startsWith("Input") || l.startsWith("Output") || l.startsWith("Stream");
            return (
              <div key={i} className={"log-line" + (isFrame ? " frame" : "") + (isInput ? " io" : "")}>
                <span className="ln">{String(i+1).padStart(3, "0")}</span>
                <span>{l}</span>
              </div>
            );
          })}
        </div>
        <div className="drawer-foot">
          <Btn size="sm" icon="copy">复制全部</Btn>
          <Btn size="sm" icon="download">导出 .log</Btn>
          <div style={{flex: 1}}/>
          <Btn size="sm" variant="ghost" onClick={onClose}>关闭</Btn>
        </div>
      </div>
    </div>
  );
};

const DiskBanner = ({ free, required }) => {
  const ratio = free / required;
  const ok = ratio > 1.5;
  const warn = ratio > 1.0 && ratio <= 1.5;
  const bad = ratio <= 1.0;
  return (
    <div className={"disk-banner " + (bad ? "bad" : warn ? "warn" : "ok")}>
      <div className="db-icon">
        <Icon name={bad ? "info" : warn ? "info" : "check"} size={14}/>
      </div>
      <div className="db-body">
        <div className="db-title">
          {bad ? "磁盘空间不足" : warn ? "磁盘空间偏低" : "磁盘空间充足"}
          <span className="db-sub">输出目录可用 <b>{free.toFixed(1)} GB</b> · 当前队列预估占用 <b>{required.toFixed(1)} GB</b></span>
        </div>
      </div>
      <Btn size="sm" variant="ghost" icon="folder">更换目录</Btn>
    </div>
  );
};

Object.assign(window, { Sparkline, LogDrawer, DiskBanner });
