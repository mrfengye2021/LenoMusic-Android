import { lyricKugou, resolveKugou, searchKugou } from './kugou';
import { lyricKuwo, resolveKuwo, searchKuwo } from './kuwo';
import {
    lyricNetease,
    resolveNetease,
    searchNetease,
} from './netease';
import {
    lyricQQ,
    resolveQQ,
    searchQQ,
} from './qq';
import { platformOf, sourceOfPlatform } from './types';
import {
    lyricYinyueku,
    resolveYinyueku,
    searchYinyueku,
} from './yinyueku';

import type {
    LenoSourceId,
    LenoTrack,
    ResolvedLyric,
    ResolvedMedia,
} from './types';
import type { MusicItem } from '@/types';

export async function searchLenoSource(
    source: LenoSourceId,
    keyword: string,
    limit = 12,
): Promise<LenoTrack[]> {
    switch (source) {
        case 'kuwo':
            return searchKuwo(keyword, limit);
        case 'netease':
            return searchNetease(keyword, limit);
        case 'kugou':
            return searchKugou(keyword, limit);
        case 'qq':
            return searchQQ(keyword, limit);
        case 'yinyueku':
            return searchYinyueku(keyword, limit);
    }
}

export async function resolveLenoSource(
    source: LenoSourceId,
    id: string,
): Promise<ResolvedMedia | null> {
    switch (source) {
        case 'kuwo':
            return resolveKuwo(id);
        case 'netease':
            return resolveNetease(id);
        case 'kugou':
            return resolveKugou(id);
        case 'qq':
            return resolveQQ(id);
        case 'yinyueku':
            return resolveYinyueku(id);
    }
}

export async function lyricLenoSource(
    source: LenoSourceId,
    track: Pick<LenoTrack, 'id' | 'title' | 'artist' | 'duration'>,
): Promise<ResolvedLyric | null> {
    switch (source) {
        case 'kuwo':
            return lyricKuwo(track.title, track.artist);
        case 'netease':
            return lyricNetease(track.id);
        case 'kugou':
            return lyricKugou(
                track.id,
                track.title,
                track.artist,
                track.duration,
            );
        case 'qq':
            return lyricQQ(track.id);
        case 'yinyueku':
            return lyricYinyueku(track.id);
    }
}

function stringField(item: MusicItem, key: string): string {
    const value = item[key];
    return typeof value === 'string' ? value : '';
}

export function toMusicItem(track: LenoTrack): MusicItem {
    const item: MusicItem = {
        id: track.id,
        title: track.title,
        artist: track.artist,
        album: track.album,
        artwork: track.artwork,
        duration: track.duration,
        platform: platformOf(track.source),
    };
    if (track.ext) {
        item.ext = track.ext;
    }
    if (track.size) {
        item.size = track.size;
    }
    if (track.unavailable) {
        item.unavailable = true;
    }
    return item;
}

export function toLenoTrack(item: MusicItem): LenoTrack | null {
    const source = sourceOfPlatform(item.platform);
    if (!source || item.id === '') {
        return null;
    }
    const size = typeof item.size === 'number' ? item.size : 0;
    const ext = stringField(item, 'ext');
    return {
        source,
        id: item.id,
        title: item.title,
        artist: item.artist,
        album: item.album,
        artwork: item.artwork,
        duration: item.duration,
        ext: ext || undefined,
        size: size > 0 ? size : undefined,
    };
}
