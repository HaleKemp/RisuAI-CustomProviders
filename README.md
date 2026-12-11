> **第三方修改版 / Unofficial fork**
>
> 本仓库基于 [kwaroran/RisuAI](https://github.com/kwaroran/RisuAI)（GPL-3.0）修改，新增“模型供应商（中转站）”功能，说明见 [CUSTOM_PROVIDERS.md](./CUSTOM_PROVIDERS.md)。
>
> - 与上游作者无隶属关系，不代表上游立场，也不会向上游仓库写入任何内容。
> - 修改部分同样以 GPL-3.0 发布，并保留原项目版权与许可证。
> - 这是非官方版本，请勿将本仓库的问题反馈给上游作者。

> **友情提示（非正式）**：本修改版由 DeepSeek V4.1 Flash 1017 在“许愿”模式下开发，作者全程只负责说“Yes”，没有审查任何代码漏洞，仅验证了功能可跑通。介意的话请自行 review，或直接使用上游原版；踩到坑欢迎提 Issue。

## 这个修改版做了什么

在原版 RisuAI 的基础上，本仓库增加了**模型供应商（中转站）**支持：不再局限于官方模型接口，可以把任意 OpenAI / Anthropic / Gemini 兼容的中转站接入，并在模型选择器里直接挑选具体模型来写作、跑团或聊天。

- **多供应商管理**：可添加任意数量的供应商，各自拥有独立的 Base URL、API Key 和模型列表。
- **三种协议兼容**：OpenAI 兼容、Anthropic 兼容、Gemini 兼容，自动补全 `/chat/completions`、`/messages`、`generateContent` 请求路径。
- **模型列表**：一键请求 `/models` 并勾选；不提供该接口的站点可手动填写模型 ID。
- **选择器分组**：供应商会以自身名称出现在主模型、辅助模型、回退模型等所有模型选择器中。
- **请求参数控制**：支持供应商级额外参数与自定义请求头，例如 `temperature=0.8`、`header::X-Foo=bar`。
- **网络容错**：优先直连，失败自动回退应用代理，并规避代理缓存串数据；网络受限时可配合 Node 服务器模式绕过浏览器 CORS。
- **兼容与安全**：旧存档自动补全字段；设置导出会排除供应商密钥。

详细使用说明与故障排查见 **[CUSTOM_PROVIDERS.md](./CUSTOM_PROVIDERS.md)**。

> 以下为上游原版介绍，未作改动。

# Risuai

<picture>
  <img alt="text" src="https://raw.githubusercontent.com/kwaroran/Risuai/refs/heads/main/public/logo_typo_small.avif" width="400"/>
</picture>

[![Svelte](https://img.shields.io/badge/svelte-5-red?logo=svelte)](https://svelte.dev/) [![Typescript](https://img.shields.io/badge/typescript-5.9-blue?logo=typescript)](https://www.typescriptlang.org/) [![Tauri](https://img.shields.io/badge/tauri-2.5-%2324C8D8?logo=tauri)](https://tauri.app/) [![Vite](https://img.shields.io/badge/vite-8-%23646CFF?logo=vite)](https://vite.dev/) [![Tailwind CSS](https://img.shields.io/badge/tailwindcss-4-%2306B6D4?logo=tailwindcss)](https://tailwindcss.com/)

Risuai, or Risu for short, is a cross platform AI chatting software / web application with powerful features such as multiple API support, assets in the chat, regex functions and much more.

# Screenshots

|         Screenshot 1         |         Screenshot 2         |
| :--------------------------: | :--------------------------: |
| ![Screenshot 1][screenshot1] | ![Screenshot 2][screenshot2] |
| ![Screenshot 3][screenshot3] | ![Screenshot 4][screenshot4] |

[screenshot1]: https://github.com/kwaroran/Risuai/assets/116663078/cccb9b33-5dbd-47d7-9c85-61464790aafe
[screenshot2]: https://github.com/kwaroran/Risuai/assets/116663078/30d29f85-1380-4c73-9b82-1a40f2c5d2ea
[screenshot3]: https://github.com/kwaroran/Risuai/assets/116663078/faad0de5-56f3-4176-b38e-61c2d3a8698e
[screenshot4]: https://github.com/kwaroran/Risuai/assets/116663078/ef946882-2311-43e7-81e7-5ca2d484fa90

## Features

- **Multiple API Supports**: Supports OpenAI, Claude, Gemini, DeepInfra, Ooba, OpenRouter... and More!
- **Emotion Images**: Display the image of the current character, according to his/her expressions!
- **Group Chats**: Multiple characters in one chat.
- **Plugins**: Add your features and providers, and simply share.
- **Regex Script**: Modify model's output by regex, to make a custom GUI and others
- **Powerful Translators**: Automatically translate the input/output, so you can roleplay without knowing model's language.
- **Lorebook**: Also known as world infos or memory book, which can make character memorize more. 
- **Themes**: Choose it from 3 themes, Classic, WaifuLike, WaifuCut.
- **Powerful Prompting**: Change the prompting order easily, Impersonate inside prompts, Use conditions, variables... and more!
- **Customizable, Friendly UI**: Great Accessibility and mobile friendly
- **TTS**: Use TTS to make the output text into voice.
- **Additional Assets**: Embed your images, audios and videos to bot, and make it display at chat or background!
- **Long-term Memory**: Advanced memory systems including HypaMemoryV2/V3 memory compression, SupaMemory for context management to maintain long-term conversation context.
- And More!

You can get detailed information on https://github.com/kwaroran/Risuai/wiki (Work in Progress)

## Community

- [Discord Server](https://discord.gg/JzP8tB9ZK8)

## Installation

- [Risuai Website](https://risuai.net) (Recommended)
- [Github Releases](https://github.com/kwaroran/Risuai/releases)

### Development prerequisites

- Node.js 22.13+
- pnpm

### Docker Installation

You can also run Risuai using Docker. This method is particularly useful for web hosting.

1. Run the Docker container:
   ```
   curl -L https://raw.githubusercontent.com/kwaroran/Risuai/refs/heads/main/docker-compose.yml | docker compose -f - up -d
   ```

2. Access Risuai at `http://localhost:6001` in your web browser.
