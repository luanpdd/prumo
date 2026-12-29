// src/core/notify.js — opt-in OS-level notification on MCP tool call.
//
// Phase 164 (v1.28). Off by default — set KIT_MCP_NOTIFY=1 to enable.
// Cross-platform best-effort: PowerShell NotifyIcon on Windows,
// osascript on macOS, notify-send on Linux. Failure is silent.
//
// Throttled: minimum 5s between notifications (configurable via
// KIT_MCP_NOTIFY_THROTTLE_MS) to prevent flood.
//
// Security: title/body are untrusted (they can contain tool arguments).
// They are NEVER interpolated into a shell/script string. Windows passes
// them via child-process environment variables read by a constant
// PowerShell script; macOS passes them as osascript argv; Linux passes
// them as separate argv to notify-send.

import { spawn } from 'node:child_process';

const DEFAULT_THROTTLE_MS = 5000;
let lastNotifyAt = 0;

function throttleMs() {
  const raw = process.env.KIT_MCP_NOTIFY_THROTTLE_MS;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_THROTTLE_MS;
}

export function isNotifyEnabled() {
  return process.env.KIT_MCP_NOTIFY === '1' || process.env.KIT_MCP_NOTIFY === 'true';
}

function spawnDetached(cmd, args, env) {
  try {
    const c = spawn(cmd, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      env: env ? { ...process.env, ...env } : process.env,
    });
    c.unref();
  } catch { /* swallow — notification must never break the server */ }
}

const POWERSHELL_SCRIPT = [
  'Add-Type -AssemblyName System.Windows.Forms',
  '$n = New-Object System.Windows.Forms.NotifyIcon',
  '$n.Icon = [System.Drawing.SystemIcons]::Information',
  '$n.BalloonTipTitle = $env:KIT_NOTIFY_TITLE',
  '$n.BalloonTipText = $env:KIT_NOTIFY_TEXT',
  '$n.Visible = $true',
  '$n.ShowBalloonTip(3000)',
  'Start-Sleep -Seconds 4',
  '$n.Dispose()',
].join('; ');

const OSASCRIPT = 'on run argv\n'
  + 'display notification (item 2 of argv) with title (item 1 of argv)\n'
  + 'end run';

// notify({title, body}): fire a best-effort OS notification. Throttled.
export function notify({ title, body } = {}) {
  if (!isNotifyEnabled()) return;
  const now = Date.now();
  if (now - lastNotifyAt < throttleMs()) return;
  lastNotifyAt = now;

  const t = title || 'kit-mcp';
  const b = body || '';

  if (process.platform === 'darwin') {
    spawnDetached('osascript', ['-e', OSASCRIPT, t, b]);
  } else if (process.platform === 'linux') {
    spawnDetached('notify-send', [t, b]);
  } else if (process.platform === 'win32') {
    spawnDetached(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', POWERSHELL_SCRIPT],
      { KIT_NOTIFY_TITLE: t, KIT_NOTIFY_TEXT: b },
    );
  }
}
