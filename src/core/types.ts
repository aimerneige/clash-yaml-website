/** Clash (Mihomo) 风格的代理节点，作为内部统一模型 */
export interface Proxy {
  name: string
  type: string
  server: string
  port: number
  [key: string]: any
}

export type InputFormat = 'clash' | 'base64' | 'uri' | 'singbox' | 'empty' | 'unknown'
export type OutputFormat = 'clash' | 'uri' | 'base64' | 'singbox'

/** 警告使用 i18n key，便于多语言展示 */
export interface Issue {
  code: string
  line?: number
  detail?: string
}

export interface ParseResult {
  format: InputFormat
  proxies: Proxy[]
  /** 输入是完整 Clash 配置时保留原始对象 */
  config?: Record<string, any>
  issues: Issue[]
}
