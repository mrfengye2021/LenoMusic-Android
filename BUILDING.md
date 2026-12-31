# 构建说明

本文说明如何从源码构建 LenoMusic-Android。当前主要交付目标是 **Android**；iOS 工程沿自上游，不在本文的验证范围内。

## 1. 环境要求

| 工具 | 版本 / 说明 |
| --- | --- |
| Node.js | ≥ 22.22.1；CI 使用 Node 22，本次构建使用 Node 24.19.0 |
| npm | 随 Node 安装，使用仓库内的 `package-lock.json` 安装依赖 |
| JDK | 17（`JAVA_HOME` 指向 JDK 17） |
| Git | 用于拉取源码与 TagLib 子模块 |
| Android SDK | `platforms;android-37.0`、`build-tools;37.0.0`、`ndk;27.1.12297006`、`cmake;3.31.6` |
| Gradle | 使用仓库自带 Wrapper（9.4.1），不需要全局安装 |

原生 Android 还要能访问 Google Maven、Maven Central、JitPack 等仓库。Windows 上建议启用长路径支持（`LongPathsEnabled=1`），并使用 CMake 3.31.6；较旧的 NDK / CMake 组合在处理部分 C++ codegen 路径时会失败。

## 2. 获取源码

首次克隆时一并拉取子模块：

```bash
git clone --recurse-submodules https://github.com/mrfengye2021/LenoMusic-Android.git
cd LenoMusic-Android
```

已经克隆过仓库时补齐子模块：

```bash
git submodule update --init --recursive
```

TagLib 位于 `cpp/taglib-engine/third_party/taglib`，通过仓库根目录的 `.gitmodules` 固定版本。**缺少该子模块时，原生音频标签引擎无法编译。** 如果网络下载子模块失败，可以重试，或先在 `cpp/taglib-engine/third_party/taglib` 手动放入对应版本的 TagLib 源码。

安装 JS 依赖：

```bash
npm ci
```

`npm ci` 会严格按 `package-lock.json` 安装依赖，也会执行仓库里的 `prepare` 脚本。不要提交 `node_modules/`。

## 3. 配置 Android SDK 与 JDK

任选一种 SDK 定位方式：

**环境变量**

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-17'
$env:ANDROID_HOME = 'C:\Users\<你>\AppData\Local\Android\Sdk'
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
```

**本地配置文件**：在 `android/local.properties` 写入 SDK 路径（该文件已被 `.gitignore` 忽略）：

```properties
sdk.dir=C:/Users/<你>/AppData/Local/Android/Sdk
```

如果 Android SDK 组件尚未安装，可以通过 Android Studio 的 SDK Manager，或 `sdkmanager` 安装：

```bash
sdkmanager "platforms;android-37.0" "build-tools;37.0.0" "ndk;27.1.12297006" "cmake;3.31.6"
```

构建时还需要确认 JDK 17 生效，例如：

```powershell
& "$env:JAVA_HOME\bin\java.exe" -version
```

## 4. 调试构建

### 方式一：Metro + React Native CLI

在设备或模拟器已连接的情况下，打开两个终端：

```powershell
# 终端 1：启动 Metro / Expo 开发服务器
npm start

