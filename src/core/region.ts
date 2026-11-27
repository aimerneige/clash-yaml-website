/** 地区识别：根据节点名中的旗帜 / 中文 / 英文 / 日文 / 代码判断所属地区 */

export interface Region {
  code: string
  zh: string
  en: string
  ja: string
  /** 中日文关键词（直接包含匹配） */
  cjk: string[]
  /** 英文全称/城市（不区分大小写，单词边界） */
  words: string[]
  /** 大写代码（区分大小写，单词边界） */
  codes: string[]
}

const R = (code: string, zh: string, en: string, ja: string, cjk: string[], words: string[], codes: string[] = []): Region => ({
  code, zh, en, ja, cjk, words, codes: [code, ...codes],
})

export const REGIONS: Region[] = [
  R('HK', '香港', 'Hong Kong', '香港', ['香港', '港', '深港', '沪港', '京港'], ['Hong ?Kong', 'HongKong'], ['HKG']),
  R('TW', '台湾', 'Taiwan', '台湾', ['台湾', '台灣', '臺灣', '台北', '台中', '新北', '彰化', '高雄'], ['Taiwan', 'Taipei'], ['TWN']),
  R('MO', '澳门', 'Macao', 'マカオ', ['澳门', '澳門'], ['Macau', 'Macao'], ['MAC']),
  R('JP', '日本', 'Japan', '日本', ['日本', '东京', '東京', '大阪', '埼玉', '名古屋', '川日', '沪日', '深日', '京日'], ['Japan', 'Tokyo', 'Osaka'], ['JPN']),
  R('KR', '韩国', 'Korea', '韓国', ['韩国', '韓国', '韓國', '首尔', '首爾', '春川'], ['Korea', 'Seoul'], ['KOR']),
  R('SG', '新加坡', 'Singapore', 'シンガポール', ['新加坡', '狮城', '獅城', 'シンガポール'], ['Singapore'], ['SGP']),
  R('US', '美国', 'United States', 'アメリカ', ['美国', '美國', '洛杉矶', '洛杉磯', '圣何塞', '聖何塞', '硅谷', '西雅图', '芝加哥', '纽约', '紐約', '达拉斯', '凤凰城', '费利蒙', '波特兰', '拉斯维加斯', 'アメリカ', '米国'], ['United ?States', 'America', 'Los ?Angeles', 'San ?Jose', 'Silicon ?Valley', 'Seattle', 'Chicago', 'New ?York', 'Dallas', 'Phoenix', 'Fremont', 'Ashburn'], ['USA']),
  R('CA', '加拿大', 'Canada', 'カナダ', ['加拿大', '多伦多', '温哥华', '蒙特利尔', 'カナダ'], ['Canada', 'Toronto', 'Vancouver', 'Montreal'], ['CAN']),
  R('GB', '英国', 'United Kingdom', 'イギリス', ['英国', '英國', '伦敦', '倫敦', 'イギリス'], ['United ?Kingdom', 'Britain', 'England', 'London'], ['UK', 'GBR']),
  R('DE', '德国', 'Germany', 'ドイツ', ['德国', '德國', '法兰克福', 'ドイツ'], ['Germany', 'Frankfurt'], ['DEU']),
  R('FR', '法国', 'France', 'フランス', ['法国', '法國', '巴黎', 'フランス'], ['France', 'Paris'], ['FRA']),
  R('NL', '荷兰', 'Netherlands', 'オランダ', ['荷兰', '荷蘭', '阿姆斯特丹', 'オランダ'], ['Netherlands', 'Amsterdam', 'Holland'], ['NLD']),
  R('RU', '俄罗斯', 'Russia', 'ロシア', ['俄罗斯', '俄羅斯', '莫斯科', '圣彼得堡', '聖彼得堡', 'ロシア'], ['Russia', 'Moscow', 'Petersburg'], ['RUS']),
  R('IN', '印度', 'India', 'インド', ['印度', '孟买', 'インド'], ['India', 'Mumbai'], ['IND']),
  R('AU', '澳大利亚', 'Australia', 'オーストラリア', ['澳大利亚', '澳洲', '悉尼', '墨尔本', 'オーストラリア'], ['Australia', 'Sydney', 'Melbourne'], ['AUS']),
  R('TR', '土耳其', 'Turkey', 'トルコ', ['土耳其', '伊斯坦布尔', 'トルコ'], ['Turkey', 'Türkiye', 'Istanbul'], ['TUR']),
  R('AR', '阿根廷', 'Argentina', 'アルゼンチン', ['阿根廷'], ['Argentina'], ['ARG']),
  R('BR', '巴西', 'Brazil', 'ブラジル', ['巴西', '圣保罗'], ['Brazil', 'Sao ?Paulo'], ['BRA']),
  R('MY', '马来西亚', 'Malaysia', 'マレーシア', ['马来西亚', '馬來西亞', '吉隆坡', 'マレーシア'], ['Malaysia'], ['MYS']),
  R('TH', '泰国', 'Thailand', 'タイ', ['泰国', '泰國', '曼谷'], ['Thailand', 'Bangkok'], ['THA']),
  R('VN', '越南', 'Vietnam', 'ベトナム', ['越南', '胡志明', 'ベトナム'], ['Vietnam', 'Viet ?Nam'], ['VNM']),
  R('PH', '菲律宾', 'Philippines', 'フィリピン', ['菲律宾', '菲律賓', '马尼拉', 'フィリピン'], ['Philippines', 'Manila'], ['PHL']),
  R('ID', '印尼', 'Indonesia', 'インドネシア', ['印尼', '印度尼西亚', '雅加达', 'インドネシア'], ['Indonesia', 'Jakarta'], ['IDN']),
  R('IT', '意大利', 'Italy', 'イタリア', ['意大利', '義大利', '米兰', 'イタリア'], ['Italy', 'Milan'], ['ITA']),
  R('ES', '西班牙', 'Spain', 'スペイン', ['西班牙', '马德里', 'スペイン'], ['Spain', 'Madrid'], ['ESP']),
  R('CH', '瑞士', 'Switzerland', 'スイス', ['瑞士', '苏黎世', 'スイス'], ['Switzerland', 'Zurich'], ['CHE']),
  R('SE', '瑞典', 'Sweden', 'スウェーデン', ['瑞典', 'スウェーデン'], ['Sweden', 'Stockholm'], ['SWE']),
  R('PL', '波兰', 'Poland', 'ポーランド', ['波兰', '波蘭', 'ポーランド'], ['Poland', 'Warsaw'], ['POL']),
  R('UA', '乌克兰', 'Ukraine', 'ウクライナ', ['乌克兰', '烏克蘭', 'ウクライナ'], ['Ukraine', 'Kyiv'], ['UKR']),
  R('IE', '爱尔兰', 'Ireland', 'アイルランド', ['爱尔兰', '愛爾蘭', 'アイルランド'], ['Ireland', 'Dublin'], ['IRL']),
  R('FI', '芬兰', 'Finland', 'フィンランド', ['芬兰', '芬蘭', 'フィンランド'], ['Finland', 'Helsinki'], ['FIN']),
  R('AT', '奥地利', 'Austria', 'オーストリア', ['奥地利', '奧地利', '维也纳', 'オーストリア'], ['Austria', 'Vienna'], ['AUT']),
  R('HU', '匈牙利', 'Hungary', 'ハンガリー', ['匈牙利', '布达佩斯', 'ハンガリー'], ['Hungary', 'Budapest'], ['HUN']),
  R('BG', '保加利亚', 'Bulgaria', 'ブルガリア', ['保加利亚', '保加利亞', '索非亚', 'ブルガリア'], ['Bulgaria', 'Sofia'], ['BGR']),
  R('AE', '阿联酋', 'UAE', 'アラブ首長国連邦', ['阿联酋', '迪拜', 'ドバイ'], ['Dubai', 'Emirates'], ['UAE', 'ARE']),
  R('IL', '以色列', 'Israel', 'イスラエル', ['以色列', 'イスラエル'], ['Israel'], ['ISR']),
  R('ZA', '南非', 'South Africa', '南アフリカ', ['南非', '南アフリカ'], ['South ?Africa', 'Johannesburg'], ['ZAF']),
  R('MX', '墨西哥', 'Mexico', 'メキシコ', ['墨西哥', 'メキシコ'], ['Mexico'], ['MEX']),
  R('NZ', '新西兰', 'New Zealand', 'ニュージーランド', ['新西兰', '紐西蘭', 'ニュージーランド'], ['New ?Zealand'], ['NZL']),
  R('KZ', '哈萨克斯坦', 'Kazakhstan', 'カザフスタン', ['哈萨克'], ['Kazakhstan'], ['KAZ']),
  R('NG', '尼日利亚', 'Nigeria', 'ナイジェリア', ['尼日利亚'], ['Nigeria'], ['NGA']),
  R('EG', '埃及', 'Egypt', 'エジプト', ['埃及'], ['Egypt', 'Cairo'], ['EGY']),
  R('CL', '智利', 'Chile', 'チリ', ['智利'], ['Chile'], ['CHL']),
  R('PK', '巴基斯坦', 'Pakistan', 'パキスタン', ['巴基斯坦'], ['Pakistan'], ['PAK']),
  R('CN', '中国', 'China', '中国', ['中国', '回国', '大陆', '北京', '上海', '广州', '深圳', '杭州'], ['China', 'Beijing', 'Shanghai'], ['CHN']),
]

