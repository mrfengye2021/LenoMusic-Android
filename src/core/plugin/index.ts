/**
 * 音源模块对外入口。
 *
 * LenoMusic Android 不再加载外部 JS 插件：这里只提供内置音源管理器、本地文件插件、
 * 响应式读取 hooks 与跨模块类型。插件安装 / 订阅 / 更新 / 运行时已从这条公开路径移除。
 */
import type { IPluginManager } from './types';

/** 裸对象 live-binding，UX / 其他 core 经此用；由 app/container 装配 */
export let pluginManager: IPluginManager;

/** 仅 app/container 调：装配 pluginManager 单例 */
export function providePluginManager(instance: IPluginManager): void {
    pluginManager = instance;
}

export {
    usePlugins,
    useSearchablePlugins,
    usePluginsWithMethods,
    usePluginEnabled,
    usePluginUserVariables,
    usePluginAlternative,
    usePlugin,
} from './hooks';

export { capabilitiesOf } from './capabilities';

export { BuiltinSourceManager } from './builtinManager';

export { pluginQueryKey, retryPluginQuery } from './queryKeys';

export type {
    IPluginManager,
    IPluginTransfer,
    Plugin,
    PluginErrorReason,
    InstallFailure,
    InstallResult,
    InstalledPluginTransfer,
    PluginAlternativeTransfer,
    PluginInstallFailure,
    PluginInstallFailureReason,
    PluginsRestoreResult,
    PluginsTransfer,
    SubscribeSource,
    PluginMethodName,
} from './types';

export type { PluginCapability } from './capabilities';
