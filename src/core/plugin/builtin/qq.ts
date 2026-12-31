import {
    decodeBase64Utf8,
    encodeQuery,
    extFromUrl,
    getJson,
    listOf,
    parseSizeText,
    pickString,
    postJson,
    qualityOfExt,
    recordOf,
    textOf,
} from './http';

import type { LenoTrack, ResolvedLyric, ResolvedMedia } from './types';
import type { MusicItem } from '@/types';

const SMARTBOX_URL =
    'https://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg';
const VKEYS_SEARCH_URL = 'https://api.vkeys.cn/v2/music/tencent';
const VKEYS_LINK_URL = 'https://api.vkeys.cn/music/tencent/song/link';
const QQ_DIRECT_URL = 'http://music.xn--q35am7h.site/';
const LYRIC_URL = 'https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg';
const SONG_INFO_URL =
    'https://c.y.qq.com/v8/fcg-bin/fcg_play_single_song.fcg';
const VKEY_API = 'https://u.y.qq.com/cgi-bin/musicu.fcg';
const VKEY_FALLBACK_Q36 = '6c9d3cd110abca9b16311cee10001e717614';
const VKEY_MODULE = 'music.vkey.GetVkey';
const VKEY_METHOD = 'UrlGetVkey';

const VKEY_COMM = {
    ct: 19,
    cv: '13020508',
    v: '13020508',
    QIMEI36: VKEY_FALLBACK_Q36,
    tmeAppID: 'qqmusic',
    format: 'json',
    inCharset: '-utf-8',
    outCharset: '-utf-8',
    uid: '3931641530',
};

const VKEY_TIERS = [
    ['F000', 'flac'],
    ['M800', 'mp3'],
    ['M500', 'mp3'],
] as const;

export const QQ_HEADERS = {
    Referer: 'https://y.qq.com/',
    Origin: 'https://y.qq.com',
};

function parseDuration(value: string): number {
    const text = value.trim();
    const colon = text.indexOf(':');
    if (colon >= 0) {
        return (
            Number(text.slice(0, colon)) * 60 +
            Number(text.slice(colon + 1))
        );
    }
    const minutes = /(\d+)\s*分/.exec(text);
    const seconds = /(\d+)\s*秒/.exec(text);
    if (minutes) {
        return Number(minutes[1]) * 60 + (seconds ? Number(seconds[1]) : 0);
    }
    const numeric = Number(text);
    return Number.isFinite(numeric) ? numeric : 0;
}

function smartboxItem(value: unknown): LenoTrack | null {
    const row = recordOf(value);
    if (!row) {
        return null;
    }
    const mid = textOf(row.mid);
    const title = textOf(row.name);
    if (mid === '' || title === '') {
        return null;
    }
    return {
        source: 'qq',
        id: mid,
        title,
        artist: textOf(row.singer),
        album: '',
        artwork: '',
        duration: 0,
    };
}

export async function searchSmartbox(
    keyword: string,
): Promise<LenoTrack[]> {
    const url = `${SMARTBOX_URL}?${encodeQuery({
        key: keyword,
        format: 'json',
        inCharset: 'utf8',
        outCharset: 'utf-8',
    })}`;
    const data = await getJson<Record<string, unknown>>(url, {
        headers: QQ_HEADERS,
        timeoutMs: 9000,
    });
    return listOf(recordOf(recordOf(data?.data)?.song)?.itemlist)
        .map(smartboxItem)
        .filter((item): item is LenoTrack => item !== null);
}

function vkeysItem(value: unknown): LenoTrack | null {
    const row = recordOf(value);
    if (!row) {
        return null;
    }
    const mid = textOf(row.mid);
    const title = textOf(row.song);
    if (mid === '' || title === '') {
        return null;
    }
    const singerList = listOf(row.singer_list)
        .map(entry => pickString(recordOf(entry) ?? {}, ['name']))
        .filter(Boolean);
    return {
        source: 'qq',
        id: mid,
        title,
        artist: singerList.join('/') || textOf(row.singer),
        album: textOf(row.album),
        artwork: textOf(row.cover),
        duration: parseDuration(textOf(row.interval)),
    };
}

