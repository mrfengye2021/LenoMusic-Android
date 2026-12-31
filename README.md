<div align="center">

<img src="./src/assets/images/app-icon.png" width="120" alt="LenoMusic">

# LenoMusic-Android

**LenoMusic 的 Android 客户端，基于 [MusicFree](https://github.com/maotoumao/MusicFree) 1.0.2 二次开发。**

Android 10+ · 包名 `com.lenomusic.android` · 当前版本 `1.3.0`

[项目仓库](https://github.com/mrfengye2021/LenoMusic-Android) · [构建说明](./docs/BUILDING.md) · [架构说明](./docs/ARCHITECTURE.md) · [更新日志](./docs/changelog.md)

</div>

## 项目介绍

LenoMusic 原本是面向 Windows / Linux 的多音源音乐搜索与下载工具。LenoMusic-Android 将它的在线音源能力带到了 Android 客户端：应用内置酷我、网易云、酷狗、QQ 音乐和音乐库五路音源，不需要额外安装插件，就能搜索、在线播放、下载歌曲，并自动匹配歌词。

本项目是从 MusicFree 二次开发而来的非官方衍生客户端，保留并改造了其播放器内核、本地音乐、歌单、下载管理、歌词、均衡器和桌面小部件等能力，同时换用了 LenoMusic 的名称、图标、启动图和内置音源。Android applicationId 为 `com.lenomusic.android`，可以与上游版本并存安装。

项目仅提供 Android 客户端，仓库不包含 iOS 原生工程。

## 安装

发布包以 [GitHub Releases](https://github.com/mrfengye2021/LenoMusic-Android/releases) 为准。本地整理发布包的 `dist/` 目录已加入 `.gitignore`，不会提交到 Git。

自行打包请参阅 [BUILDING.md](./docs/BUILDING.md)。同一个版本会按 ABI 提供通用包与单架构包，功能和版本号一致，按设备架构选择一个安装即可。

- 最低支持 Android 10（API 29）。
- 首次安装需要允许「安装未知来源应用」。
- Android 11+ 首次使用公共下载目录（或恢复默认下载目录）时，需要开启「所有文件访问」权限，应用会主动跳转到授权页。

## 文档

| 文档 | 内容 |
| --- | --- |
| [BUILDING.md](./docs/BUILDING.md) | 环境要求、克隆与子模块、调试构建、签名与 Release 构建、校验命令 |
| [ARCHITECTURE.md](./docs/ARCHITECTURE.md) | 分层架构、启动流程、core 模块职责、关键数据流、原生层与代码组织 |
| [AGENTS.md](./AGENTS.md) | 面向贡献者与 AI 代理的开发规则，也是架构依赖边界的规则源 |
| [changelog.md](./docs/changelog.md) | 各版本变更记录 |
| [README.en.md](./docs/README.en.md) | English introduction |

## 技术栈

- React Native 0.88（New Architecture）+ React 19，bare 工程，不使用 Expo 托管 / CNG。
- TypeScript 5.8、Jest、ESLint、dependency-cruiser。
- Android：Kotlin + 自研 Media3 / ExoPlayer 音频模块，NDK 27、CMake 3.31。
- 原生 C++：TagLib 标签引擎与插件隔离运行时；JS 侧保留独立的 `pluginRuntime` 包。
- 状态与缓存：Jotai（客户端状态）、TanStack Query（服务端状态）、MMKV（持久化）。
- JS 打包和开发服务器使用 Expo CLI（`expo export:embed` / `expo start`），保证 React Native 与 expo 模块所需的 polyfill 被注入。

## 许可与出处

- 播放器内核与绝大部分代码来自 [MusicFree](https://github.com/maotoumao/MusicFree)，遵循 **AGPL-3.0-only**。本项目作为衍生作品同样遵循 AGPL-3.0-only，完整条款见 [`LICENSE`](./LICENSE)。
- LenoMusic 的名称、图标及音源实现来自 [LenoMusic](https://github.com/cheng8214/LenoMusic)，遵循 Apache License 2.0，见 [`LICENSE-LenoMusic`](./LICENSE-LenoMusic)。名称、应用图标、启动图和分享海报沿用自该项目。
- 第三方依赖许可见 [`NOTICE`](./NOTICE)，完整清单可通过 `npm run licenses` 生成到 `build/licenses/` 查看。

本项目与 MusicFree、LenoMusic 官方均无隶属关系，仅供学习与个人使用。