export function flagOf(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return '🏳️'
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65))
}

const FLAG_RE = /([\u{1F1E6}-\u{1F1FF}]{2})/u
export const LEADING_FLAG_RE = /^\s*(?:[\u{1F1E6}-\u{1F1FF}]{2}|🏳️(?:‍🌈)?|🏴(?:[\u{E0060}-\u{E007F}]+)?)\s*/u

function flagToCode(flag: string): string {
  return [...flag].map((c) => String.fromCharCode(c.codePointAt(0)! - 0x1f1e6 + 65)).join('')
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const COMPILED = REGIONS.map((r) => ({
  region: r,
  cjk: r.cjk.length ? new RegExp(r.cjk.map(escapeRe).join('|')) : null,
  words: new RegExp(`(?:^|[^A-Za-z])(?:${r.words.join('|')})(?![A-Za-z])`, 'i'),
  codes: new RegExp(`(?:^|[^A-Za-z])(?:${r.codes.join('|')})(?![A-Za-z])`),
}))

const BY_CODE = new Map(REGIONS.map((r) => [r.code, r]))

export function regionByCode(code: string) {
  return BY_CODE.get(code)
}

const CN_SUBREGIONS = new Set(['HK', 'TW', 'MO'])

/** 返回地区代码，无法识别时返回 null */
export function detectRegion(name: string): string | null {
  const f = FLAG_RE.exec(name)
  if (f) {
    let code = flagToCode(f[1])
    if (code === 'UK') code = 'GB'
    // 部分订阅会给台湾/香港/澳门节点挂 🇨🇳 旗帜（如 “🇨🇳 Taiwan 01”），优先检查港澳台名称
    if (code === 'CN') {
      const subs = COMPILED.filter((c) => CN_SUBREGIONS.has(c.region.code))
      for (const c of subs) if (c.words.test(name) || c.codes.test(name) || c.cjk?.test(name)) return c.region.code
    }
    if (BY_CODE.has(code)) return code
  }
  // “港”这种单字容易误判，所以先匹配长关键词
  for (const c of COMPILED) if (c.words.test(name)) return c.region.code
  for (const c of COMPILED) if (c.codes.test(name)) return c.region.code
  for (const c of COMPILED) if (c.cjk?.test(name)) return c.region.code
  return null
}

export function regionName(code: string, lang: string): string {
  const r = BY_CODE.get(code)
  if (!r) return code
  if (lang.startsWith('zh')) return r.zh
  if (lang.startsWith('ja')) return r.ja
  return r.en
}
