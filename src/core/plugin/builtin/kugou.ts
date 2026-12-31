import {
    decodeBase64Utf8,
    encodeQuery,
    extFromUrl,
    getJson,
    listOf,
    md5,
    numberOf,
    qualityOfExt,
    recordOf,
    textOf,
} from './http';

import type { LenoTrack, ResolvedLyric, ResolvedMedia } from './types';

const SEARCH_URL = 'http://mobilecdn.kugou.com/api/v3/search/song';
const CDN_URL = 'https://trackercdn.kugou.com/i/v2/';
const LYRIC_SEARCH_URL = 'https://krcs.kugou.com/search';
const LYRIC_DOWNLOAD_URL = 'https://lyrics.kugou.com/download';

interface Tier {
    hash: string;
    ext: string;
    size: number;
}

function tierOk(
    row: Record<string, unknown>,
    hashKey: string,
    sizeKey: string,
    payKey: string,
    priceKey: string,
    privilegeKey: string,
): Tier | null {
    const hash = textOf(row[hashKey]);
    const size = numberOf(row[sizeKey], 0);
    if (hash === '' || size <= 0) {
        return null;
    }
    if (
        numberOf(row[payKey], 0) !== 0 ||
        numberOf(row[priceKey], 0) !== 0 ||
        numberOf(row[privilegeKey], 0) !== 0
    ) {
        return null;
    }
    return {
        hash,
        size,
        ext: hashKey === 'sqhash' ? 'flac' : 'mp3',
    };
}

function bestTier(row: Record<string, unknown>): Tier | null {
    return (
        tierOk(
            row,
            'sqhash',
            'sqfilesize',
            'pay_type_sq',
            'price_sq',
            'sqprivilege',
        ) ??
        tierOk(
            row,
            '320hash',
            '320filesize',
            'pay_type_320',
            'price_320',
            '320privilege',
        ) ??
        tierOk(
            row,
            'hash',
            'filesize',
            'pay_type',
            'price',
            'privilege',
        )
    );
}

function itemOf(value: unknown): LenoTrack | null {
    const row = recordOf(value);
    if (!row) {
        return null;
    }
    const title = textOf(row.songname);
    if (title === '') {
        return null;
    }
    const tier = bestTier(row);
    if (!tier) {
        // 付费且没有可用直链档位：与 LenoMusic 一样不放进可播结果
        return null;
    }
    return {
        source: 'kugou',
        id: tier.hash,
        title,
        artist: textOf(row.singername),
        album: textOf(row.album_name),
        artwork: '',
        duration: Math.round(numberOf(row.duration, 0)),
        ext: tier.ext,
        size: tier.size,
    };
}

export async function searchKugou(
    keyword: string,
    limit = 12,
): Promise<LenoTrack[]> {
    const url = `${SEARCH_URL}?${encodeQuery({
        format: 'json',
        keyword,
        page: 1,
        pagesize: limit,
        showtype: 1,
    })}`;
    const data = await getJson<Record<string, unknown>>(url, {
        timeoutMs: 10000,
    });
    return listOf(recordOf(data?.data)?.info)
        .map(itemOf)
        .filter((item): item is LenoTrack => item !== null);
}

export async function resolveKugou(
    hash: string,
): Promise<ResolvedMedia | null> {
    const url = `${CDN_URL}?${encodeQuery({
        cdnBackup: 1,
        behavior: 'download',
        pid: 1,
        cmd: 21,
        appid: 1001,
        hash,
        key: md5(`${hash}kgcloudv2`),
    })}`;
    try {
        const data = await getJson<Record<string, unknown>>(url, {
            timeoutMs: 10000,
        });
        if (numberOf(data?.status, 0) !== 1) {
            return null;
        }
        const links = listOf(data?.mp3Url)
            .map(textOf)
            .filter(link => link.startsWith('http'));
        const link = links[0];
        if (!link) {
            return null;
        }
        const ext = extFromUrl(link) || 'mp3';
        return {
            url: link,
            ext,
            quality: qualityOfExt(ext),
        };
    } catch {
        return null;
    }
}

export async function lyricKugou(
    hash: string,
    title: string,
    artist: string,
    duration: number,
): Promise<ResolvedLyric | null> {
    const searchUrl = `${LYRIC_SEARCH_URL}?${encodeQuery({
        ver: 1,
        man: 'yes',
        client: 'mobi',
        keyword: `${title} - ${artist}`.trim(),
        duration,
        hash,
    })}`;
    const search = await getJson<Record<string, unknown>>(searchUrl);
    const candidate = recordOf(listOf(search?.candidates)[0]);
    if (!candidate) {
        return null;
    }
    const id = textOf(candidate.id);
    const accesskey = textOf(candidate.accesskey);
    if (id === '' || accesskey === '') {
        return null;
    }
    const downloadUrl = `${LYRIC_DOWNLOAD_URL}?${encodeQuery({
        ver: 1,
        client: 'pc',
        id,
        accesskey,
        fmt: 'lrc',
        charset: 'utf8',
    })}`;
    const data = await getJson<Record<string, unknown>>(downloadUrl);
    if (numberOf(data?.status, 0) !== 200) {
        return null;
    }
    const rawLrc = decodeBase64Utf8(textOf(data?.content));
    if (rawLrc.trim().length <= 16) {
        return null;
    }
    return { rawLrc };
}
