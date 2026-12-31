<div align="center">

<img src="./src/assets/images/app-icon.png" width="120" alt="LenoMusic">

# LenoMusic-Android

**LenoMusic 的 Android 客户端，基于 [MusicFree](https://github.com/maotoumao/MusicFree) 1.0.2 二次开发。**

Android 10+ · 包名 `com.lenomusic.android` · 当前版本 `1.3.0`

[项目仓库](https://github.com/mrfengye2021/LenoMusic-Android) · [构建说明](./BUILDING.md) · [架构说明](./ARCHITECTURE.md) · [更新日志](./changelog.md)

</div>

## 项目介绍

LenoMusic 原本是面向 Windows / Linux 的多音源音乐搜索与下载工具。LenoMusic-Android 将它的在线音源能力带到了 Android 客户端：应用内置酷我、网易云、酷狗、QQ 音乐和音乐库五路音源，不需要额外安装插件，就能搜索、在线播放、下载歌曲，并自动匹配歌词。

本项目是从 MusicFree 二次开发而来的非官方衍生客户端，保留并改造了其播放器内核、本地音乐、歌单、下载管理、歌词、均衡器和桌面小部件等能力，同时换用了 LenoMusic 的名称、图标、启动图和内置音源。Android applicationId 为 `com.lenomusic.android`，可以与上游版本并存安装。

项目仅提供 Android 客户端，仓库不包含 iOS 原生工程。

## 主要功能

- **多源搜索**：搜索页可勾选酷我 / 网易云 / 酷狗 / QQ 音乐 / 音乐库，只搜选中的平台，选择会被记住；支持 `歌名:`、`歌手:`、`专辑:` 字段筛选，结果带音源、格式和文件大小。
- **播放与系统集成**：通知栏和锁屏显示封面、进度及上一首 / 暂停 / 下一首，歌词按钮直接显示「歌词」二字；支持桌面歌词、车机 / 蓝牙歌词、投放、桌面小部件和音频均衡器。
- **移动网络保护**：首次使用移动网络播放或下载时会询问是否继续，确认后自动打开对应设置项。
- **下载与离线使用**：下载歌曲时保存音频、同名 `.lrc` 和封面，并把歌词、封面写入音频标签；默认下载目录为 `/storage/emulated/0/Music/LenoMusic`，默认音乐缓存上限为 1 GB。音源不可用时，本地歌曲优先使用本机封面和歌词。
- **本地音乐**：扫描本机歌曲，按歌曲 / 专辑 / 歌手 / 文件夹浏览，支持目录白名单与排除目录；「本地音乐」中的下载歌曲与下载管理页各司其职。
- **歌单**：支持本地歌单、我喜欢、收藏远程歌单、批量管理与排序；可导入 QQ 音乐歌单，未匹配到音源的歌曲会保留并置灰显示，不进入播放队列。
- **备份与恢复**：备份保存到应用私有 `files/backup` 目录，设置中显示备份目录和最近备份路径，路径支持长按复制；可以恢复最新本地备份，也可以从文件或链接恢复。
- **外观**：默认淡青主题，另有暖橙、湛蓝、青绿、紫罗兰、樱粉等配色；支持浅色 / 深色模式和自定义主题。

### 插件体系与音源边界

本项目**不再提供第三方插件体系**：没有插件管理、安装、订阅、更新或卸载入口，也不接受插件安装深链和 `.js` 插件文件。搜索、取链和歌词统一走内置音源管理器。

在线音源通过各平台公开接口与第三方解析通道获取，接口变更、地区限制或版权策略都可能影响结果。本项目**不提供内容分发，也不绕过平台登录或付费限制**。`音乐库` 音源的上游接口目前可能返回空结果。请仅将项目用于学习与个人用途。

## 安装

发布包以 [GitHub Releases](https://github.com/mrfengye2021/LenoMusic-Android/releases) 为准。本地整理发布包的 `dist/` 目录已加入 `.gitignore`，不会提交到 Git。

自行打包请参阅 [BUILDING.md](./BUILDING.md)。同一个版本会按 ABI 提供通用包与单架构包，功能和版本号一致，按设备架构选择一个安装即可。

- 最低支持 Android 10（API 29）。
- 首次安装需要允许「安装未知来源应用」。
- Android 11+ 首次使用公共下载目录（或恢复默认下载目录）时，需要开启「所有文件访问」权限，应用会主动跳转到授权页。

## 文档

| 文档 | 内容 |
| --- | --- |
| [BUILDING.md](./BUILDING.md) | 环境要求、克隆与子模块、调试构建、签名与 Release 构建、校验命令 |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | 分层架构、启动流程、core 模块职责、关键数据流、原生层与代码组织 |
| [AGENTS.md](./AGENTS.md) | 面向贡献者与 AI 代理的开发规则，也是架构依赖边界的规则源 |
| [CONTRIBUTING.md](./CONTRIBUTING.md) | 反馈问题与参与贡献的方式 |
| [changelog.md](./changelog.md) | 各版本变更记录 |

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
- 第三方依赖许可见 [`NOTICE`](./NOTICE)，完整清单可通过 `npm run licenses` 生成与查看。

本项目与 MusicFree、LenoMusic 官方均无隶属关系，仅供学习与个人使用。
