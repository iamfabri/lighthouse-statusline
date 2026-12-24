#!/usr/bin/env node
// Lighthouse status line for Claude Code: a header plus one aligned row per meter.
// Claude Code sends session data as JSON on stdin; whatever is printed becomes the status line.

const fs = require("fs");
const os = require("os");
const path = require("path");

const BAR_WIDTH = 24;
// Optional: measure the context against your own limit (e.g. 400000) instead of the model's window.
const CONTEXT_LIMIT = Number(process.env.LIGHTHOUSE_CONTEXT_LIMIT) || 0;

// CLAUDE_CONFIG_DIR is set when a second account is kept in its own folder.
const CONFIG_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");

// The logged-in account. Only its id, display name and plan are used, and nothing leaves this computer.
const readAccount = () => {
  try {
    const file = path.join(process.env.CLAUDE_CONFIG_DIR || os.homedir(), ".claude.json");
    return JSON.parse(fs.readFileSync(file, "utf8")).oauthAccount || {};
  } catch {
    return {};
  }
};

const color = (hex) => `\x1b[38;2;${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(";")}m`;
const paint = (hex, text) => `${color(hex)}${text}\x1b[0m`;
const GRAY = "#bfc3d6";
const DIM = "#7f849c";
const TRACK = "#44475a";
const levelColor = (p) => (p >= 80 ? "#ff5555" : p >= 50 ? "#f1fa8c" : "#50fa7b");

// resets_at may be epoch seconds, milliseconds or ISO text.
const millis = (v) => (typeof v === "number" ? (v < 1e12 ? v * 1000 : v) : Date.parse(v));
const time = (date, options) => date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", ...options });
const tokens = (n) => (n >= 1e6 ? +(n / 1e6).toFixed(1) + "M" : Math.round(n / 1000) + "k");
const capital = (word) => word.charAt(0).toUpperCase() + word.slice(1);

const span = (ms) => {
  const minutes = Math.max(0, Math.floor(ms / 6e4));
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return `${Math.floor(hours / 24)}d ${hours % 24}h`;
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
};

const meter = (icon, label, percent, note = "") => {
  const filled = Math.round((Math.max(0, Math.min(100, percent)) / 100) * BAR_WIDTH);
  const hex = levelColor(percent);
  const bar = paint(hex, "━".repeat(filled)) + paint(TRACK, "━".repeat(BAR_WIDTH - filled));
  const value = paint(hex, `${Math.round(percent)}%`.padStart(7));
  return `${icon} ${paint(GRAY, label.padEnd(9))}${bar} ${value}   ${paint(DIM, note)}`;
};

// "claude-opus-5-5[1m]" becomes "Opus 5.5".
const modelName = (d) => {
  const raw = (d.model && (d.model.id || d.model.display_name)) || "?";
  const [family, ...version] = raw.replace(/^claude-|\[.*\]$|-\d{8}$/g, "").split("-");
  const name = capital(family) + (version.length ? " " + version.join(".") : "");
  const level = d.effort && d.effort.level;
  return name + (level ? " · " + capital(level) : "");
};

// Such as "Lira · Pro": the name Claude calls the user, and the plan.
const accountLabel = ({ displayName, organizationType } = {}) =>
  [displayName, capital(String(organizationType || "").replace(/^claude_/, ""))].filter(Boolean).join(" · ");

const header = (d, now) => {
  const folder = ((d.workspace && d.workspace.current_dir) || d.cwd || "").split(/[\\/]/).pop();
  // ISO week number, and how much of the week (Monday to Sunday) and of the year has passed.
  const weekday = (now.getDay() + 6) % 7;
  const thursday = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() - weekday + 3));
  const week = Math.floor((thursday - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / 6048e5) + 1;
  const seconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const weekGone = Math.floor(((weekday + seconds / 86400) / 7) * 100);
  const yearStart = new Date(now.getFullYear(), 0, 1);
  const yearGone = Math.floor(((now - yearStart) / (new Date(now.getFullYear() + 1, 0, 1) - yearStart)) * 100);

  const cost = d.cost || {};
  const total = [
    cost.total_duration_ms ? span(cost.total_duration_ms) : "",
    typeof cost.total_cost_usd === "number" ? `≈ US$ ${cost.total_cost_usd.toFixed(2)}` : "",
  ].filter(Boolean).join(" · ");

  const date = now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  const account = accountLabel(d.account);
  const row = (icon, label, text) => `${icon} ${paint(GRAY, label.padEnd(9))}${paint(DIM, text)}`;
  return [
    row("🕒", "Time", `${date} · ${time(now, { second: "2-digit" })} · Week ${week} - ${weekGone}% · Year ${yearGone}%`),
    total ? row("⌛", "Total", total) : null,
    "\u00a0",
    paint(GRAY, `🚀 ${modelName(d)}   🗂️ ${folder}${account ? `   👤 ${account}` : ""}`),
  ];
};

