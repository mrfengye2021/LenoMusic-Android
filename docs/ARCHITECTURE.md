# 架构说明

本文介绍 LenoMusic-Android 的实现结构，适合第一次阅读源码或准备修改代码的开发者。开发约定、命名规则和提交规范以 [`AGENTS.md`](../AGENTS.md) 为准；环境准备和构建步骤见 [`BUILDING.md`](./BUILDING.md)。

## 1. 技术栈与运行边界

- **UI**：React Native 0.88（New Architecture）+ React 19，bare 工程，原生工程目录由仓库手动维护，不使用 Expo 托管（CNG）。
- **JS 构建**：Metro 负责开发服务器，Expo CLI 负责打包（Android 使用 `expo export:embed`）。expo 运行时依赖的 polyfill 只在 Expo CLI 中注入，不能用 `react-native bundle` 替代。
- **Android 原生**：Kotlin + Media3 / ExoPlayer，使用 NDK 27 与 CMake 3.31 编译 C++ 模块。最低 Android 10（API 29），targetSdk 36。
- **包名**：applicationId 为 `com.lenomusic.android`；Kotlin 包名 / namespace 沿用上游的 `fun.upup.musicfree`，以便与上游版本并存安装。
- **类型与状态**：TypeScript；客户端状态用 Jotai，服务端状态用 TanStack Query，持久化用 MMKV 与 `core/config` 封装的配置。

### 1.1 仓库目录

| 路径 | 职责 |
| --- | --- |
| `src/` | 业务与界面源码，按 `app` / `pages` / `widgets` / `components` / `core` / `native` / `infra` 等分层 |
| `android/` | Android 原生工程：Kotlin 模块、资源、Gradle 构建与 app 级 CMake |
| `cpp/` | 原生 C++：TagLib 标签引擎与插件隔离运行时 |
| `scripts/` | 构建辅助、图标生成、第三方许可清单等开发脚本 |
| `docs/` | 架构、构建、更新日志、开发规范与评审清单 |
| `release/` | 应用更新清单 `version.json` |
| `dist/` | 本地整理 APK 的目录，已被 `.gitignore` 忽略，不提交 |
| 根目录 | 只保留入口文件（`index.js`、`App.tsx`、`app.json`）、包与工具配置，以及 `README`、许可、`NOTICE` 和供编码代理自动读取的 `AGENTS.md` |

应用不再向用户提供第三方插件安装、管理入口。搜索、取链、歌词与歌单导入统一由 **BuiltinSourceManager** 和 `src/core/plugin/builtin/` 下的内置实现提供。`src/pluginRuntime`、`cpp/plugin-runtime` 与插件协议仍保留在代码库中，构建时也会生成运行时资源，但当前产品入口不会加载用户安装的插件。

## 2. 分层与依赖方向

```text
app → pages → widgets → components → design
  \       \        \
   \       \        → core → { native, infra } → native/specs
    \       → design
     → core
所有层 → utils / types（叶子）
```

实际边界由 `.dependency-cruiser.js` 静态检查（`npm run depcruise`）：

