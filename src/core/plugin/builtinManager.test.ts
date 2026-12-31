import { BuiltinSourceManager } from './builtinManager';

jest.mock('./localPlugin', () => ({
    localPlugin: {
        platform: '本地',
        supportedMethods: new Set(),
        methods: {},
    },
}));

describe('BuiltinSourceManager', () => {
    it('只发布内置五路音源与本地文件', async () => {
        const manager = new BuiltinSourceManager();
        await manager.setup();

        expect(manager.getAll().map(plugin => plugin.platform)).toEqual([
            '酷我',
            '网易云',
            '酷狗',
            'QQ音乐',
            '音乐库',
        ]);
        expect(
            manager.getSearchablePlugins('music').map(plugin => plugin.platform),
        ).toEqual(['酷我', '网易云', '酷狗', 'QQ音乐', '音乐库']);
        expect(
            manager.getSearchablePlugins('lyric').map(plugin => plugin.platform),
        ).toEqual(['酷我', '网易云', '酷狗', 'QQ音乐', '音乐库']);
        expect(manager.getByPlatform('本地')?.platform).toBe('本地');
        expect(manager.getOrder()).toEqual([
            '酷我',
            '网易云',
            '酷狗',
            'QQ音乐',
            '音乐库',
        ]);
    });

    it('不提供外部插件安装或订阅入口', async () => {
        const manager = new BuiltinSourceManager();
        await manager.setup();

        await expect(manager.update('酷我')).resolves.toEqual({
            ok: false,
            reason: 'invalid',
        });
        await expect(manager.updateAll()).resolves.toEqual([]);
        await expect(manager.updateMany(['酷我'])).resolves.toEqual([]);
        await expect(
            manager.installFromUrl('https://example.com/a.js'),
        ).resolves.toEqual([{ ok: false, reason: 'invalid' }]);
        expect(manager.getSubscriptions()).toEqual([]);
        expect(manager.getAlternative('酷我')).toBeNull();
        await expect(manager.snapshotPlugins()).resolves.toEqual({
            installed: [],
            subscriptions: [],
            alternatives: [],
        });
    });

    it('每个内置源都具备搜索、播放、歌词能力', async () => {
        const manager = new BuiltinSourceManager();
        await manager.setup();

        for (const plugin of manager.getAll()) {
            expect(plugin.state).toBe('ready');
            expect(plugin.supportedMethods.has('search')).toBe(true);
            expect(plugin.supportedMethods.has('getMediaSource')).toBe(true);
            expect(plugin.supportedMethods.has('getLyric')).toBe(true);
            expect(plugin.supportedSearchTypes).toEqual(['music', 'lyric']);
        }
    });
});
