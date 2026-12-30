# Lighthouse status line

A status line for [Claude Code](https://claude.com/claude-code) that shows your limits before you hit them.

Terminal:

![Terminal status line with sample data](preview-terminal.png)

Desktop app:

![Desktop app panel with sample data](preview-app.png)

The images are illustrations with sample data.

## What it shows

- Date, time, week number, and how much of the week and year has passed
- Session length and estimated cost
- Model, effort level and folder
- Account in use: the name Claude calls you and your plan
- Context window usage in tokens
- 5-hour and weekly usage limits with reset time, plus a countdown for the weekly one
- A "Last message" marker above the latest prompt you typed

Bars turn yellow at 50% and red at 80%.

## Requirements

- Claude Code
- [Node.js](https://nodejs.org)
- [Git](https://git-scm.com), for the Windows install below
- A terminal with emoji and true color support

## Install (Windows)

```powershell
git clone https://github.com/iamfabri/lighthouse-statusline.git
powershell -ExecutionPolicy Bypass -File lighthouse-statusline\install.ps1
```

Then restart Claude Code. The installer backs up `settings.json`, only changes the `statusLine` entry, and copies the mod to `~/.claude/skills/lighthouse`. The mod draws the panel in the Desktop app and the "Last message" marker; it needs a recent Claude Code version.

To install only the terminal status line, without the mod:

```powershell
powershell -ExecutionPolicy Bypass -File lighthouse-statusline\install.ps1 -StatusLineOnly
```

## Install (macOS and Linux, untested)

Copy `statusline.js` to `~/.claude/` and add this to `~/.claude/settings.json`:

```json
{
  "statusLine": { "type": "command", "command": "node ~/.claude/statusline.js", "refreshInterval": 1 }
}
```

## Configuration

Set `LIGHTHOUSE_CONTEXT_LIMIT` (for example `400000`) to measure the context against your own limit. It works in the terminal status line only.

If you keep a second account in its own folder with `CLAUDE_CONFIG_DIR`, the panel shows that account and its own weekly figure. The installer sets up `~/.claude`; for another folder, pass `-ClaudeDir`.

## Uninstall

Remove the `statusLine` entry from `settings.json`, then delete these from `~/.claude`:

- the folder `skills/lighthouse`
- the script `lighthouse-statusline.js` (`statusline.js` if you copied it by hand)
- the `weekly-seen*.json` files
- the `settings.json.*.bak` backups made by the installer, once you no longer need them

## Notes

- Tested on Windows 11 only.
- The cost is an estimate at API prices, not a bill.
- Usage limits appear only on Claude subscription plans, after the first reply.
- Runs locally. It makes no network requests.
- The account name, plan and id are read from `.claude.json` on your computer. Your name appears in the panel, so check your screenshots and recordings before sharing them.
- Claude Code may warn that this mod "may approve or rewrite every tool call". This is a generic warning for any mod with code, also reported in [anthropics/claude-code#118257](https://github.com/anthropics/claude-code/issues/118257). This mod registers no permission or tool-call hooks and makes no network requests. The code is short: read `mod/hooks/register.tsx` before installing. If you prefer no mod, use `-StatusLineOnly`.
- Not affiliated with Anthropic.

## Weekly figure across sessions

Each session only learns the weekly usage from its own replies, so two windows could show different numbers. The highest figure seen in the current window is kept in `~/.claude/weekly-seen-<id>.json`, one file per account, and shown by all of them. Usage from other devices appears after your next reply. If your limit is reset or raised mid-week, delete that file.

## Bugs and suggestions

Found a bug or have an idea? [Open an issue](https://github.com/iamfabri/lighthouse-statusline/issues/new). Say what you expected, what happened, your system and your Claude Code version. Do not include personal data in screenshots.

## Gift me a Monster

*Me presenteie com um Monster.*

If this helped you, scan the code with your phone (Wise).

<img src="qr.png" alt="Wise QR code to gift me a Monster" width="240">

## License

Copyright (C) 2026 Fabrício Figueiredo.

[GPL-3.0-or-later](LICENSE): you may use, change and share it. If you distribute a modified version, it must stay open under the same license.
