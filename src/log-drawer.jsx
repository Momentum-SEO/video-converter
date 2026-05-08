import React, { useEffect, useRef } from "react";
import { Icon, Btn, formatTime } from "./components.jsx";

export const Sparkline = ({ data, width = 80, height = 20 }) => {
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
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
};

export const LogDrawer = ({ file, lines, onClose }) => {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [lines]);
  if (!file) return null;
  const list = (lines || []).slice(-500);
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
          <div className="meta-cell"><div className="k">分辨率</div><div className="v">{file.resolution || "—"}</div></div>
          <div className="meta-cell"><div className="k">时长</div><div className="v">{file.duration || "—"}</div></div>
          <div className="meta-cell"><div className="k">FPS</div><div className="v">{file.fps || "—"}</div></div>
          <div className="meta-cell"><div className="k">进度</div><div className="v">{Math.floor(file.progress || 0)}%</div></div>
          <div className="meta-cell">
            <div className="k">瞬时码率</div>
            <div className="v" style={{display: "flex", alignItems: "center", gap: 8}}>
              <span style={{color: "var(--accent)"}}>
                <Sparkline data={file.bitrateHistory || []} width={80} height={20}/>
              </span>
              <span style={{fontFamily: "var(--font-mono)", fontSize: 11}}>
                {file.bitrate ? `${file.bitrate.toFixed(1)} kbps` : "—"}
              </span>
            </div>
          </div>
        </div>
        <div className="drawer-log" ref={ref}>
          {list.length === 0 && (
            <div style={{padding: 24, textAlign: "center", color: "var(--text-3)"}}>
              {file.status === "queued" ? "排队中，等待开始转码…" : "暂无日志输出"}
            </div>
          )}
          {list.map((l, i) => {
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
          <Btn size="sm" icon="copy" onClick={() => navigator.clipboard.writeText(list.join("\n"))}>复制全部</Btn>
          <div style={{flex: 1}}/>
          <Btn size="sm" variant="ghost" onClick={onClose}>关闭</Btn>
        </div>
      </div>
    </div>
  );
};

export const DiskBanner = ({ free, required }) => {
  const ratio = free / Math.max(0.01, required);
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
    </div>
  );
};