const contextRow = (d) => {
  const context = d.context_window || {};
  const used = context.total_input_tokens;
  const size = CONTEXT_LIMIT || context.context_window_size;
  if (!used || !size) return meter("📊", "Context", 0, "starts with your next message");
  return meter("📊", "Context", (used / size) * 100, `${tokens(used)} / ${tokens(size)}`);
};

// Rate limits only exist on Claude subscriptions, and only after the first reply.
const limitRow = (limit, now, { icon, label, hours, note }) => {
  const end = limit ? millis(limit.resets_at) : NaN;
  if (!limit || !Number.isFinite(end) || end <= now.getTime()) {
    return meter(icon, label, 0, "updates with your next message");
  }
  return meter(icon, label, limit.used_percentage, note(new Date(end), now.getTime() - (end - hours * 36e5)));
};

// Each session only knows the figure from its own last reply. The highest weekly
// figure seen in the current window is shared through a file, so all show the same.
// Each account has its own file, so two accounts never mix their usage.
const sharedWeekly = (limit, now, account) => {
  const id = String(account.accountUuid || "").slice(0, 8);
  const file = path.join(CONFIG_DIR, id ? `weekly-seen-${id}.json` : "weekly-seen.json");
  const end = limit ? millis(limit.resets_at) : NaN;
  const own = end > now.getTime() ? { end, used: limit.used_percentage } : null;
  let seen = null;
  try {
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    if (saved.end > now.getTime() && Number.isFinite(saved.used)) seen = saved;
  } catch {}
  const sameWindow = own && seen && Math.abs(seen.end - own.end) <= 6e4;
  const useSeen = seen && (!own || seen.end > own.end + 6e4 || (sameWindow && seen.used > own.used));
  if (!useSeen && own && (!seen || seen.used !== own.used || seen.end !== own.end)) {
    try {
      fs.writeFileSync(file, JSON.stringify(own));
    } catch {}
  }
  const best = useSeen ? seen : own;
  return best ? { resets_at: best.end, used_percentage: best.used } : limit;
};

const render = (d, now = new Date()) => {
  const limits = d.rate_limits || {};
  const session = limitRow(limits.five_hour, now, {
    icon: "💻",
    label: "Session",
    hours: 5,
    note: (end, elapsed) => `hour ${Math.min(5, Math.floor(elapsed / 36e5) + 1)}/5 · resets ${time(end)}`,
  });
  const weekly = limitRow(limits.seven_day, now, {
    icon: "📅",
    label: "Weekly",
    hours: 168,
    note: (end, elapsed) => {
      const day = end.toDateString() === now.toDateString() ? `today ${time(end)}` : time(end, { weekday: "short" });
      return `day ${Math.min(7, Math.floor(elapsed / 864e5) + 1)}/7 · resets ${day} · in ${span(end - now)}`;
    },
  });
  return [...header(d, now), contextRow(d), session, weekly].filter(Boolean).join("\n");
};

module.exports = { render };

if (require.main === module) {
  let input = "";
  process.stdin.on("data", (chunk) => (input += chunk));
  process.stdin.on("end", () => {
    let data = {};
    try {
      data = JSON.parse(input);
    } catch {} // show the empty layout rather than crash the status line
    const now = new Date();
    const limits = data.rate_limits || {};
    const account = readAccount();
    data.rate_limits = { ...limits, seven_day: sharedWeekly(limits.seven_day, now, account) };
    data.account = account;
    process.stdout.write(render(data, now));
  });
}