# 终端 2：安装调试包（不自动启动打包器，使用终端 1 的 Metro）
npm run android
```

`npm run android` 等价于 `react-native run-android --no-packager`。如果设备没有识别到，先执行 `adb devices` 确认连接。

### 方式二：直接构建 Debug APK

```powershell
cd android
.\gradlew.bat :app:assembleDebug --console=plain
```

产物在 `android/app/build/outputs/apk/debug/`。调试包使用仓库内置的 `android/app/debug.keystore`，无需另外配置签名。要运行这个 APK，仍然需要可用的 Metro 服务，或者使用 Release 包自带 JS 与资源。

只编译某一个 ABI 可以加参数，例如只构建 arm64：

```powershell
.\gradlew.bat :app:assembleDebug -PreactNativeArchitectures=arm64-v8a --console=plain
```

## 5. Release 构建与签名

### 5.1 准备签名

Release 包必须使用自己的签名密钥。签名相关文件都已被 `.gitignore` 忽略，不要把密钥、口令或 `keystore.properties` 提交到仓库或发给他人。

需要准备：

1. 密钥文件：`android/app/lenomusic-release.keystore`
2. 签名配置：`android/keystore.properties`

可先生成一个新的 PKCS12 / JKS 密钥（按提示设置口令，妥善备份）：

```powershell
keytool -genkeypair -v -keystore android/app/lenomusic-release.keystore -alias lenomusic -keyalg RSA -keysize 2048 -validity 10000
```

`android/keystore.properties` 示例（尖括号部分替换成自己的值）：

```properties
RELEASE_STORE_FILE=lenomusic-release.keystore
RELEASE_STORE_PASSWORD=<密钥库口令>
RELEASE_KEY_ALIAS=<密钥别名>
RELEASE_KEY_PASSWORD=<密钥口令>
```

`RELEASE_STORE_FILE` 相对 `android/app/` 解析。`android/app/build.gradle` 会读取这个配置；存在配置时 Release 构建使用该签名，缺少配置时 Release 签名不完整，构建或安装会失败。**后续升级必须使用同一把签名密钥**，否则无法覆盖安装旧版本。

### 5.2 构建

Windows PowerShell：

```powershell
cd android
.\gradlew.bat :app:assembleRelease --console=plain
```

macOS / Linux：

```bash
cd android
./gradlew :app:assembleRelease --console=plain
```

默认 `android/gradle.properties` 的 `reactNativeArchitectures` 为 `armeabi-v7a,arm64-v8a,x86,x86_64`，会生成各 ABI 分包和 universal 包。

产物在 `android/app/build/outputs/apk/release/`：

| 文件 | 适用设备 |
| --- | --- |
| `app-universal-release.apk` | 任意架构，通用安装包 |
| `app-arm64-v8a-release.apk` | 绝大多数 Android 10+ 手机 |
| `app-armeabi-v7a-release.apk` | 32 位 ARM 设备 |
| `app-x86-release.apk` | x86 模拟器 / 设备 |
| `app-x86_64-release.apk` | x86_64 模拟器 / 设备 |

只构建某一个 ABI 时，例如：

```powershell
.\gradlew.bat :app:assembleRelease -PreactNativeArchitectures=arm64-v8a --console=plain
```

单 ABI 构建不会再额外生成 universal 包。`dist/` 是本机整理发布包的目录，被 `.gitignore` 忽略；Gradle 本身不会把产物复制过去，需要发布时自行复制并校验哈希。

### 5.3 版本号

- `package.json` 的 `version` 决定 `versionName`，同时推导 Android `versionCode`（`400000 + 主版本 × 10000 + 次版本 × 100 + 修订号`）。
- 发版前同时更新 `package.json` 与 `package-lock.json` 的版本，并按 `AGENTS.md` 的规则维护 `changelog.md`。
- 已发布版本不要复用同一个版本号和签名密钥重新发布，避免升级检测和覆盖安装异常。

## 6. 构建后的自检

在项目根目录执行：

```powershell
npm run typecheck
npx eslint .
npm run depcruise
npm test
```

发布前再检查：

- Release APK 可以安装并启动，包名为 `com.lenomusic.android`。
- 关于页、权限申请（通知 / 文件访问）、下载目录与离线播放能正常工作。
- 如果修改了原生模块或构建脚本，同时构建 `arm64-v8a` 与 universal 包做基本验证。
- 变更记录与文档同步更新。

全量 Jest 在资源较少的机器上可以加 `--runInBand` 降低并行压力：

```powershell
npx jest --runInBand
```

## 7. 清理构建产物

```powershell
# 清掉 Android 构建输出与原生临时目录（React Native CLI）
npm run clean

# 或者只清理 Gradle 产物
cd android
.\gradlew.bat clean
```

`node_modules/`、`android/app/build/`、`android/.gradle/`、`android/app/.cxx/`、`build/`、`dist/`、`docs/`、`.bundle/`、签名文件、本地 SDK 配置和日志都在 `.gitignore` 中，不需要手动删除，也不要强制加入 Git。

## 8. 常见问题

| 现象 | 处理 |
| --- | --- |
| 找不到 `taglib/toolkit/taglib.h` 或 TagLib 相关 CMake 报错 | 没有初始化子模块：执行 `git submodule update --init --recursive` |
| CMake / NDK 版本报错 | 安装 `ndk;27.1.12297006` 与 `cmake;3.31.6`，并确认 SDK 路径指向正确 |
| `SDK location not found` | 配置 `ANDROID_HOME`，或写入被忽略的 `android/local.properties` |
| Java 版本错误 | 将 `JAVA_HOME` 切到 JDK 17，并重启终端 / Gradle Daemon |
| 调试包安装后白屏或提示找不到 JS | 单独启动 `npm start`，保持 Metro 运行 |
| Release 安装 / 签名失败 | 检查 `android/keystore.properties`、密钥文件路径和口令；首次正式发布前建议先用 `assembleDebug` 验证其他链路 |
| Windows 原生编译报路径过长 | 启用 Windows 长路径支持，并使用 CMake 3.31.6 |
| 下载构建依赖失败 | 检查网络与代理，清理 Gradle 缓存后重试，例如 `.\gradlew.bat --stop` 后重新构建 |

## 9. GitHub Actions 说明

仓库的 `.github/workflows/` 与 `.github/actions/build-android/` 保留了上游的自动构建 / 发布脚本，签名密钥通过 GitHub Environment 的 secrets 注入，不进入仓库。

当前工作流仍按上游习惯以 `master` 为主要分支（CI 触发分支为 `master`、`v1`、`dev`），而新仓库默认分支为 `main`。如果要在本仓库启用这些流程，需要先按实际分支与签名环境调整触发条件、分支保护和 secrets；本地构建不依赖这些工作流。