| 目录 | 职责 | 主要约束 |
| --- | --- | --- |
| `src/app` | 组合根：启动序列、容器装配、导航、Provider、深链、错误边界 | 只有 `app` 可以 import `app`；UI 的其它层不得反向依赖 |
| `src/pages` | 路由页面，负责组装页面组件与 hook，一个路由一个目录 | 页面之间禁止互相 import；共享 UI 提升到 `widgets` |
| `src/widgets` | 跨页面复用的业务组件、业务弹层、播放条等 | 可以依赖 `core`、`components`、`design`，不能 import `pages` |
| `src/components` | 纯 UI 组件与 overlay 壳 | 不 import `core`、`widgets`、`pages`、`native`、`infra` |
| `src/design` | 颜色、间距、字体等语义 token 与主题基础 | 近叶子，只依赖 `utils` / `types` |
| `src/core` | 领域逻辑与有状态服务：播放、歌单、下载、歌词、备份等 | 不依赖任何 UI；`core` 模块之间仅允许 `import type`，运行时依赖经容器注入 |
| `src/native` | 原生桥接层 | 不依赖 UI、`core`、`infra`；契约只在 `native/specs` |
| `src/infra` | 与领域无关的副作用能力：文件、权限、剪贴板、存储、时钟等 | 只能依赖自身、`native/specs`、`utils`、`types` |
| `src/utils`、`src/types` | 确定性纯计算与跨层共享类型 | 叶子层，不依赖其它 `src` 层 |
| `src/pluginRuntime` | 可独立打包的隔离运行时、协议与宿主侧运行时池 | 不依赖 `src` 其它目录；外部只可引用 `protocol.ts`、`wire.ts` 和 `host/` |
| `src/dev` | 仅开发环境使用的探针和调试页 | 只能从 `app` 进入，不能渗入发布路径 |

### 组件放哪里

- 只做展示、不碰业务：`components/`。
- 触碰 `core` 且跨页复用：`widgets/`。
- 只服务单个页面：`pages/<route>/components` 或 `hooks`。
- 业务弹层 / 面板：`widgets/overlays`；纯遮罩、动画与 Shell：`components/overlay`。
- 领域规则：`core/<module>`；纯计算：`utils/`；领域无关副作用：`infra/`。
- 跨层类型：`types/`；模块内部类型：`core/<module>/types.ts`。

## 3. 启动流程与组合根

入口链路：

```text
index.js
  → bootstrap()
      → assembleContainer()        // 同步装配 core 单例
      → App
          → ErrorBoundary（外层）
          → Providers              // 手势 / 键盘 / 安全区 / Query / 导航 / Overlay
          → ErrorBoundary（内层）
          → RootNavigator
```

`src/app/bootstrap/index.ts` 的启动顺序：

1. `assembleContainer()` 按依赖拓扑构造并注入 core 单例（`src/app/container.ts` 是唯一知道具体实现的地方）。
2. 安装错误处理器，恢复主题、语言、深链与通知权限偏好。
3. 执行 `playlist.setup()`、`pluginManager.setup()`、`player.setup()` 等异步初始化，均不阻塞首屏。
4. 播放器就绪后建立歌词、音效、桌面歌词、车机 / 蓝牙歌词、投放、下载等订阅。
5. 启动末尾清理残留下载任务、迁移旧下载并请求通知权限。

`core` 模块采用“类 + `provideX` + `export let x`”的形式，由容器构造注入依赖，模块之间不直接创建彼此。UI 只能从 `core/<module>/index.ts` 这个统一入口导入，不能深入内部文件。

## 4. core 模块职责

| 模块 | 职责 |
| --- | --- |
| `config` | 配置 schema、默认值、读写与变更通知 |
| `plugin` | 内置音源管理器、插件协议兼容层、搜索 / 取链 / 歌词调用接口 |
| `player` | 播放队列、当前曲、播放控制、错误与恢复；JS 侧持有权威队列 |
| `lyric` | 歌词获取、匹配、时间轴解析、进度同步与手动翻译 / 偏移 |
| `localMusic` | 本地音乐扫描与索引、文件权限、旧下载迁移 |
| `download` | 下载队列、并发与重试、文件落盘、封面 / 歌词 / 标签处理 |
| `mediaMeta` | 歌曲级元数据：本地文件锚点、下载关联、歌词偏移、关联歌词等 |
| `playlist` | 本地歌单、我喜欢、收藏远程歌单、排序与批量增删 |
| `history` | 最近播放记录与保留策略 |
| `mediaLibrary` | Android Auto / 车机 / 蓝牙的媒体浏览树 |
| `backup` | 备份信封序列化、本地目录导入导出、旧格式兼容 |
| `theme` | 主题偏好、主题包、背景与外观设置 |
| `audioEffect` | 均衡器与音效包、原生音效链同步 |
| `cast` | 投放设备发现、会话与状态镜像 |
| `sleepTimer` | 定时关闭 |
| `floatingLyric` | Android 桌面悬浮歌词 |
| `sessionLyric` | 车机 / 蓝牙歌词会话 |
| `appWidget` | 桌面小部件数据（当前曲与歌词卡） |
| `appUpdate` | 版本清单读取与更新检查 |
| `errorLog` | 错误日志采集与导出 |

