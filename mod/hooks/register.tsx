import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

const latest = atom({ plugin: 'lighthouse', key: 'latest' } as const, null)
const tick = atom({ plugin: 'lighthouse', key: 'tick' } as const, 0)

const PINK = '#ff79c6'
const GRAY = '#bfc3d6'

// The row may show a paste differently from what was submitted, so only the start is compared.
const key = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, 80)
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)
const levelColor = (p: number) => (p >= 80 ? '#ff5555' : p >= 50 ? '#f1fa8c' : '#50fa7b')
const tokens = (n: number) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : `${Math.round(n / 1000)}k`)

// "claude-opus-5-5[1m]" becomes "Opus 5.5".
const modelName = (id: string) => {
  const [family = '', ...version] = id.replace(/^claude-|\[.*\]$|-\d{8}$/g, '').split('-')

  return `${capital(family)} ${version.join('.')}`.trim()
}

const span = (ms: number) => {
  const minutes = Math.max(0, Math.floor(ms / 60_000))
  const hours = Math.floor(minutes / 60)
  if (hours >= 24) return `${Math.floor(hours / 24)}d ${hours % 24}h`

  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`
}

const clockText = (date: Date, options: Intl.DateTimeFormatOptions = {}) =>
  date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', ...options })

// ISO week number, and how much of the week and of the year has passed.
const calendar = (now: Date) => {
  const weekday = (now.getDay() + 6) % 7
  const thursday = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() - weekday + 3))
  const week = Math.floor((thursday.getTime() - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / 6048e5) + 1
  const seconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()
  const start = new Date(now.getFullYear(), 0, 1).getTime()
  const end = new Date(now.getFullYear() + 1, 0, 1).getTime()

  return {
    week,
    weekGone: Math.floor(((weekday + seconds / 86400) / 7) * 100),
    yearGone: Math.floor(((now.getTime() - start) / (end - start)) * 100),
  }
}

// Each session only knows the figure from its own last reply. The highest weekly
// figure seen in the current window is shared with the status line through a file.
type Seen = { end: number; used: number }

const parseSeen = (text: string): Seen | undefined => {
  try {
    const saved = JSON.parse(text) as Seen

    return saved.end > 0 && saved.used >= 0 ? saved : undefined
  } catch {
    return undefined
  }
}

const highest = (own: Seen | undefined, seen: Seen | undefined) => {
  if (!seen) return own
  if (!own || seen.end > own.end + 60_000) return seen

  return Math.abs(seen.end - own.end) <= 60_000 && seen.used > own.used ? seen : own
}

// The logged-in account. Only its id, display name and plan are used, and nothing leaves this computer.
type Account = { accountUuid?: string; displayName?: string; organizationType?: string }

const parseAccount = (text: string): Account => {
  try {
    return JSON.parse(text).oauthAccount ?? {}
  } catch {
    return {}
  }
}

// Such as "Lira · Pro": the name Claude calls the user, and the plan.
const accountLabel = (account: Account) =>
  [account.displayName, capital((account.organizationType ?? '').replace(/^claude_/, ''))].filter(Boolean).join(' · ')

// CLAUDE_CONFIG_DIR is set when a second account is kept in its own folder.
// Each account has its own weekly file, so two accounts never mix their usage.
type AccountEnv = { home: string; custom?: string; uuid?: string }

const accountFiles = async (env: AccountEnv, readFile: (path: string) => Promise<string>) => {
  const { home, custom } = env
  const saved = parseAccount(await readFile(`${custom || home}/.claude.json`))
  // The app says which account it runs; the file may belong to another one, whose name is not shown.
  const uuid = env.uuid || saved.accountUuid || ''
  const id = uuid.slice(0, 8)

  return { who: uuid === saved.accountUuid ? accountLabel(saved) : '', weekly: `${custom || `${home}/.claude`}/${id ? `weekly-seen-${id}.json` : 'weekly-seen.json'}` }
}

export const register: Register = on => {
  let effort = ''
  let contextLimit = 0

  on('session.start', async ($, e, next) => {
    $.clock.every(1000, () => update($, tick, n => n + 1))

    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    const isTypedByUser = e.origin.kind === 'composer' || e.origin.kind === 'bridge'

    if (isTypedByUser && !e.command) {
      await update($, latest, () => key(e.text))
    }

    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    // Subagents have their own effort; only the main conversation is shown.
    if (!e.agentId && e.effort !== undefined) effort = capital(String(e.effort))

    return yield* next(e)
  })

  on('session.measure', async ($, e, next) => {
    const week = e.rateLimits.find(row => row.kind === 'seven_day')
    if (week?.resetsAt) {
      const env = {
        home: (await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME')) ?? '',
        custom: await $.env.get('CLAUDE_CONFIG_DIR'),
        uuid: await $.env.get('CLAUDE_CODE_ACCOUNT_UUID'),
      }
      const { weekly: path } = await accountFiles(env, file => $.fs.read(file).then(String, () => ''))
      const own = { end: new Date(week.resetsAt).getTime(), used: week.percentUsed }
      const seen = parseSeen(await $.fs.read(path).then(String, () => ''))
      if (highest(own, seen) === own) await $.fs.write(path, JSON.stringify(own))
    }
    const { context } = await $.session.usage({ breakdown: 'summary' })
    if (context.breakdown) contextLimit = context.breakdown.rawMaxTokens

    return next(e)
  })

  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    const text = await read($, latest)

    if (text === null || key(e.props.text) !== text) {
      return next(e)
    }

    const { Box, Text } = $.ui.resolve(e)

    return (
      <Box flexDirection="column">
        <Text color={PINK} bold>
          💬 Last message:
        </Text>
        {await next(e)}
      </Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    // The terminal has the status line script; this panel is for the Desktop app.
    if (e.surface !== 'desktop' || e.props.hasSurvey) {
      return next(e)
    }

    await read($, tick)
    const usage = await $.session.usage()
    const { context, rateLimits } = usage
    const now = new Date(await $.clock.now())
    const model = await $.session.model()
    const folder = (await $.session.cwd()).split(/[\\/]/).pop()
    const { week, weekGone, yearGone } = calendar(now)
    const env = {
      home: (await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME')) ?? '',
      custom: await $.env.get('CLAUDE_CONFIG_DIR'),
      uuid: await $.env.get('CLAUDE_CODE_ACCOUNT_UUID'),
    }
    const { who, weekly } = await accountFiles(env, file => $.fs.read(file).then(String, () => ''))
    const saved = parseSeen(await $.fs.read(weekly).then(String, () => ''))
    const today = now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
    const { Box, Text } = $.ui.resolve(e)

    const line = (icon: string, label: string, text: string) => (
      <Box flexDirection="row" alignItems="center" gap={1}>
        <Box width={2} justifyContent="center">
          <Text>{icon}</Text>
        </Box>
        <Box width={8}>
          <Text color={GRAY}>{label}</Text>
        </Box>
        <Text dimColor>{text}</Text>
      </Box>
    )

    const meter = (icon: string, label: string, percent: number, note: string) => (
      <Box flexDirection="row" alignItems="center" gap={1}>
        <Box width={2} justifyContent="center">
          <Text>{icon}</Text>
        </Box>
        <Box width={8}>
          <Text color={GRAY}>{label}</Text>
        </Box>
        <Box width={24} height={0.3} backgroundColor="promptBorder">
          <Box width={`${Math.round(Math.max(0, Math.min(100, percent)))}%`} backgroundColor={levelColor(percent)} />
        </Box>
        <Box width={7} justifyContent="flex-end">
          <Text color={levelColor(percent)} bold>
            {Math.round(percent)}%
          </Text>
        </Box>
        <Box marginLeft={1}>
          <Text dimColor>{note}</Text>
        </Box>
      </Box>
    )

    const limit = (icon: string, label: string, kind: string, hours: number) => {
      const item = rateLimits.find(row => row.kind === kind)
      const own = item?.resetsAt ? { end: new Date(item.resetsAt).getTime(), used: item.percentUsed } : undefined
      const current = own && own.end > now.getTime() ? own : undefined
      const best =
        kind === 'seven_day' ? highest(current, saved && saved.end > now.getTime() ? saved : undefined) : current
      const end = best?.end ?? NaN

      if (!best) {
        return meter(icon, label, 0, 'updates with your next message')
      }

      const elapsed = now.getTime() - (end - hours * 36e5)
      const date = new Date(end)
      const day = date.toDateString() === now.toDateString() ? `today ${clockText(date)}` : clockText(date, { weekday: 'short' })
      const note =
        hours === 5
          ? `hour ${Math.min(5, Math.floor(elapsed / 36e5) + 1)}/5 · resets ${clockText(date)}`
          : `day ${Math.min(7, Math.floor(elapsed / 864e5) + 1)}/7 · resets ${day} · in ${span(end - now.getTime())}`

      return meter(icon, label, best.used, note)
    }

    const size = contextLimit || context.window
    const used = context.tokens ?? 0
    const cost = usage.cost ? ` · ≈ US$ ${usage.cost.usd.toFixed(2)}` : ''

    return (
      <Box flexDirection="column">
        {line('🕒', 'Time', `${today} · ${clockText(now, { second: '2-digit' })} · Week ${week} - ${weekGone}% · Year ${yearGone}%`)}
        {line('⌛', 'Total', `${span(now.getTime() - usage.startedAt)}${cost}`)}
        <Box flexDirection="row" columnGap={2} marginTop={1}>
          <Text bold>
            🚀 {modelName(model)}
            {effort && ` · ${effort}`}
          </Text>
          <Text color={GRAY}>🗂️ {folder}</Text>
          {who && <Text color={GRAY}>👤 {who}</Text>}
        </Box>
        {meter('📊', 'Context', (used / size) * 100, used ? `${tokens(used)} / ${tokens(size)}` : 'starts with your next message')}
        {limit('💻', 'Session', 'five_hour', 5)}
        {limit('📅', 'Weekly', 'seven_day', 168)}
      </Box>
    )
  })
}
