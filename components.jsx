// Shared UI primitives + icon set.
// Loaded as a Babel script — exposes components on window.

const Icon = ({ name, size = 16 }) => {
  const paths = {
    upload: <><path d="M8 12V3M8 3L4.5 6.5M8 3l3.5 3.5"/><path d="M3 11v1.5A1.5 1.5 0 0 0 4.5 14h7a1.5 1.5 0 0 0 1.5-1.5V11"/></>,
    play: <path d="M5 3.5v9l7-4.5-7-4.5z" fill="currentColor"/>,
    pause: <><rect x="4.5" y="3.5" width="2.5" height="9" fill="currentColor"/><rect x="9" y="3.5" width="2.5" height="9" fill="currentColor"/></>,
    download: <><path d="M8 3v8M8 11l-3-3M8 11l3-3"/><path d="M3 12.5v.5a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-.5"/></>,
    x: <path d="M4 4l8 8M12 4l-8 8"/>,
    plus: <><path d="M8 3v10M3 8h10"/></>,
    trash: <><path d="M3 4.5h10M6 4.5V3a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5M5 4.5l.5 8a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1l.5-8"/></>,
    settings: <><circle cx="8" cy="8" r="2"/><path d="M8 1.5v1.8M8 12.7v1.8M14.5 8h-1.8M3.3 8H1.5M12.6 3.4l-1.27 1.27M4.67 11.33L3.4 12.6M12.6 12.6l-1.27-1.27M4.67 4.67L3.4 3.4"/></>,
    moon: <path d="M13 9.5A5 5 0 1 1 6.5 3a4 4 0 0 0 6.5 6.5z"/>,
    sun: <><circle cx="8" cy="8" r="3"/><path d="M8 1v2M8 13v2M1 8h2M13 8h2M3.5 3.5l1.5 1.5M11 11l1.5 1.5M12.5 3.5L11 5M5 11l-1.5 1.5"/></>,
    folder: <path d="M2 4.5a1 1 0 0 1 1-1h3l1.5 1.5H13a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4.5z"/>,
    history: <><circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.5 1.5"/></>,
    convert: <><path d="M3 5h7M3 5l2.5-2M3 5l2.5 2"/><path d="M13 11H6M13 11l-2.5-2M13 11l-2.5 2"/></>,
    check: <path d="M3 8.5L6.5 12l7-8"/>,
    refresh: <><path d="M2 8a6 6 0 0 1 10.5-4M14 8a6 6 0 0 1-10.5 4"/><path d="M12.5 1.5V4h-2.5M3.5 14.5V12h2.5"/></>,
    file: <path d="M4 2h5l3 3v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM9 2v3h3"/>,
    queue: <><path d="M3 4h10M3 8h10M3 12h6"/></>,
    info: <><circle cx="8" cy="8" r="6"/><path d="M8 7v4M8 5v.5"/></>,
    chevron: <path d="M5 4l4 4-4 4"/>,
    eye: <><path d="M1.5 8s2.5-5 6.5-5 6.5 5 6.5 5-2.5 5-6.5 5-6.5-5-6.5-5z"/><circle cx="8" cy="8" r="2"/></>,
    copy: <><rect x="5" y="5" width="9" height="9" rx="1"/><path d="M3 10V3a1 1 0 0 1 1-1h7"/></>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
};

const Btn = ({ variant = "default", size, icon, children, ...rest }) => {
  const cls = ["btn"];
  if (variant === "primary") cls.push("btn-primary");
  if (variant === "accent") cls.push("btn-accent");
  if (variant === "ghost") cls.push("btn-ghost");
  if (size === "sm") cls.push("btn-sm");
  if (variant === "icon") cls.push("btn-icon", "btn-ghost");
  return (
    <button className={cls.join(" ")} {...rest}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
};

const Segmented = ({ value, onChange, options }) => (
  <div className="segmented">
    {options.map(o => (
      <button key={o.value} className={value === o.value ? "on" : ""} onClick={() => onChange(o.value)}>
        {o.label}
      </button>
    ))}
  </div>
);

const Toggle = ({ value, onChange }) => (
  <div className={"toggle" + (value ? " on" : "")} onClick={() => onChange(!value)} role="switch" aria-checked={value} />
);

// ==== Helpers ====
const formatBytes = (b) => {
  if (b < 1024) return b + " B";
  if (b < 1024 * 1024) return (b / 1024).toFixed(1) + " KB";
  if (b < 1024 * 1024 * 1024) return (b / 1024 / 1024).toFixed(1) + " MB";
  return (b / 1024 / 1024 / 1024).toFixed(2) + " GB";
};

const formatTime = (s) => {
  if (!isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
};

const formatDateTime = (d) => {
  const pad = (n) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

Object.assign(window, { Icon, Btn, Segmented, Toggle, formatBytes, formatTime, formatDateTime });
