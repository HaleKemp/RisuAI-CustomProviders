# 模型供应商（中转站）功能说明

本项目在原版 RisuAI 的基础上增加了 **模型供应商管理**：可以添加任意数量的中转站 / 自建网关 / OpenAI 兼容服务，获取或填写模型列表，然后在模型选择器里直接挑选具体模型来工作。

## 在哪里使用

打开 **设置 → 聊天机器人 → 模型** 标签页，在“模型 / 辅助模型”选择器下方可以看到 **“模型供应商（中转站）”** 区域。

1. 点击 **添加供应商**。
2. 填写：
   - **供应商名称**：随便起，例如 `My Relay`、`某中转站`。
   - **接口类型**：`OpenAI 兼容` / `Anthropic 兼容` / `Gemini 兼容`。
   - **Base URL**：中转站给你的接口地址。
   - **API Key**：中转站给你的密钥。
3. 点击 **获取模型列表**（需要该站点支持 `GET /models`），勾选要用的模型；也可以手动输入模型 ID 后点 **添加**。
4. 在页面上方的 **模型** 选择器里，会多出以供应商命名的分组，点开选择具体模型即可。

> 选择器里的模型 ID 形如 `xprovider:::<供应商ID>:::<模型ID>`，供应商改名、换 Key、换地址后无需重新选择模型。

## Base URL 怎么填

程序会自动补全请求路径，下面两种写法都可以：

| 类型 | 可填写的 Base URL | 实际请求地址 |
| --- | --- | --- |
| OpenAI 兼容 | `https://api.example.com` | `https://api.example.com/v1/chat/completions` |
| OpenAI 兼容 | `https://api.example.com/v1` | `https://api.example.com/v1/chat/completions` |
| OpenAI 兼容 | `https://api.example.com/v1/chat/completions` | 原样使用 |
| Anthropic 兼容 | `https://api.example.com/v1` | `https://api.example.com/v1/messages` |
| Gemini 兼容 | `https://api.example.com/v1beta` | `https://api.example.com/v1beta/models/<模型>:generateContent` |

如果站点路径比较特殊（例如 `https://xxx.com/openai/v1`），直接填写到版本号为止即可；仍然不对的话，OpenAI 兼容类型可以直接填完整的 `/chat/completions` 地址。

## 额外请求参数（可选）

展开供应商卡片底部的输入框，每行一个 `key=value`，会合并进请求体；`header::` 前缀表示加到请求头：

```
temperature=0.8
top_k=40
header::X-Custom-Auth=value
```

与内置模型页面的“额外参数”语法一致，支持 `json::`、`true` / `false`、`null`、`{{none}}` 等写法。

## 常见问题

- **Failed to fetch / 获取模型列表失败**：浏览器不允许跨域（CORS）或访问不到 Risu 的公共代理。程序会先尝试直接请求，失败后再走应用代理；如果两者都被拦截：
  - 优先改用 **Node 服务器模式**：`pnpm build` 后运行 `pnpm runserver`（或 `server.bat`），它自带同源 `/proxy2`，聊天和获取模型都不受浏览器 CORS 限制；
  - 或使用桌面版（Tauri，原生网络请求）；
  - 仍然不行时，直接**手动填写模型 ID**（不依赖 `/models` 接口），只要聊天请求本身能通就能用。
- **获取模型列表失败 / HTTP 404**：部分中转站不提供 `/models` 接口，手动填写模型 ID 即可正常聊天；程序也会自动尝试 `/models`、`/v1/models` 等常见路径。
- **HTTP 401 / 403**：检查 API Key，以及该站点是否要求 `Authorization: Bearer`（OpenAI 类型）或 `x-api-key`（Anthropic 类型）。
- **浏览器版提示 “You are trying local request on web version”**：浏览器安全策略不允许网页访问 `localhost` / `127.0.0.1`。请使用 Node 服务器模式或桌面版，或在网页版里指向公网地址。
- **一直转圈 / 超时**：确认 Base URL 能被本机访问；Claude / Gemini 兼容站点的路径可能和官方不同，必要时用额外参数覆盖请求头。

## 运行方式建议

| 方式 | 命令 | 适用场景 |
| --- | --- | --- |
| 开发预览 | `pnpm dev` | 改代码、调试（浏览器 CORS 限制仍然存在） |
| 生产构建 | `pnpm build` → `pnpm preview` | 静态部署（仍有浏览器 CORS 限制） |
| **Node 服务器（推荐）** | `pnpm build` 后 `pnpm runserver` / `server.bat` | 中转站不返回 CORS 头、或访问不到公共代理时；请求由本机 Node 转发 |
| 桌面版 | 需要 Rust 工具链执行 `pnpm tauri build` | 原生网络请求，无 CORS 问题 |

Node 服务器模式跳过法律提示需要在启动时设置环境变量：`VITE_RISU_LEGAL_CONFIGURED=TRUE`（服务器会把它注入页面）。

## 实现位置

| 文件 | 作用 |
| --- | --- |
| `src/ts/model/customProviders.ts` | 供应商数据结构、地址拼接、模型 ID 编解码、模型列表解析 |
| `src/ts/model/modellist.ts` | `getModelInfo()` 解析 `xprovider:::` 模型 |
| `src/ts/process/request/request.ts` | 请求路由：注入 customURL / API Key / internalID |
| `src/ts/process/request/shared.ts` | 供应商级额外请求参数 |
| `src/ts/storage/database.svelte.ts` | `db.customProviders` 字段与旧存档兼容 |
| `src/lib/Setting/Pages/Model/CustomProvidersSettings.svelte` | 供应商管理 UI |
| `src/lib/UI/ModelList.svelte` | 模型选择器中的供应商分组 |
| `src/lib/Setting/Pages/BotSettings.svelte` | 设置页挂载入口 |
| `src/lang/en.ts` / `src/lang/cn.ts` | 文案 |

数据保存在存档数据库的 `customProviders` 字段中；导出设置时与 `customModels` 一样会被排除，避免泄露 API Key。
