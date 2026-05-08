import React from "react";
import { Icon, Btn, Toggle, formatBytes } from "./components.jsx";
import { pickDirectory, openInFolder } from "./bridge.js";

export const HistoryView = ({ items, onClear, onCopyUrl, onReveal }) => {
  if (!items.length) {
    return (
      <div className="empty">
        <div className="em-mark"><Icon name="history"/></div>
        <h4>暂无历史记录</h4>
        <p>已完成的转码任务会出现在这里</p>
      </div>
    );
  }
  return (
    <>
      <div className="section-head">
        <h3>历史记录</h3>
        <span className="count">{items.length} 条</span>
        <div className="head-actions">
          <Btn size="sm" icon="trash" onClick={onClear}>清空</Btn>
        </div>
      </div>
      <table className="history-table">
        <thead>
          <tr>
            <th style={{width: "36%"}}>文件</th>
            <th>源格式</th>
            <th>清晰度</th>
            <th>大小</th>
            <th>耗时</th>
            <th>完成时间</th>
            <th>状态</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {items.map(it => (
            <tr key={it.id}>
              <td>
                <div className="name-cell">
                  <div className={`file-thumb ${it.status === "done" ? "done" : "failed"}`}>
                    {it.status === "done" ? <Icon name="check" size={12}/> : <Icon name="x" size={12}/>}
                  </div>
                  <div style={{minWidth: 0}}>
                    <div style={{fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"}}>{it.name}</div>
                    <div className="mono" style={{fontSize: 10, color: "var(--text-3)"}}>{it.outputPath}</div>
                  </div>
                </div>
              </td>
              <td className="mono">{it.sourceFormat}</td>
              <td className="mono">{(it.renditions || []).join(", ")}</td>
              <td className="mono">{formatBytes(it.size)} → {formatBytes(it.outputSize || 0)}</td>
              <td className="mono">{it.elapsed}</td>
              <td className="mono">{it.completedAt}</td>
              <td>
                {it.status === "done"
                  ? <span className="tag success"><span className="dot"/>成功</span>
                  : <span className="tag failed"><span className="dot"/>失败</span>}
              </td>
              <td>
                <div style={{display: "flex", gap: 2, justifyContent: "flex-end"}}>
                  <Btn variant="icon" icon="copy" title="复制路径" onClick={() => onCopyUrl(it)} />
                  <Btn variant="icon" icon="folder" title="打开目录" onClick={() => onReveal(it.outputPath)} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
};

export const PreferencesView = ({ prefs, setPrefs }) => {
  const update = (patch) => setPrefs({ ...prefs, ...patch });
  const pickOutDir = async () => {
    const dir = await pickDirectory();
    if (dir) update({ outputDir: dir });
  };
  return (
    <div style={{maxWidth: 720}}>
      <div className="section-head" style={{marginTop: 0}}>
        <h3>偏好设置</h3>
      </div>

      <div className="settings-section">
        <h4>输出位置</h4>
        <p className="desc">所有转码结果默认保存到此目录</p>
        <div className="settings-row">
          <div className="label">本地输出目录<span className="sub">点击修改</span></div>
          <div className="control">
            <Btn icon="folder" onClick={pickOutDir}>{prefs.outputDir || "选择目录…"}</Btn>
          </div>
        </div>
        <div className="settings-row">
          <div className="label">CDN 路径前缀<span className="sub">用于生成可访问的 m3u8 URL（写入剪贴板时使用）</span></div>
          <div className="control">
            <input className="input" style={{width: 320}} value={prefs.cdnPrefix} onChange={(e) => update({ cdnPrefix: e.target.value })} />
          </div>
        </div>
      </div>

      <div className="settings-section">
        <h4>转码行为</h4>
        <p className="desc">影响整体队列吞吐与系统负载</p>
        <div className="settings-row">
          <div className="label">最大并行任务<span className="sub">建议不超过 CPU 核心数</span></div>
          <div className="control">
            <select className="select" style={{width: 100}} value={prefs.parallel} onChange={(e) => update({ parallel: +e.target.value })}>
              {[1,2,3,4].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
        </div>
        <div className="settings-row">
          <div className="label">完成后复制路径<span className="sub">把 master.m3u8 路径写到剪贴板</span></div>
          <div className="control"><Toggle value={prefs.autoCopy} onChange={(v) => update({ autoCopy: v })} /></div>
        </div>
        <div className="settings-row">
          <div className="label">完成时通知<span className="sub">桌面通知</span></div>
          <div className="control"><Toggle value={prefs.notify} onChange={(v) => update({ notify: v })} /></div>
        </div>
      </div>

      <div className="settings-section">
        <h4>关于</h4>
        <p className="desc">基于 FFmpeg 6.0 · libx264 / libx265 / libaom-av1（取决于 ffmpeg 编译）</p>
        <div className="settings-row">
          <div className="label">版本</div>
          <div className="control mono" style={{fontFamily: "var(--font-mono)", color: "var(--text-2)", fontSize: 12}}>v0.1.0 · Tauri 2 · React 19</div>
        </div>
      </div>
    </div>
  );
};
