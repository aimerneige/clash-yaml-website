import type { Issue, OutputFormat, Proxy } from './types'
import { buildClashConfig, dumpClashConfig, type ClashOptions } from './clash'
import { emitLinks } from './uri'
import { encodeBase64 } from './base64'
import { buildSingBox } from './singbox'

export interface RenderOptions extends ClashOptions {}

export interface RenderResult {
  text: string
  issues: Issue[]
  /** 推荐的下载文件名后缀 */
  ext: string
  mime: string
}

export function render(proxies: Proxy[], format: OutputFormat, opts: RenderOptions): RenderResult {
  const issues: Issue[] = []
  switch (format) {
    case 'clash': {
      const cfg = buildClashConfig(proxies, opts)
      return { text: dumpClashConfig(cfg), issues, ext: 'yaml', mime: 'text/yaml' }
    }
    case 'uri':
      return { text: emitLinks(proxies, issues), issues, ext: 'txt', mime: 'text/plain' }
    case 'base64':
      return { text: encodeBase64(emitLinks(proxies, issues)), issues, ext: 'txt', mime: 'text/plain' }
    case 'singbox': {
      const tpl = opts.template === 'original' ? 'full' : opts.template
      const text = buildSingBox(
        proxies,
        {
          template: tpl,
          groups: { proxy: opts.labels.proxy, auto: opts.labels.auto },
          regionGroups: opts.regionGroups,
          mixedPort: opts.mixedPort,
          testUrl: opts.testUrl,
          interval: opts.interval,
        },
        issues,
      )
      return { text, issues, ext: 'json', mime: 'application/json' }
    }
  }
}