## 5. 关键数据流

### 5.1 搜索

```text
SearchPage
  → core/plugin（BuiltinSourceManager）
  → core/plugin/builtin/*（酷我 / 网易云 / 酷狗 / QQ / 音乐库）
  → 平台接口 / 解析通道
  → 归一化为 MusicItem
```

搜索页只展示选中的平台并按平台顺序合并结果。QQ 音乐额外实现单曲详情补全与歌单导入：导入 QQ 歌单时，先读取歌单曲目，再通过官方搜索建议与 vkeys 搜索匹配音源；匹配失败的歌曲以 `unavailable: true` 保留，在歌单里置灰显示，播放与「全部播放」会跳过它们。

### 5.2 播放

```text
Player.replaceQueueAndPlay / play
  → JS 权威队列
  → core/plugin.getMediaSource(item)
      → 内置音源解析直链
      → 或本地平台读取本地文件
  → native AudioEngine（Media3 / ExoPlayer）
```

`player` 维护队列、当前曲、播放模式和错误状态；原生播放层只负责播放与状态回传，不含业务队列。Android 原生播放模块采用 curr + next 两槽的 pull 模型，JS 提前解析下一首，原生按需拉取，避免切歌时卡顿。

### 5.3 下载与离线歌词 / 封面

```text
下载请求 → core/download 排队
  → 解析音源 → 原生下载引擎写文件
  → 同名 .lrc、封面图片
  → 写音频标签 / 更新 mediaMeta 与本地音乐索引
```

默认下载目录是公共存储的 `Music/LenoMusic`，缓存上限默认 1 GB。`localMusic` 扫描下载目录，识别音频、同名 `.lrc` 和封面；离线播放时优先使用音频内嵌标签与本机文件，因此在线音源不可用也不影响已下载歌曲的封面和歌词。备份只包含歌单、配置与媒体元数据，不包含音频文件和下载记录。

### 5.4 歌单与集合内搜索

歌单详情页面订阅 `core/playlist` 的实时详情。集合内搜索（`SearchInList`）为两种来源分别处理：

- **本地歌单**：通过 `useSearchInListMusic` 订阅当前歌单详情。用户在搜索结果中「从歌单移除」后，详情 store 更新，搜索页的列表与索引立刻刷新，不需要重新搜索。
- **历史 / 本地库 / 远程集合**：使用进入搜索时的一次性快照；这些来源的移除动作不会回写歌单 store，搜索结果保持稳定的快照语义。

### 5.5 备份与恢复

`core/backup` 负责组装带版本号的备份信封，保存本地歌单（含我喜欢）、收藏歌单、`mediaMeta` 中的歌词偏移 / 关联歌词以及白名单设置。备份写入应用私有 `files/backup` 目录，也可从文件或链接读取恢复；旧版 `musicfree-backup` 信封可兼容解析。备份不包含音频文件、下载记录、缓存、插件与凭据。

### 5.6 本地音乐与离线兜底

`localMusic` 扫描用户指定目录和默认下载目录，按平台身份与 `MediaRef` 建立索引；`mediaMeta` 负责把歌曲身份与本地文件路径关联起来。`player` 取源时先判断本地文件是否存在，再回退到在线音源。本地歌曲的标签、封面、歌词由 `cpp/taglib-engine`、同名 sidecar 与内置歌词解析共同提供。

## 6. 状态、持久化与数据契约

