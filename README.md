# Streamline · 视频转 M3U8

视频文件转 HLS / M3U8 多码率切片的桌面应用，基于 **Tauri 2 + React 19 + Vite + 静态 ffmpeg**。

- 真实转码（不是 mock）：调用 ffmpeg sidecar，进度从 stderr 解析后通过事件回推到前端
- 自适应码率（ABR）：1080p / 720p / 480p / 360p 任选，单次 ffmpeg 调用同时输出
- 体积小：app 本体 + ffmpeg sidecar ≈ 60 MB
- 离线可用，所有数据在本机，不上传任何服务

## 架构

```
+--------------------+     invoke / event      +-----------------------+
| React + Vite (UI)  | <---------------------> | Rust (Tauri commands) |
| src/*.jsx          |                         | src-tauri/src/lib.rs  |
+--------------------+                         +----------+------------+
                                                          |
                                                          v
                                          ffmpeg sidecar (binaries/)
```

- 前端走 `@tauri-apps/api` 的 `invoke('convert', { options })`
- 后端用 `tauri-plugin-shell` 启动 sidecar `ffmpeg`，按 `-var_stream_map` 输出多个清晰度 + master.m3u8
- 进度事件 `convert-progress` / 日志事件 `convert-log` 持续 emit

## 目录结构

```
video-converter/
├─ src/                    前端 React 源
│  ├─ App.jsx              根组件 + 状态机 + 队列管理
│  ├─ components.jsx       Icon / Btn / Segmented / Toggle / 格式化函数
│  ├─ conversion.jsx       Dropzone / FileRow / SettingsPanel
│  ├─ views.jsx            HistoryView / PreferencesView
│  ├─ log-drawer.jsx       LogDrawer / Sparkline / DiskBanner
│  ├─ bridge.js            Tauri invoke / event / dialog 包装
│  ├─ main.jsx             入口
│  └─ styles.css           全局样式（OKLCH token）
├─ src-tauri/              Rust 后端
│  ├─ src/lib.rs           convert / cancel_convert / probe_input 命令
│  ├─ Cargo.toml
│  ├─ tauri.conf.json      app 元信息 + sidecar 声明
│  ├─ capabilities/default.json  权限策略（dialog / fs / shell:execute）
│  └─ binaries/            ffmpeg sidecar（gitignored，由 scripts 下载）
├─ scripts/
│  └─ download-ffmpeg.sh   下载并放置 ffmpeg sidecar
├─ .github/workflows/
│  └─ release.yml          tag 触发 macOS arm64/x64 + Windows x64 同时打包
├─ prototype/              纯静态原型（保留作 UI 参考，无构建）
└─ package.json            React 依赖与 npm 脚本
```

## 本地开发

依赖：
- Node 20+ / npm
- Rust **1.88+**（Tauri 2 依赖，brew 的 1.87 不够；用 rustup 装）

```bash
# 一次性环境
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
. "$HOME/.cargo/env"

# 项目首次：装依赖 + 拉 ffmpeg sidecar
npm ci
./scripts/download-ffmpeg.sh   # 自动检测当前平台

# 开发模式（热更新）
npm run tauri dev
```

## 打包发布

### macOS（本地）

```bash
npm run tauri build
# 产物：src-tauri/target/release/bundle/dmg/VideoConverter_*.dmg
```

### 跨平台（CI 推荐）

把代码 push 到 GitHub，打 tag 触发：

```bash
git tag v0.1.0 && git push origin v0.1.0
```

`.github/workflows/release.yml` 会在 macOS arm64 / macOS x86_64 / Windows x86_64 三个 runner 上并行构建：
- 自动下载对应平台的 ffmpeg sidecar
- 用 `tauri-action` 出 `.dmg` / `.msi` 并草稿到 GitHub Release
- 你审核后点 publish 即可分发

## 用法

1. 启动后第一次先到「设置」选择本地输出目录
2. 「转换」标签：拖入或点击选择视频文件
3. 右侧调整编码器 / 切片时长 / 音频 / 清晰度档位
4. 点「开始转码」，每个文件会出现进度条；点 ⓘ 看 ffmpeg 实时日志
5. 完成后输出位于 `<输出目录>/<文件名>/master.m3u8`，自动复制路径到剪贴板

## 已实现 / 待实现

- ✅ 多清晰度 ABR HLS（同一 ffmpeg 调用并行编码）
- ✅ 实时 fps / 码率 / ETA / speed
- ✅ 取消任务（杀 ffmpeg 进程）
- ✅ 失败重试
- ✅ 历史归档（localStorage 持久化）
- ✅ 主题切换（OKLCH，浅 / 深）
- ⏳ AES-128 加密（HLS encryption）
- ⏳ 缩略图轨（WebVTT thumbnails）
- ⏳ 硬件加速（VideoToolbox / NVENC）— 当前 sidecar 为软编 ffmpeg
- ⏳ 上传到 OSS / S3 / 七牛

## 已知限制

- 当前 ffmpeg sidecar 是 v6.0 软编版本（来自 [eugeneware/ffmpeg-static](https://github.com/eugeneware/ffmpeg-static)），不含硬件加速。要硬编请替换为 BtbN / static-ffmpeg-builds 的对应平台二进制。
- macOS 的 .dmg 没有签名 / 公证，首次启动需「右键 → 打开 → 仍要打开」。生产分发请配置 Apple Developer ID。

## 许可

未指定。如需开源请补充 LICENSE。
