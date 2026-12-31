import {
    lyricLenoSource,
    resolveLenoSource,
    searchLenoSource,
    toLenoTrack,
    toMusicItem,
} from './builtin';
import { infoNetease } from './builtin/netease';
import { infoQQ } from './builtin/qq';
import { importQQPlaylist } from './builtin/qqPlaylist';
import { LENO_SOURCE_ORDER, platformOf } from './builtin/types';
import { buildMethods } from './methods';

import type { LenoSourceId } from './builtin/types';
import type { Plugin, PluginMethods } from './types';
import type {
    MediaItemByType,
    MediaSource,
    MediaType,
    MusicItem,
    PluginDefinition,
    SearchResult,
} from '@/types';

interface BuiltinSourceSpec {
    source: LenoSourceId;
    withInfo?: boolean;
    withImport?: boolean;
}

async function getMusicInfo(
    source: LenoSourceId,
    item: MusicItem,
): Promise<Partial<MusicItem> | null> {
    if (source !== 'netease' && source !== 'qq') {
        return null;
    }
    const info =
        source === 'netease'
            ? await infoNetease(item.id)
            : await infoQQ(item.id);
    if (!info) {
        return null;
    }
    const patch: Partial<MusicItem> = {};
    for (const key of ['title', 'artist', 'album', 'artwork']) {
        const value = info[key];
        if (typeof value === 'string' && value.trim() !== '') {
            patch[key] = value;
        }
    }
    return Object.keys(patch).length > 0 ? patch : null;
}

function createDefinition(spec: BuiltinSourceSpec): PluginDefinition {
    const { source } = spec;
    return {
        platform: platformOf(source),
        version: '1.0.0',
        author: 'LenoMusic',
        description: 'LenoMusic 内置音源',
        defaultSearchType: 'music',
        supportedSearchType: ['music', 'lyric'],
        async search<T extends MediaType>(
            query: string,
            _page: number,
            type: T,
        ): Promise<SearchResult<T>> {
            if (type !== 'music' && type !== 'lyric') {
                return { isEnd: true, data: [] };
            }
            const rows = await searchLenoSource(source, query);
            return {
                isEnd: true,
                data: rows.map(toMusicItem) as MediaItemByType[T][],
            };
        },
        async getMediaSource(
            item: MusicItem,
            _quality,
        ): Promise<MediaSource | null> {
            const track = toLenoTrack(item);
            if (!track) {
                return null;
            }
            const media = await resolveLenoSource(track.source, track.id);
            if (!media) {
                return null;
            }
            return {
                url: media.url,
                quality: media.quality,
                headers: media.headers,
                size: media.size,
            };
        },
        async getLyric(item: MusicItem) {
            const track = toLenoTrack(item);
            if (!track) {
                return null;
            }
            const lyric = await lyricLenoSource(track.source, track);
            if (!lyric) {
                return null;
            }
            return {
                rawLrc: lyric.rawLrc,
                translation: lyric.translation,
            };
        },
        ...(spec.withInfo
            ? {
                  getMusicInfo: (item: MusicItem) =>
                      getMusicInfo(source, item),
              }
            : {}),
        ...(spec.withImport
            ? {
                  hints: {
                      importPlaylist: ['QQ音乐歌单链接或歌单ID'],
                  },
                  async importPlaylist(urlLike: string) {
                      const tracks = await importQQPlaylist(urlLike);
                      return tracks ? tracks.map(toMusicItem) : null;
                  },
              }
            : {}),
    };
}

function createPlugin(spec: BuiltinSourceSpec): Plugin {
    const definition = createDefinition(spec);
    const methods: PluginMethods = buildMethods({
        platform: definition.platform,
        supportedSearchTypes: definition.supportedSearchType,
        getDefinition: () => definition,
        ensureLoaded: () => Promise.resolve(),
    });
    const names: Array<keyof PluginMethods> = [
        'search',
        'getMediaSource',
        'getLyric',
        ...(spec.withInfo ? ['getMusicInfo' as const] : []),
        ...(spec.withImport ? ['importPlaylist' as const] : []),
    ];
    return {
        platform: definition.platform,
        hash: `leno-music-builtin:${spec.source}`,
        version: definition.version,
        author: definition.author,
        description: definition.description,
        supportedMethods: new Set(names),
        supportedSearchTypes: definition.supportedSearchType,
        state: 'ready',
        failureStreak: 0,
        definition,
        methods,
        load: () => Promise.resolve(),
    };
}

export const builtinSourcePlugins: readonly Plugin[] =
    LENO_SOURCE_ORDER.map(source =>
        createPlugin({
            source,
            withInfo: source === 'netease' || source === 'qq',
            withImport: source === 'qq',
        }),
    );
