export type LighthouseLatest = string | null

declare module 'claude-code' {
  interface PluginState {
    lighthouse: { latest: LighthouseLatest; tick: number }
  }
}
