import { getJson } from './http';
import { importQQPlaylist, parseQQPlaylistId } from './qqPlaylist';

jest.mock('./http', () => ({
    ...jest.requireActual('./http'),
    getJson: jest.fn(),
}));

const mockGetJson = jest.mocked(getJson);

beforeEach(() => {
    jest.clearAllMocks();
});

describe('parseQQPlaylistId', () => {
    it('接受歌单 ID 与分享链接里的 id', () => {
        expect(parseQQPlaylistId('9279559433')).toBe('9279559433');
        expect(
            parseQQPlaylistId(
                'https://i2.y.qq.com/n3/other/pages/details/playlist.html?platform=11&id=9279559433&ADTAG=qfshare',
            ),
        ).toBe('9279559433');
        expect(
            parseQQPlaylistId('https://y.qq.com/n/yqq/playlist/9279559433.html'),
        ).toBeNull();
        expect(parseQQPlaylistId('not a playlist')).toBeNull();
    });
});

describe('importQQPlaylist', () => {
    it('逐首用 QQ 音源搜索，匹配到的可播放，没匹配到的保留并标记 unavailable', async () => {
        mockGetJson.mockImplementation(async url => {
            if (url.includes('fcg_ucc_getcdinfo')) {
                return {
                    code: 0,
                    cdlist: [
                        {
                            dissname: '测试歌单',
                            songlist: [
                                {
                                    songmid: 'found-mid',
                                    songname: '找到的歌',
                                    singer: [{ name: '歌手甲' }],
                                    albumname: '专辑甲',
                                    albummid: 'album-a',
                                    interval: 200,
                                },
                                {
                                    songmid: 'missing-mid',
                                    songname: '没找到的歌',
                                    singer: [{ name: '歌手乙' }],
                                    albumname: '专辑乙',
                                    albummid: '',
                                    interval: 180,
                                },
                            ],
                        },
                    ],
                };
            }
            if (url.includes('api.vkeys.cn/v2/music/tencent')) {
                if (url.includes(encodeURIComponent('找到的歌'))) {
                    return {
                        code: 200,
                        data: [
                            {
                                mid: 'found-mid',
                                song: '找到的歌',
                                singer: '歌手甲',
                                album: '专辑甲',
                                cover: 'https://cover/found.jpg',
                                interval: '03:20',
                            },
                        ],
                    };
                }
                return { code: 200, data: [] };
            }
            return { data: { song: { itemlist: [] } } };
        });

        const tracks = await importQQPlaylist(
            'https://i2.y.qq.com/n3/other/pages/details/playlist.html?id=9279559433',
        );

        expect(tracks).toHaveLength(2);
        expect(tracks?.[0]).toMatchObject({
            source: 'qq',
            id: 'found-mid',
            title: '找到的歌',
            artist: '歌手甲',
            album: '专辑甲',
            artwork: 'https://cover/found.jpg',
            unavailable: undefined,
        });
        expect(tracks?.[1]).toMatchObject({
            source: 'qq',
            id: 'missing-mid',
            title: '没找到的歌',
            artist: '歌手乙',
            unavailable: true,
        });
        // QQ 歌单接口读一次，两首歌各走一次 vkeys 搜索
        expect(
            mockGetJson.mock.calls.filter(([url]) => url.includes('disstid')),
        ).toHaveLength(1);
        expect(
            mockGetJson.mock.calls.filter(([url]) =>
                url.includes('api.vkeys.cn'),
            ),
        ).toHaveLength(2);
    });

    it('链接里没有歌单 ID 时返回 null', async () => {
        await expect(importQQPlaylist('not a playlist')).resolves.toBeNull();
        expect(mockGetJson).not.toHaveBeenCalled();
    });
});
