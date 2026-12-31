import {
    encodeQuery,
    extFromUrl,
    getJson,
    listOf,
    numberOf,
    parseSizeText,
    pickString,
    postForm,
    qualityOfExt,
    recordOf,
    textOf,
} from './http';

import type { LenoTrack, ResolvedLyric, ResolvedMedia } from './types';

const NET_REQUEST_HEADERS = {
    Referer: 'https://music.163.com/',
    Origin: 'https://music.163.com',
};

const PUBLIC_SEARCH = 'https://music.163.com/api/search/get';
const PLAYER_URL =
    'https://music.163.com/api/song/enhance/player/url';
const LYRIC_URL = 'https://music.163.com/api/song/lyric';
const JFJT_URL = 'https://dm.jfjt.cc/Song_V1';
const HAITANGW_URL = 'https://musicapi.haitangw.net/music/wy.php';

function itemOf(value: unknown): LenoTrack | null {
    const song = recordOf(value);
    if (!song) {
        return null;
    }
    const id = numberOf(song.id, 0);
    const title = textOf(song.name);
    if (id <= 0 || title === '') {
        return null;
    }
    const albumRecord = recordOf(song.album);
    const artist = listOf(song.artists)
        .map(entry => pickString(recordOf(entry) ?? {}, ['name']))
        .filter(Boolean)
        .join('/');
    return {
        source: 'netease',
        id: String(id),
        title,
        artist,
        album: albumRecord ? pickString(albumRecord, ['name']) : '',
        artwork: albumRecord
            ? pickString(albumRecord, [
                  'picUrl',
                  'blurPicUrl',
                  'img1v1Url',
              ])
            : '',
        duration: Math.round(numberOf(song.duration, 0) / 1000),
    };
}

/** 网易云公开搜索接口（无需登录，返回网页端收录的歌曲）。 */
export async function searchNetease(
    keyword: string,
    limit = 12,
): Promise<LenoTrack[]> {
    const url = `${PUBLIC_SEARCH}?${encodeQuery({
        s: keyword,
        type: 1,
        limit,
        offset: 0,
    })}`;
    const data = await getJson<Record<string, unknown>>(url, {
        headers: NET_REQUEST_HEADERS,
    });
    const result = recordOf(data?.result);
    return listOf(result?.songs)
        .map(itemOf)
        .filter((item): item is LenoTrack => item !== null);
}

interface JfjtData {
    url?: unknown;
    size?: unknown;
    level?: unknown;
    pic?: unknown;
    name?: unknown;
    ar_name?: unknown;
    al_name?: unknown;
}

async function jfjtUrl(songId: string): Promise<ResolvedMedia | null> {
    const data = await postForm<Record<string, unknown>>(
        JFJT_URL,
        { url: songId, level: 'jymaster', type: 'json' },
        { headers: { Referer: 'https://dm.jfjt.cc/' } },
    );
    const payload = recordOf(data?.data) as JfjtData | undefined;
    const url = textOf(payload?.url);
    if (url === '') {
        return null;
    }
    const ext = extFromUrl(url);
    return {
        url,
        ext: ext || undefined,
        size: parseSizeText(textOf(payload?.size)),
        quality: qualityOfExt(ext),
        headers: { Referer: 'https://music.163.com/' },
    };
}

async function haitangwUrl(songId: string): Promise<ResolvedMedia | null> {
    const url = `${HAITANGW_URL}?${encodeQuery({
        id: songId,
        level: 'jymaster',
        type: 'json',
    })}`;
    const data = await getJson<Record<string, unknown>>(url);
    const payload = recordOf(data?.data);
    const link = textOf(payload?.url);
    if (link === '') {
        return null;
    }
    const ext = extFromUrl(link);
    return {
        url: link,
        ext: ext || undefined,
        size: parseSizeText(textOf(payload?.size)),
        quality: qualityOfExt(ext),
        headers: { Referer: 'https://music.163.com/' },
    };
}

async function officialUrl(songId: string): Promise<ResolvedMedia | null> {
    const url = `${PLAYER_URL}?${encodeQuery({
        id: songId,
        ids: `[${songId}]`,
        br: 320000,
    })}`;
    const data = await getJson<Record<string, unknown>>(url, {
        headers: NET_REQUEST_HEADERS,
    });
    const first = recordOf(listOf(data?.data)[0]);
    const link = first ? pickString(first, ['url']) : '';
    if (link === '') {
        return null;
    }
    const ext = extFromUrl(link);
    return {
        url: link,
        ext: ext || 'mp3',
        quality: qualityOfExt(ext),
        headers: { Referer: 'https://music.163.com/' },
    };
}

/** 取链顺序与 LenoMusic 一致：第三方无损 → 第三方备用 → 官方 mp3。 */
export async function resolveNetease(
    songId: string,
): Promise<ResolvedMedia | null> {
    for (const resolver of [jfjtUrl, haitangwUrl, officialUrl]) {
        try {
            const result = await resolver(songId);
            if (result) {
                return result;
            }
        } catch {
            // 单个通道失败就换下一个，不中断整个解析
        }
    }
    return null;
}

export async function lyricNetease(
    songId: string,
): Promise<ResolvedLyric | null> {
    const url = `${LYRIC_URL}?${encodeQuery({
        id: songId,
        lv: 1,
        kv: 1,
        tv: -1,
    })}`;
    const data = await getJson<Record<string, unknown>>(url, {
        headers: NET_REQUEST_HEADERS,
    });
    const rawLrc = pickString(recordOf(data?.lrc) ?? {}, ['lyric']);
    const translation = pickString(recordOf(data?.tlyric) ?? {}, [
        'lyric',
    ]);
    if (rawLrc === '' && translation === '') {
        return null;
    }
    return {
        rawLrc: rawLrc || undefined,
        translation: translation || undefined,
    };
}

/** 部分来源没有可用歌词接口时，按曲名+歌手回退到网易云。 */
export async function findNeteaseLyric(
    title: string,
    artist: string,
): Promise<ResolvedLyric | null> {
    const tracks = await searchNetease(`${title} ${artist}`.trim(), 5);
    for (const track of tracks) {
        const lyric = await lyricNetease(track.id);
        if (lyric?.rawLrc) {
            return lyric;
        }
    }
    return null;
}

/** 播放器开播后补封面；jfjt 同时返回曲名/歌手/专辑/封面。 */
export async function infoNetease(
    songId: string,
): Promise<Record<string, unknown> | null> {
    try {
        const data = await postForm<Record<string, unknown>>(
            JFJT_URL,
            { url: songId, level: 'jymaster', type: 'json' },
            { headers: { Referer: 'https://dm.jfjt.cc/' } },
        );
        const payload = recordOf(data?.data);
        if (!payload) {
            return null;
        }
        return {
            title: textOf(payload.name),
            artist: textOf(payload.ar_name),
            album: textOf(payload.al_name),
            artwork: textOf(payload.pic),
        };
    } catch {
        return null;
    }
}
