import { normalizeMatchText } from '@/utils/media';

import { encodeQuery, getJson, listOf, recordOf, textOf } from './http';
import { QQ_HEADERS, searchSmartbox, searchVkeys } from './qq';

import type { LenoTrack } from './types';

const PLAYLIST_URL =
    'https://c.y.qq.com/qzone-music/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg';

export function parseQQPlaylistId(input: string): string | null {
    const text = input.trim();
    if (/^\d{3,}$/.test(text)) {
        return text;
    }
    const matched = /[?&](?:id|disstid)=(\d+)/i.exec(text);
    return matched?.[1] ?? null;
}

interface QQPlaylistTrack {
    readonly id: string;
    readonly title: string;
    readonly artist: string;
    readonly album: string;
    readonly artwork: string;
    readonly duration: number;
}

function playlistTrackOf(value: unknown): QQPlaylistTrack | null {
    const row = recordOf(value);
    if (!row) {
        return null;
    }
    const id = textOf(row.songmid);
    const title = textOf(row.songname);
    if (id === '' || title === '') {
        return null;
    }
    const artist = listOf(row.singer)
        .map(entry => textOf(recordOf(entry)?.name))
        .filter(Boolean)
        .join('/');
    const album = textOf(row.albumname);
    const albumMid = textOf(row.albummid);
    const duration = Number(row.interval);
    return {
        id,
        title,
        artist,
        album,
        artwork: albumMid
            ? `https://y.gtimg.cn/music/photo_new/T002R500x500M000${albumMid}.jpg`
            : '',
        duration: Number.isFinite(duration) && duration > 0 ? duration : 0,
    };
}

async function fetchQQPlaylist(
    input: string,
): Promise<{ title: string; tracks: QQPlaylistTrack[] } | null> {
    const id = parseQQPlaylistId(input);
    if (!id) {
        return null;
    }
    const url = `${PLAYLIST_URL}?${encodeQuery({
        type: 1,
        json: 1,
        utf8: 1,
        onlysong: 0,
        disstid: id,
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
        timeoutMs: 20_000,
    });
    const cd = recordOf(listOf(data?.cdlist)[0]);
    if (!cd) {
        return null;
    }
    return {
        title: textOf(cd.dissname),
        tracks: listOf(cd.songlist)
            .map(playlistTrackOf)
            .filter((track): track is QQPlaylistTrack => track !== null),
    };
}

function matchPlaylistTrack(
    rows: readonly LenoTrack[],
    track: QQPlaylistTrack,
): LenoTrack | undefined {
    const byId = rows.find(row => row.id === track.id);
    if (byId) {
        return byId;
    }
    const title = normalizeMatchText(track.title);
    const artist = normalizeMatchText(track.artist);
    return rows.find(row => {
        if (normalizeMatchText(row.title) !== title) {
            return false;
        }
        const candidate = normalizeMatchText(row.artist);
        return (
            artist === '' ||
            candidate === artist ||
            candidate.includes(artist) ||
            artist.includes(candidate)
        );
    });
}

/**
 * QQ 歌单导入：读歌单曲目，再逐首用 QQ 音源搜索匹配。
 * 匹配到的曲目返回音源结果；没匹配到的保留歌单里的原信息并标记 unavailable。
 * 并发 5 路；结果按 API 返回顺序落位。
 */
export async function importQQPlaylist(
    urlLike: string,
): Promise<LenoTrack[] | null> {
    let playlist: { title: string; tracks: QQPlaylistTrack[] } | null;
    try {
        playlist = await fetchQQPlaylist(urlLike);
    } catch {
        return null;
    }
    if (!playlist) {
        return null;
    }
    const tracks = playlist.tracks;
    const results: Array<LenoTrack | undefined> = new Array(tracks.length);
    let cursor = 0;
    const worker = async () => {
        while (cursor < tracks.length) {
            const index = cursor;
            cursor += 1;
            const track = tracks[index]!;
            const keyword = `${track.title} ${track.artist}`.trim();
            let matched: LenoTrack | undefined;
            try {
                matched = matchPlaylistTrack(
                    await searchSmartbox(keyword),
                    track,
                );
            } catch {
                // 官方搜索建议失败时，继续用 vkeys 兜底
            }
            if (!matched) {
                try {
                    matched = matchPlaylistTrack(
                        await searchVkeys(keyword, 4),
                        track,
                    );
                } catch {
                    // 两路都没结果按未找到保留
                }
            }
            results[index] = matched
                ? {
                      ...track,
                      ...matched,
                      source: 'qq',
                      id: track.id,
                      title: track.title,
                      artist: track.artist,
                      album: track.album || matched.album,
                      artwork: matched.artwork || track.artwork,
                      duration: matched.duration || track.duration,
                      unavailable: undefined,
                  }
                : { ...track, source: 'qq', unavailable: true };
        }
    };
    await Promise.all(
        Array.from({ length: Math.min(5, Math.max(1, tracks.length)) }, worker),
    );
    return results.filter((track): track is LenoTrack => track !== undefined);
}