- **MusicItem / PluginDefinition 等协议对象**：经过剪贴板、stash、网络或后端返回的展示数据视为不可信 DTO，只作为不可变快照使用；不要在其中写入播放态或缓存。
- **MediaRef**：用 `platform + id` 标识歌曲身份；播放态、下载锚点、歌单成员等按 `MediaRef` 另存于对应 `core` 模块。
- **Jotai**：客户端状态的单一来源，写入通过 core 暴露的命令式 API 完成，避免 UI 直接修改存储。
- **TanStack Query**：远程搜索、歌单、榜单等 server state 的缓存与重试；默认策略在 `src/app/providers.tsx`。
- **MMKV / 文件**：`core/config` 持久化设置；歌单、媒体元数据、下载记录等由各自的 core 模块管理。MMKV key、插件协议字段与原生事件名是兼容契约，不能随意修改。

## 7. 原生层与 C++

- **桥接契约**：`src/native/specs/` 是 TurboModule 的 codegen 契约，名称空间为 `MusicFreeSpecs`；只有 `src/native/` 与 `src/infra/` 可直接引用。
- **Android 原生模块**（`android/app/src/main/java/fun/upup/musicfree/`）：
  - `audio`：Media3 / ExoPlayer 播放与音效链
  - `download`：原生下载引擎
  - `mediaScanner` / `tags`：本地扫描与标签读写
  - `pluginrt`、`cpp/plugin-runtime`：隔离插件运行时的原生宿主
  - `appWidget` / `floatingLyric` / `cast` / `sharedStorage` / `system` / `timer` / `archive`：系统能力
- **C++**：
  - `cpp/plugin-runtime/`：线程、看门狗、消息通道与运行时宿主；平台相关代码通过 `Platform.h` 隔离。
  - `cpp/taglib-engine/`：基于 TagLib 的音频标签引擎，TagLib 作为 Git 子模块引入。
- **代码生成**：`package.json` 的 `codegenConfig` 配置 Android 的 TurboModule 桥接；修改原生接口后需重新生成与构建。
- **插件运行时产物**：由 Gradle 的 `buildPluginRuntime` 任务通过 `scripts/build-plugin-runtime.mjs` 生成；字节码产物不入库。

## 8. 测试与质量门

| 命令 | 检查内容 |
| --- | --- |
| `npm run typecheck` | 主工程与 `src/pluginRuntime` 的 TypeScript 类型 |
| `npm run lint` / `npx eslint .` | ESLint，含单文件行数等约束 |
| `npm run depcruise` | 分层依赖、循环依赖与跨模块引用 |
| `npm test` / `npx jest` | Jest 单元与组件测试，测试文件与源码同目录 |

新增业务逻辑优先补同目录测试；跨层共享的实现放到 `widgets` / `core` 后编写对应 hook 或纯函数测试。不要在 UI 层复制 core 的业务规则。

## 9. 常见改动入口

| 目标 | 入口 |
| --- | --- |
| 新增页面 | `src/pages/<route>/index.tsx`，在 `src/app/navigation/routes.ts` 和 `RootNavigator.tsx` 注册 |
| 新增弹层 | 纯壳放 `src/components/overlay`；业务面板放 `src/widgets/overlays` |
| 新增内置音源 | `src/core/plugin/builtin/` 与 `builtinSources.ts`，复用 `http.ts` 等公共工具 |
| 修改播放逻辑 | `src/core/player`；原生音频在 `android/app/.../audio` |
| 修改下载 / 本地音乐 | `src/core/download`、`src/core/localMusic`、`src/core/mediaMeta` |
| 修改设置项 | `src/core/config`、对应页面分区、三语 locale |
| 修改原生能力 | `src/native/specs` 契约、`android/app/src/main/java/fun/upup/musicfree/`、必要时 C++ |
| 修改构建 / 打包 | `android/app/build.gradle`、`scripts/build-plugin-runtime.mjs` |

更多细则（单文件不超过 600 行、目录结构、导出约定、i18n 与 changelog 规范）见 [`AGENTS.md`](../AGENTS.md)。
