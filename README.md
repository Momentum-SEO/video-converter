# 视频转 M3U8 (Streamline)

视频文件转 HLS / M3U8 多码率切片的桌面端工具原型。当前为 React + Babel standalone 静态前端，转码流程为 mock，方便迭代 UI 与交互。

## 功能

- **转换**：拖拽 / 选择视频入队，配置编码器、切片时长、音频、码率档位、AES-128、硬件加速、缩略图
- **历史**：归档已完成任务，支持复制 URL、下载、打开目录
- **设置**：输出目录、CDN 前缀、命名规则、并行任务数、自动上传、删除原片、桌面通知
- **日志抽屉**：实时 FFmpeg 模拟日志、瞬时码率 sparkline
- **磁盘空间预警**：根据队列估算占用提示
- **Tweaks 面板**：浅 / 深色切换、主题色调（OKLCH hue 0-360）、6 个预设色

## 运行

任意一种方式即可，需要 HTTP 服务（`file://` 下 Babel `script src` 受 CORS 限制无法工作）：

```bash
# 方式 1：脚本
./serve.sh

# 方式 2：python
python3 -m http.server 5174

# 方式 3：node
npx http-server -p 5174
```

然后访问 <http://localhost:5174/>。

## 文件结构

```
index.html          入口，加载 React/Babel CDN 与各 jsx
styles.css          全局 OKLCH 设计 token 与组件样式
app.jsx             根组件、状态机、转码模拟器
components.jsx      Icon、Btn、Segmented、Toggle、format helpers
conversion.jsx      Dropzone、ImportActions、FileRow、SettingsPanel
views.jsx           HistoryView、PreferencesView
log-drawer.jsx      LogDrawer、Sparkline、DiskBanner
tweaks-panel.jsx    Tweaks 浮层（claude.ai design 环境互通）
handoff.html        技术交付文档（独立页）
```

## 后续可做

- 接入 ffmpeg.wasm 或后端 ffmpeg 服务做真实转码
- 用 Vite 重构，拆分组件、加 TS、按需打包
- 增加对接 OSS / S3 / 七牛 等 CDN 上传 SDK
- i18n（当前 zh-CN 硬编码）
