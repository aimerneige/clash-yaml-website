# Clash 订阅转换工具（离线版）

私有、纯离线的 Clash / Mihomo 订阅工具箱。所有处理都在浏览器本地完成，页面通过 CSP 禁止一切网络请求。

## 功能

- **转换**：Clash YAML / sing-box JSON / 分享链接 / Base64 订阅互转；筛选、正则重命名、国旗 Emoji、去重、排序；节点参数（UDP、跳过证书验证、TFO）；配置模板（仅节点 / 基础 / 完整分流 / 保留原配置）；完整分流可拖动调整各分类的优先级、单独开关；自定义规则提供可视化编辑（某网站直连 / 走代理 / 屏蔽、某 IP 或程序直连等），也可切换为文本直接编辑。
- **标准化**：导入多份订阅 → 提取服务器 → 合并去重 → 按模板统一命名（`{flag} {region} {index}` 等）→ 按地区 / 来源分组，生成自己的订阅。
- **脱敏**：替换凭证、服务器地址、SNI、公钥、订阅链接、控制器密钥、私有 DNS ID 等，相同原值映射到相同占位符；提供对照表，可把 AI 修改后的配置还原成真实值。

支持协议：ss（含 obfs / v2ray-plugin）、ssr、vmess、vless（Reality / Vision）、trojan、hysteria、hysteria2、tuic、anytls、socks5、http(s)、wireguard。

## 开发

```bash
npm install
npm run dev      # 开发服务器
npm test         # 核心逻辑单元测试
npm run build    # 输出 dist/index.html（单文件，可直接双击离线打开）
```

## 结构

- `src/core/` 纯 TypeScript 的解析 / 生成 / 脱敏逻辑，不依赖 UI
- `src/components/` 自定义 Material Design 3 组件（按钮、菜单、选择器、开关、对话框、Snackbar 等）
- `src/i18n/` 多语言。新增语言：在 `locales/` 新建文件（类型 `Messages` 会检查是否缺词条），再到 `i18n/index.ts` 的 `LOCALES` 追加一行
- `src/theme/` 基于种子色的 MD3 动态配色，亮 / 暗 / 跟随系统
