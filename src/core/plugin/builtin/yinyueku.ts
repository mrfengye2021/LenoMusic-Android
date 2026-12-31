import {
    extFromUrl,
    listOf,
    postForm,
    qualityOfExt,
    recordOf,
    textOf,
} from './http';

import type { LenoTrack, ResolvedLyric, ResolvedMedia } from './types';

const API = 'http://yinyueku.cn/api.php';

interface ParsedId {
    source: string;
    id: string;
    sign: string;
    lyricId: string;
    picId: string;
}

function parseId(value: string): ParsedId | null {
    const parts = value.split('#');
    const [source, id, sign, lyricId = '', picId = ''] = parts;
    if (!source || !id || !sign || parts.length < 3) {
        return null;
    }
    return { source, id, sign, lyricId, picId };
}

function itemOf(value: unknown): LenoTrack | null {
    const row = recordOf(value);
    if (!row) {
        return null;
    }
    const id = textOf(row.id);
    const source = textOf(row.source);
    const sign = textOf(row.sign);
    const title = textOf(row.name);
    if (id === '' || source === '' || sign === '' || title === '') {
        return null;
    }
    const lyricId = textOf(row.lyric_id) || id;
    const picId = textOf(row.pic_id);
    const composite = [source, id, sign, lyricId, picId]
        .filter((part, index) => index < 4 || part !== '')
        .join('#');
    const artists = listOf(row.artist).map(textOf).filter(Boolean);
    return {
        source: 'yinyueku',
        id: composite,
        title,
        artist: artists.join('/'),
        album: textOf(row.album),
        artwork: '',
        duration: 0,
    };
}

export async function searchYinyueku(
    keyword: string,
    limit = 12,
): Promise<LenoTrack[]> {
    const data = await postForm<unknown>(API, {
        types: 'search',
        count: String(limit),
        pages: '1',
        name: keyword,
    });
    if (!Array.isArray(data)) {
        return [];
    }
    return data
        .map(itemOf)
        .filter((item): item is LenoTrack => item !== null);
}

export async function resolveYinyueku(
    songId: string,
): Promise<ResolvedMedia | null> {
    const parts = parseId(songId);
    if (!parts) {
        return null;
    }
    const data = await postForm<Record<string, unknown>>(API, {
        types: 'url',
        id: parts.id,
        source: parts.source,
        sign: parts.sign,
    });
    const link = textOf(data?.url);
    if (!link.startsWith('http')) {
        return null;
    }
    const ext = extFromUrl(link);
    if (ext === '') {
        return null;
    }
    return {
        url: link,
        ext,
        quality: qualityOfExt(ext),
    };
}

export async function lyricYinyueku(
    songId: string,
): Promise<ResolvedLyric | null> {
    const parts = parseId(songId);
    if (!parts) {
        return null;
    }
    const data = await postForm<Record<string, unknown>>(API, {
        types: 'lyric',
        id: parts.lyricId || parts.id,
        source: parts.source,
        song: parts.id,
        sign: parts.sign,
    });
    const rawLrc = textOf(data?.lyric);
    const translation = textOf(data?.tlyric);
    if (rawLrc === '' && translation === '') {
        return null;
    }
    return {
        rawLrc: rawLrc || undefined,
        translation: translation || undefined,
    };
}
