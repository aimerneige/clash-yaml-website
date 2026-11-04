const B64_RE = /^[A-Za-z0-9+/\-_]+={0,2}$/

export function looksLikeBase64(s: string): boolean {
  const t = s.replace(/\s+/g, '')
  return t.length >= 8 && B64_RE.test(t)
}

export function decodeBase64(input: string): string {
  let s = input.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')
  s = s.replace(/=+$/, '')
  const pad = s.length % 4
  if (pad === 1) throw new Error('invalid base64')
  if (pad) s += '='.repeat(4 - pad)
  const bin = atob(s)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes)
}

export function tryDecodeBase64(input: string): string | null {
  if (!looksLikeBase64(input)) return null
  try {
    return decodeBase64(input)
  } catch {
    return null
  }
}

export function encodeBase64(text: string, urlSafe = false): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  const out = btoa(bin)
  return urlSafe ? out.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : out
}
