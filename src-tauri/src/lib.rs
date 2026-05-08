use std::path::PathBuf;
use std::sync::Mutex;
use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_shell::process::{CommandChild, CommandEvent};
use tauri_plugin_shell::ShellExt;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConvertOptions {
    pub id: String,
    pub input_path: String,
    pub output_dir: String,
    pub codec: String,
    pub segment: u32,
    pub audio: String,
    pub renditions: Vec<String>,
    pub encrypt: bool,
    pub fast_start: bool,
    pub thumbnails: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProgressEvent {
    pub id: String,
    pub stage: String,
    pub progress: f32,
    pub fps: u32,
    pub bitrate_kbps: f32,
    pub speed: f32,
    pub eta_sec: f32,
    pub time_sec: f32,
    pub log_line: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ConvertResult {
    pub id: String,
    pub status: String,
    pub output_path: String,
    pub output_size: u64,
    pub elapsed_sec: f32,
}

#[derive(Default)]
struct ProcRegistry(Mutex<HashMap<String, CommandChild>>);

fn rendition_spec(name: &str) -> Option<(u32, u32, u32)> {
    // (width, height, video_bitrate_kbps)
    match name {
        "1080p" => Some((1920, 1080, 5000)),
        "720p"  => Some((1280, 720,  2800)),
        "480p"  => Some((854,  480,  1400)),
        "360p"  => Some((640,  360,  800)),
        _ => None,
    }
}

fn codec_arg(codec: &str) -> &'static str {
    match codec {
        "h265" => "libx265",
        "av1"  => "libaom-av1",
        _ => "libx264",
    }
}

fn audio_args(audio: &str) -> Vec<String> {
    match audio {
        "copy" => vec!["-c:a".into(), "copy".into()],
        "aac-192" => vec!["-c:a".into(), "aac".into(), "-b:a".into(), "192k".into()],
        "aac-64"  => vec!["-c:a".into(), "aac".into(), "-b:a".into(), "64k".into(), "-ac".into(), "1".into()],
        _ => vec!["-c:a".into(), "aac".into(), "-b:a".into(), "128k".into()],
    }
}

fn parse_progress_line(line: &str) -> Option<(u32, f32, f32, f32)> {
    // Parse: "frame= 1234 fps= 56 q=24.0 size= 4242kB time=00:01:23.45 bitrate=5000.0kbits/s speed=1.23x"
    // Returns (fps, time_sec, bitrate_kbps, speed)
    if !line.contains("frame=") || !line.contains("time=") {
        return None;
    }
    let mut fps = 0u32;
    let mut time_sec = 0.0f32;
    let mut bitrate = 0.0f32;
    let mut speed = 0.0f32;
    for part in line.split_whitespace() {
        if let Some(v) = part.strip_prefix("fps=") {
            fps = v.parse().unwrap_or(0);
        } else if let Some(v) = part.strip_prefix("time=") {
            // hh:mm:ss.ms
            let segs: Vec<&str> = v.split(':').collect();
            if segs.len() == 3 {
                let h: f32 = segs[0].parse().unwrap_or(0.0);
                let m: f32 = segs[1].parse().unwrap_or(0.0);
                let s: f32 = segs[2].parse().unwrap_or(0.0);
                time_sec = h * 3600.0 + m * 60.0 + s;
            }
        } else if let Some(v) = part.strip_prefix("bitrate=") {
            bitrate = v.trim_end_matches("kbits/s").parse().unwrap_or(0.0);
        } else if let Some(v) = part.strip_prefix("speed=") {
            speed = v.trim_end_matches('x').parse().unwrap_or(0.0);
        }
    }
    Some((fps, time_sec, bitrate, speed))
}

fn parse_duration_line(line: &str) -> Option<f32> {
    // "  Duration: 00:03:24.50, start: ..."
    let trimmed = line.trim_start();
    let rest = trimmed.strip_prefix("Duration:")?;
    let dur_str = rest.split(',').next()?.trim();
    let segs: Vec<&str> = dur_str.split(':').collect();
    if segs.len() != 3 {
        return None;
    }
    let h: f32 = segs[0].parse().ok()?;
    let m: f32 = segs[1].parse().ok()?;
    let s: f32 = segs[2].parse().ok()?;
    Some(h * 3600.0 + m * 60.0 + s)
}

fn build_ffmpeg_args(opts: &ConvertOptions, input: &str, out_dir: &PathBuf) -> Vec<String> {
    let codec = codec_arg(&opts.codec);
    let mut renditions: Vec<(String, u32, u32, u32)> = opts
        .renditions
        .iter()
        .filter_map(|n| rendition_spec(n).map(|(w, h, b)| (n.clone(), w, h, b)))
        .collect();
    if renditions.is_empty() {
        renditions.push(("720p".into(), 1280, 720, 2800));
    }
    let n = renditions.len();

    let mut args: Vec<String> = Vec::new();
    args.push("-y".into());
    args.push("-i".into());
    args.push(input.into());

    // Video filter graph: split into N streams + scale each
    let split_outs: Vec<String> = (0..n).map(|i| format!("[v{i}]")).collect();
    let scaled_outs: Vec<String> = (0..n).map(|i| format!("[v{i}out]")).collect();
    let mut filter = format!("[0:v]split={n}{};", split_outs.join(""));
    for (i, (_, w, h, _)) in renditions.iter().enumerate() {
        filter.push_str(&format!("{}scale={w}:{h}{}", split_outs[i], scaled_outs[i]));
        if i + 1 < n {
            filter.push(';');
        }
    }
    args.push("-filter_complex".into());
    args.push(filter);

    // Per-rendition video maps
    for (i, (_, _, _, br)) in renditions.iter().enumerate() {
        args.push("-map".into());
        args.push(scaled_outs[i].clone());
        args.push(format!("-c:v:{i}"));
        args.push(codec.into());
        args.push(format!("-b:v:{i}"));
        args.push(format!("{}k", br));
        args.push(format!("-maxrate:v:{i}"));
        args.push(format!("{}k", (*br as f32 * 1.07) as u32));
        args.push(format!("-bufsize:v:{i}"));
        args.push(format!("{}k", br * 2));
    }

    // Audio: map source audio N times so each variant has its own track
    let audio_codec_args = audio_args(&opts.audio);
    for _ in 0..n {
        args.push("-map".into());
        args.push("a:0".into());
    }
    args.extend(audio_codec_args);

    // HLS settings
    args.push("-f".into());
    args.push("hls".into());
    args.push("-hls_time".into());
    args.push(opts.segment.to_string());
    args.push("-hls_playlist_type".into());
    args.push("vod".into());
    args.push("-hls_flags".into());
    args.push("independent_segments".into());
    args.push("-master_pl_name".into());
    args.push("master.m3u8".into());

    let var_map: Vec<String> = (0..n).map(|i| format!("v:{i},a:{i}")).collect();
    args.push("-var_stream_map".into());
    args.push(var_map.join(" "));

    let seg_pattern = out_dir.join("stream_%v").join("data%03d.ts");
    let stream_pattern = out_dir.join("stream_%v.m3u8");
    args.push("-hls_segment_filename".into());
    args.push(seg_pattern.to_string_lossy().into_owned());
    args.push(stream_pattern.to_string_lossy().into_owned());

    args
}

#[tauri::command]
async fn convert(
    app: AppHandle,
    proc: State<'_, ProcRegistry>,
    options: ConvertOptions,
) -> Result<ConvertResult, String> {
    let started = std::time::Instant::now();
    let input = options.input_path.clone();
    let id = options.id.clone();
    let stem = std::path::Path::new(&input)
        .file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| "output".into());
    let out_dir = PathBuf::from(&options.output_dir).join(&stem);
    std::fs::create_dir_all(&out_dir).map_err(|e| format!("创建输出目录失败: {e}"))?;
    // Pre-create per-rendition subdirs (ffmpeg won't auto-mkdir for hls_segment_filename)
    let mut idx = 0;
    for r in &options.renditions {
        if rendition_spec(r).is_some() {
            std::fs::create_dir_all(out_dir.join(format!("stream_{idx}")))
                .map_err(|e| format!("创建子目录失败: {e}"))?;
            idx += 1;
        }
    }
    if idx == 0 {
        std::fs::create_dir_all(out_dir.join("stream_0"))
            .map_err(|e| format!("创建子目录失败: {e}"))?;
    }

    let args = build_ffmpeg_args(&options, &input, &out_dir);

    let sidecar = app
        .shell()
        .sidecar("ffmpeg")
        .map_err(|e| format!("找不到 ffmpeg sidecar: {e}"))?
        .args(args);

    let (mut rx, child) = sidecar.spawn().map_err(|e| format!("启动 ffmpeg 失败: {e}"))?;

    proc.0.lock().unwrap().insert(id.clone(), child);

    let mut total_dur: f32 = 0.0;
    let mut last_progress_emit = std::time::Instant::now();

    while let Some(event) = rx.recv().await {
        match event {
            CommandEvent::Stdout(bytes) => {
                let line = String::from_utf8_lossy(&bytes).to_string();
                let _ = app.emit(
                    "convert-log",
                    serde_json::json!({"id": id, "line": line}),
                );
            }
            CommandEvent::Stderr(bytes) => {
                let line = String::from_utf8_lossy(&bytes).to_string();
                if total_dur == 0.0 {
                    if let Some(d) = parse_duration_line(&line) {
                        total_dur = d;
                    }
                }
                if let Some((fps, time_sec, bitrate, speed)) = parse_progress_line(&line) {
                    let prog = if total_dur > 0.0 {
                        (time_sec / total_dur * 100.0).min(100.0)
                    } else {
                        0.0
                    };
                    let eta = if speed > 0.05 && total_dur > time_sec {
                        (total_dur - time_sec) / speed
                    } else {
                        0.0
                    };
                    if last_progress_emit.elapsed().as_millis() > 200 {
                        last_progress_emit = std::time::Instant::now();
                        let _ = app.emit(
                            "convert-progress",
                            ProgressEvent {
                                id: id.clone(),
                                stage: "converting".into(),
                                progress: prog,
                                fps,
                                bitrate_kbps: bitrate,
                                speed,
                                eta_sec: eta,
                                time_sec,
                                log_line: None,
                            },
                        );
                    }
                }
                let _ = app.emit(
                    "convert-log",
                    serde_json::json!({"id": id, "line": line}),
                );
            }
            CommandEvent::Terminated(payload) => {
                proc.0.lock().unwrap().remove(&id);
                if payload.code != Some(0) {
                    return Err(format!(
                        "ffmpeg 退出码 {:?}",
                        payload.code
                    ));
                }
            }
            CommandEvent::Error(e) => {
                proc.0.lock().unwrap().remove(&id);
                return Err(format!("ffmpeg 异常: {e}"));
            }
            _ => {}
        }
    }

    let master = out_dir.join("master.m3u8");
    let output_size = walk_dir_size(&out_dir).unwrap_or(0);
    Ok(ConvertResult {
        id,
        status: "done".into(),
        output_path: master.to_string_lossy().into_owned(),
        output_size,
        elapsed_sec: started.elapsed().as_secs_f32(),
    })
}

#[tauri::command]
fn cancel_convert(proc: State<'_, ProcRegistry>, id: String) -> Result<(), String> {
    if let Some(child) = proc.0.lock().unwrap().remove(&id) {
        child.kill().map_err(|e| format!("终止失败: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
fn probe_input(input_path: String) -> Result<serde_json::Value, String> {
    use std::fs;
    let meta = fs::metadata(&input_path).map_err(|e| format!("读取文件失败: {e}"))?;
    let name = std::path::Path::new(&input_path)
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_default();
    Ok(serde_json::json!({
        "name": name,
        "size": meta.len(),
        "path": input_path,
    }))
}

fn walk_dir_size(dir: &std::path::Path) -> std::io::Result<u64> {
    let mut total = 0u64;
    for entry in std::fs::read_dir(dir)? {
        let entry = entry?;
        let m = entry.metadata()?;
        if m.is_dir() {
            total += walk_dir_size(&entry.path()).unwrap_or(0);
        } else {
            total += m.len();
        }
    }
    Ok(total)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .manage(ProcRegistry::default())
        .invoke_handler(tauri::generate_handler![convert, cancel_convert, probe_input])
        .setup(|app| {
            let _ = app.handle();
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