/**
 * QQ 官方搜索接口对匿名请求风控很重：先用落月 V2（元数据最全），
 * 不可用时退回 QQ 网页搜索建议接口（只返回单曲/歌手，但稳定可用）。
 */
export async function searchVkeys(
    keyword: string,
    limit: number,
): Promise<LenoTrack[]> {
    const vkeysUrl = `${VKEYS_SEARCH_URL}?${encodeQuery({
        word: keyword,
        num: limit,
    })}`;
    const data = await getJson<Record<string, unknown>>(vkeysUrl, {
        timeoutMs: 3500,
    });
    if (Number(data?.code) !== 200) {
        return [];
    }
    return listOf(data?.data)
        .map(vkeysItem)
        .filter((item): item is LenoTrack => item !== null);
}

export async function searchQQ(
    keyword: string,
    limit = 12,
): Promise<LenoTrack[]> {
    const [vkeysResult, smartboxResult] = await Promise.allSettled([
        searchVkeys(keyword, limit),
        searchSmartbox(keyword),
    ]);

    const rows: LenoTrack[] = [];
    const seen = new Set<string>();
    if (vkeysResult.status === 'fulfilled') {
        for (const item of vkeysResult.value) {
            if (!seen.has(item.id)) {
                seen.add(item.id);
                rows.push(item);
            }
        }
    }
    if (smartboxResult.status === 'fulfilled') {
        for (const item of smartboxResult.value) {
            if (!seen.has(item.id)) {
                seen.add(item.id);
                rows.push(item);
            }
        }
    }
    return rows;
}

interface DirectEntry {
    url?: unknown;
    type?: unknown;
    size?: unknown;
    ts?: unknown;
}

async function directLink(mid: string): Promise<ResolvedMedia | null> {
    const url = `${QQ_DIRECT_URL}?${encodeQuery({
        api: 'get_song_with_source',
        id: mid,
        source: 'QQ音乐',
    })}`;
    try {
        const data = await getJson<Record<string, unknown>>(url, {
            timeoutMs: 9000,
        });
        for (const raw of listOf(data?.data)) {
            const entry = recordOf(raw) as DirectEntry | undefined;
            const link = textOf(entry?.url);
            if (!link.startsWith('http')) {
                continue;
            }
            const ext = extFromUrl(link);
            if (ext === '') {
                continue;
            }
            return {
                url: link,
                ext,
                size: parseSizeText(textOf(entry?.size)),
                quality: qualityOfExt(ext),
                headers: { Referer: 'https://y.qq.com/' },
            };
        }
    } catch {
        // 继续尝试落月官方直链
    }
    return null;
}

async function vkeysLink(mid: string): Promise<ResolvedMedia | null> {
    for (const quality of [14, 8]) {
        const url = `${VKEYS_LINK_URL}?${encodeQuery({
            mid,
            quality,
        })}`;
        try {
            const data = await getJson<Record<string, unknown>>(url, {
                timeoutMs: 3000,
            });
            if (Number(data?.code) !== 0) {
                continue;
            }
            const link = textOf(recordOf(data?.data)?.url);
            if (!link.startsWith('http')) {
                continue;
            }
            const ext = extFromUrl(link) || 'mp3';
            return {
                url: link,
                ext,
                quality: qualityOfExt(ext),
                headers: { Referer: 'https://y.qq.com/' },
            };
        } catch {
            // 换下一档
        }
    }
    return null;
}

async function vkeyOnce(
    mid: string,
    prefix: string,
    ext: string,
): Promise<string> {
    const param = {
        guid: '1000000000',
        songmid: [mid],
        songtype: [0],
        uin: '0',
        loginflag: 1,
        platform: '20',
        filename: [`${prefix}${mid}.${ext}`],
    };
    const key = `${VKEY_MODULE}.${VKEY_METHOD}`;
    const payload = {
        comm: VKEY_COMM,
        [key]: {
            module: VKEY_MODULE,
            method: VKEY_METHOD,
            param,
        },
    };
    const data = await postJson<Record<string, unknown>>(VKEY_API, payload, {
        headers: QQ_HEADERS,
        timeoutMs: 2500,
    });
    const module = recordOf(data?.[key]);
    const result = recordOf(module?.data);
    const sip = textOf(listOf(result?.sip)[0]);
    const info = recordOf(listOf(result?.midurlinfo)[0]);
    const purl = textOf(info?.purl);
    return sip && purl ? `${sip}${purl}` : '';
}

