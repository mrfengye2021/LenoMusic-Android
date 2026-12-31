import {
    encodeQuery,
    extFromUrl,
    getJson,
    listOf,
    numberOf,
    parseSizeText,
    qualityOfExt,
    recordOf,
    textOf,
} from './http';
import { findNeteaseLyric } from './netease';

import type { LenoTrack, ResolvedLyric, ResolvedMedia } from './types';

const SEARCH_URL = 'http://www.kuwo.cn/search/searchMusicBykeyWord';
const SIGNED_URL = 'http://nmobi.kuwo.cn/mobi.s';
const NXINXZ_URL = 'http://music.nxinxz.com/kw.php';
const HAITANGW_URL = 'https://musicapi.haitangw.net/music/kw.php';

const SIGNED_SOURCES = [
    'kwplayerhd_ar_4.3.0.8_tianbao_T1A_qirui.apk',
    'kwplayercar_ar_6.0.0.9_B_jiakong_vh.apk',
    'kwplayercar_ar_6.0.1.0_apk_keluze.apk',
    'kwplayer_ar_4.4.2.7_B_nuoweida_vh.apk',
] as const;

const PLAYABLE_EXTS = new Set([
    'flac',
    'mp3',
    'm4a',
    'ogg',
    'wav',
    'ape',
    'aac',
]);

function fieldOf(level: string, key: string): string {
    const needle = `${key}:`;
    for (const part of level.split(',')) {
        const trimmed = part.trim();
        if (trimmed.startsWith(needle)) {
            return trimmed.slice(needle.length).trim();
        }
    }
    return '';
}

function kuwoLevels(minfo: string): Array<Record<string, string>> {
    const levels = minfo.split(';');
    const parsed = levels
        .map(level => {
            const fields: Record<string, string> = {};
            for (const key of ['level', 'bitrate', 'format', 'size']) {
                fields[key] = fieldOf(level, key);
            }
            return fields;
        })
        .filter(fields => fields.size !== '');
    if (parsed.length === 0) {
        return [];
    }
    return parsed.sort(
        (a, b) => parseSizeText(b.size ?? '') - parseSizeText(a.size ?? ''),
    );
}

function coverFromShort(short: string): string {
    let value = short.trim();
    if (value === '') {
        return '';
    }
    if (value.startsWith('120/')) {
        value = `500/${value.slice(4)}`;
    }
    if (value.startsWith('http://') || value.startsWith('https://')) {
        return value;
    }
    return `https://img2.kuwo.cn/star/albumcover/${value}`;
}

function itemOf(value: unknown): LenoTrack | null {
    const row = recordOf(value);
    if (!row) {
        return null;
    }
    const title = textOf(row.SONGNAME);
    const rawId = textOf(row.MUSICRID).replace(/^MUSIC_/, '');
    if (title === '' || rawId === '') {
        return null;
    }
    const levels = kuwoLevels(
        textOf(row.MINFO) || textOf(row.N_MINFO),
    );
    const best = levels[0];
    const ext = best?.format?.toLowerCase();
    return {
        source: 'kuwo',
        id: rawId,
        title,
        artist: textOf(row.ARTIST),
        album: textOf(row.ALBUM),
        artwork: coverFromShort(textOf(row.web_albumpic_short)),
        duration: Math.round(numberOf(row.DURATION, 0)),
        ext: ext || undefined,
        size: best ? parseSizeText(best.size ?? '') : undefined,
    };
}

export async function searchKuwo(
    keyword: string,
    limit = 12,
): Promise<LenoTrack[]> {
    const url = `${SEARCH_URL}?${encodeQuery({
        vipver: 1,
        client: 'kt',
        ft: 'music',
        cluster: 0,
        strategy: 2012,
        encoding: 'utf8',
        rformat: 'json',
        mobi: 1,
        issubtitle: 1,
        show_copyright_off: 1,
        pn: 0,
        rn: limit,
        all: keyword,
    })}`;
    const data = await getJson<Record<string, unknown>>(url);
    return listOf(data?.abslist)
        .map(itemOf)
        .filter((item): item is LenoTrack => item !== null);
}

interface SignedResult {
    url: string;
    format: string;
    bitrate: number;
}

async function signedUrl(
    songId: string,
    br: string,
): Promise<SignedResult | null> {
    for (const source of SIGNED_SOURCES) {
        const url = `${SIGNED_URL}?${encodeQuery({
            f: 'web',
            type: 'convert_url_with_sign',
            br,
            rid: songId,
            source,
            user: 0,
        })}`;
        const data = await getJson<Record<string, unknown>>(url, {
            headers: { Referer: 'https://www.kuwo.cn/' },
            timeoutMs: 10000,
        });
        if (numberOf(data?.code, 0) !== 200) {
            continue;
        }
        const payload = recordOf(data?.data);
        if (!payload) {
            continue;
        }
        const link = textOf(payload.url);
        const format = textOf(payload.format).toLowerCase();
        const bitrate = numberOf(payload.bitrate, 0);
        const ext = extFromUrl(link);
        if (
            link.startsWith('http') &&
            format !== '' &&
            PLAYABLE_EXTS.has(format) &&
            PLAYABLE_EXTS.has(ext) &&
            bitrate > 1
        ) {
            return { url: link, format, bitrate };
        }
    }
    return null;
}

async function thirdPartyUrl(
    songId: string,
): Promise<{ url: string; ext: string } | null> {
    const candidates = [
        `${NXINXZ_URL}?${encodeQuery({
            id: songId,
            level: 'lossless',
            type: 'json',
        })}`,
        `${HAITANGW_URL}?${encodeQuery({
            id: songId,
            level: 'lossless',
            type: 'json',
        })}`,
    ];
    for (const url of candidates) {
        try {
            const data = await getJson<Record<string, unknown>>(url, {
                timeoutMs: 9000,
            });
            const link = textOf(recordOf(data?.data)?.url);
            const ext = extFromUrl(link);
            if (link.startsWith('http') && PLAYABLE_EXTS.has(ext)) {
                return { url: link, ext };
            }
        } catch {
            // 换下一个聚合接口
        }
    }
    return null;
}

export async function resolveKuwo(
    songId: string,
): Promise<ResolvedMedia | null> {
    for (const [br, requireFlac] of [
        ['2000kflac', true],
        ['320kmp3', false],
    ] as const) {
        try {
            const signed = await signedUrl(songId, br);
            if (signed) {
                if (requireFlac && signed.format !== 'flac') {
                    continue;
                }
                const ext = extFromUrl(signed.url);
                return {
                    url: signed.url,
                    ext,
                    quality: qualityOfExt(ext),
                    headers: { Referer: 'https://www.kuwo.cn/' },
                };
            }
        } catch {
            // 官方签名接口失败时继续降档 / 第三方兜底
        }
    }
    try {
        const fallback = await thirdPartyUrl(songId);
        if (fallback) {
            return {
                url: fallback.url,
                ext: fallback.ext,
                quality: qualityOfExt(fallback.ext),
            };
        }
    } catch {
        // 兜底失败走统一错误
    }
    return null;
}

export async function lyricKuwo(
    title: string,
    artist: string,
): Promise<ResolvedLyric | null> {
    // 酷我官方歌词接口对匿名请求已不稳定，改用网易云按曲名+歌手匹配。
    return findNeteaseLyric(title, artist);
}
