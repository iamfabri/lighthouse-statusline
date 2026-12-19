# Lighthouse status line

A status line for [Claude Code](https://claude.com/claude-code) that shows your limits before you hit them.

![Example output with sample data](preview.svg)

## What it shows

- Time, week number, and how much of the week and year has passed
- Session length and estimated cost
- Model, effort level and folder
- Context window usage in tokens
- 5-hour and weekly usage limits, with reset time and countdown

Bars turn yellow at 50% and red at 80%.

## Requirements

- Claude Code
- [Node.js](https://nodejs.org)
- A terminal with emoji and true color support

## Install (Windows)

```powershell
git clone https://github.com/iamfabri/lighthouse-statusline.git
powershell -ExecutionPolicy Bypass -File lighthouse-statusline\install.ps1
```

Then restart Claude Code. The installer backs up `settings.json` and only changes the `statusLine` entry.

## Install (macOS and Linux, untested)

Copy `statusline.js` to `~/.claude/` and add this to `~/.claude/settings.json`:

```json
{
  "statusLine": { "type": "command", "command": "node ~/.claude/statusline.js", "refreshInterval": 1 }
}
```

## Configuration

Set `LIGHTHOUSE_CONTEXT_LIMIT` (for example `400000`) to measure the context against your own limit.

## Uninstall

Remove the `statusLine` entry from `settings.json`.

## Notes

- Tested on Windows 11 only.
- The cost is an estimate at API prices, not a bill.
- Usage limits appear only on Claude subscription plans, after the first reply.
- Runs locally. It makes no network requests.
- Not affiliated with Anthropic.

## Buy me a coffee

If this helped you, you can buy me a coffee by scanning the code with your phone (Wise).

<img src="qr.png" alt="Wise QR code to buy me a coffee" width="240">

## License

[MIT](LICENSE)