/** QQ 官方 vkey：免登录时免费曲可用；付费曲 purl 为空。三档并发，取首个可用。 */
async function officialVkey(
    mid: string,
): Promise<ResolvedMedia | null> {
    const results = await Promise.all(
        VKEY_TIERS.map(async ([prefix, ext]) => {
            try {
                const link = await vkeyOnce(mid, prefix, ext);
                return link
                    ? {
                          url: link,
                          ext,
                          quality: qualityOfExt(ext),
                          headers: { Referer: 'https://y.qq.com/' },
                      }
                    : null;
            } catch {
                return null;
            }
        }),
    );
    for (const item of results) {
        if (item) {
            return item;
        }
    }
    return null;
}

function wait(ms: number): Promise<null> {
    return new Promise(resolve => {
        setTimeout(() => resolve(null), ms);
    });
}

export async function resolveQQ(
    mid: string,
): Promise<ResolvedMedia | null> {
    const officialPromise = officialVkey(mid).catch(() => null);
    const directPromise = directLink(mid).catch(() => null);
    // 第三方直链优先，但最多等 1.5 秒；超时就先用已经拿到的官方直链
    const early = await Promise.race([
        directPromise,
        wait(1500).then(() => null),
    ]);
    if (early) {
        return early;
    }
    const official = await officialPromise;
    if (official) {
        return official;
    }
    // 付费曲官方拿不到；落月直链在后台与直链聚合接口并行
    const vkeysPromise = vkeysLink(mid).catch(() => null);
    const direct = await directPromise;
    if (direct) {
        return direct;
    }
    return await vkeysPromise;
}

export async function lyricQQ(
    mid: string,
): Promise<ResolvedLyric | null> {
    const url = `${LYRIC_URL}?${encodeQuery({
        songmid: mid,
        format: 'json',
        g_tk: 5381,
        loginUin: 0,
        hostUin: 0,
        inCharset: 'utf8',
        outCharset: 'utf-8',
        notice: 0,
        platform: 'yqq',
        needNewCode: 0,
    })}`;
    const data = await getJson<Record<string, unknown>>(url, {
        headers: QQ_HEADERS,
    });
    const rawLrc = decodeBase64Utf8(textOf(data?.lyric));
    const translation = decodeBase64Utf8(textOf(data?.trans));
    if (rawLrc.trim() === '' && translation.trim() === '') {
        return null;
    }
    return {
        rawLrc: rawLrc || undefined,
        translation: translation || undefined,
    };
}

/** QQ 单曲详情：补封面/专辑/时长（Smartbox 只给歌名歌手和 mid） */
export async function infoQQ(
    mid: string,
): Promise<Partial<MusicItem> | null> {
    try {
        const url = `${SONG_INFO_URL}?${encodeQuery({
            songmid: mid,
            format: 'json',
            platform: 'yqq',
        })}`;
        const data = await getJson<Record<string, unknown>>(url, {
            headers: QQ_HEADERS,
            timeoutMs: 8000,
        });
        const row = recordOf(listOf(data?.data)[0]);
        if (!row) {
            return null;
        }
        const album = recordOf(row.album);
        const albumMid = textOf(album?.mid);
        const title = textOf(row.title) || textOf(row.name);
        const singer = listOf(row.singer)
            .map(entry => textOf(recordOf(entry)?.name))
            .filter(Boolean)
            .join('/');
        const albumName = textOf(album?.name) || textOf(album?.title);
        const duration = Number(row.interval);
        const patch: Partial<MusicItem> = {};
        if (title) {
            patch.title = title;
        }
        if (singer) {
            patch.artist = singer;
        }
        if (albumName) {
            patch.album = albumName;
        }
        if (albumMid) {
            patch.artwork = `https://y.gtimg.cn/music/photo_new/T002R500x500M000${albumMid}.jpg`;
        }
        if (Number.isFinite(duration) && duration > 0) {
            patch.duration = duration;
        }
        return Object.keys(patch).length > 0 ? patch : null;
    } catch {
        return null;
    }
}
