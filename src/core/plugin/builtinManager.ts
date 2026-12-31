import { builtinSourcePlugins } from './builtinSources';
import { localPlugin } from './localPlugin';
import { setPlugins } from './store';

import type {
    IPluginManager,
    IPluginTransfer,
    InstallResult,
    Plugin,
    PluginsRestoreResult,
    PluginsTransfer,
    SubscribeSource,
} from './types';
import type { MediaBase, MediaType } from '@/types';

const INVALID_INSTALL: InstallResult = { ok: false, reason: 'invalid' };
const EMPTY_TRANSFER: PluginsTransfer = {
    installed: [],
    subscriptions: [],
    alternatives: [],
};

/**
 * LenoMusic 的内置音源注册表。
 *
 * 只发布随包编译进来的五个音源与本地文件插件，不扫描用户目录、不加载外部 JS、
 * 不接受安装 / 订阅 / 远程更新。保留 IPluginManager 接口是为了让播放、下载、
 * 歌词与 React hooks 不必了解「内置」这个实现细节。
 */
export class BuiltinSourceManager implements IPluginManager, IPluginTransfer {
    readonly #plugins: readonly Plugin[];

    constructor() {
        this.#plugins = builtinSourcePlugins;
        this.#publish();
    }

    #publish(): void {
        setPlugins(
            new Map(this.#plugins.map(plugin => [plugin.platform, plugin])),
        );
    }

    async setup(): Promise<void> {
        this.#publish();
    }

    async installFromFile(
        _path: string,
        _options?: { fileName?: string },
    ): Promise<InstallResult[]> {
        return [INVALID_INSTALL];
    }

    async installFromUrl(_url: string): Promise<InstallResult[]> {
        return [INVALID_INSTALL];
    }

    async uninstall(_platform: string): Promise<void> {
        // 内置音源不可卸载
    }

    async uninstallMany(_platforms: string[]): Promise<void> {
        // 内置音源不可卸载
    }

    async update(_platform: string): Promise<InstallResult> {
        return INVALID_INSTALL;
    }

    async updateAll(): Promise<InstallResult[]> {
        return [];
    }

    async updateMany(_platforms: string[]): Promise<InstallResult[]> {
        return [];
    }

    async autoUpdate(): Promise<void> {
        // 不存在的远程更新入口
    }

    getAll(): Plugin[] {
        return [...this.#plugins];
    }

    getByPlatform(platform: string): Plugin | undefined {
        if (platform === localPlugin.platform) {
            return localPlugin;
        }
        return this.#plugins.find(plugin => plugin.platform === platform);
    }

    getByMediaItem(item: MediaBase): Plugin | undefined {
        return this.getByPlatform(item.platform);
    }

    pickSourcePlugin(item: MediaBase): Plugin | undefined {
        return this.getByMediaItem(item);
    }

    getSearchablePlugins(type?: MediaType): Plugin[] {
        return this.#plugins.filter(
            plugin =>
                plugin.supportedMethods.has('search') &&
                (type === undefined ||
                    plugin.supportedSearchTypes === undefined ||
                    plugin.supportedSearchTypes.includes(type)),
        );
    }

    isEnabled(platform: string): boolean {
        return this.getByPlatform(platform) !== undefined;
    }

    setEnabled(_platform: string, _enabled: boolean): void {
        // 内置音源不可启停
    }

    getOrder(): string[] {
        return this.#plugins.map(plugin => plugin.platform);
    }

    setOrder(_platforms: string[]): void {
        // 内置顺序固定
    }

    getUserVariables(_platform: string): Record<string, string> {
        return {};
    }

    setUserVariables(
        _platform: string,
        _vars: Record<string, string>,
    ): void {
        // 内置音源没有用户变量
    }

    getAlternative(_platform: string): string | null {
        return null;
    }

    setAlternative(
        _platform: string,
        _altPlatform: string | null,
    ): void {
        // 内置音源没有替代源
    }

    getSubscriptions(): SubscribeSource[] {
        return [];
    }

    setSubscriptions(_sources: SubscribeSource[]): void {
        // 没有订阅入口
    }

    async updateFromSubscriptions(): Promise<InstallResult[]> {
        return [];
    }

    async snapshotPlugins(): Promise<PluginsTransfer> {
        return EMPTY_TRANSFER;
    }

    async restorePlugins(
        _input: PluginsTransfer,
    ): Promise<PluginsRestoreResult> {
        return {
            pluginsInstalled: 0,
            pluginsSkipped: 0,
            pluginInstallFailures: [],
            subscriptionsAdded: 0,
            subscriptionsSkipped: 0,
            alternativesAdded: 0,
            alternativesSkipped: 0,
        };
    }
}
