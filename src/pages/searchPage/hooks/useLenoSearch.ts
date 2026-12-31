import { useQueries } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { mediaKey } from '@/utils/media';

import { useSearchPlatforms } from './useSearchPlatforms';

import type { MusicItem } from '@/types';

interface FilterWord {
    field: 'title' | 'artist' | 'album';
    value: string;
}

const FIELD_NAMES: Record<string, FilterWord['field']> = {
    歌名: 'title',
    name: 'title',
    title: 'title',
    歌手: 'artist',
    artist: 'artist',
    专辑: 'album',
    album: 'album',
};

/**
 * 只有 歌名: / 歌手: / 专辑: 这样的字段词参与本地过滤；
 * 普通关键词只作为音源搜索词。否则用户搜 "Jay" 时，网易云返回的中文歌手
 * "周杰伦" 会被本地再过滤一遍而整批消失。
 */
function parseFilter(query: string): { keyword: string; words: FilterWord[] } {
    const words: FilterWord[] = [];
    const keywordParts: string[] = [];
    for (const raw of query.replace(/\u3000/g, ' ').split(/\s+/)) {
        const token = raw.trim();
        if (token === '') {
            continue;
        }
        const colon = Math.max(token.indexOf(':'), token.indexOf('：'));
        if (colon > 0) {
            const field = FIELD_NAMES[token.slice(0, colon).toLowerCase()];
            const value = token.slice(colon + 1);
            if (field === undefined) {
                keywordParts.push(token);
                continue;
            }
            if (value === '') {
                continue;
            }
            words.push({ field, value });
            keywordParts.push(value);
            continue;
        }
        keywordParts.push(token);
    }
    return { keyword: keywordParts.join(' '), words };
}

function matches(item: MusicItem, words: readonly FilterWord[]): boolean {
    for (const word of words) {
        const needle = word.value.toLowerCase();
        const haystack =
            word.field === 'title'
                ? item.title
                : word.field === 'artist'
                  ? item.artist
                  : item.album;
        if (!haystack.toLowerCase().includes(needle)) {
            return false;
        }
    }
    return true;
}

/**
 * 按勾选的平台搜索：每个源独立 query，先回来的先显示。
 * 结果按音源固定顺序合并、按 platform+id 去重，再应用 LenoMusic 风格的本地筛选。
 */
export function useLenoSearch(query: string) {
    const { selected: sources, hasSelection } = useSearchPlatforms();
    const parsed = useMemo(() => parseFilter(query), [query]);
    const keyword = parsed.keyword;

    const queries = useQueries({
        queries: sources.map(source => ({
            queryKey: [
                'leno-search',
                source.platform,
                source.hash,
                'music',
                query,
            ],
            enabled: keyword !== '',
            retry: false,
            staleTime: 5 * 60 * 1000,
            queryFn: async (): Promise<MusicItem[]> => {
                const result = await source.methods.search(
                    keyword,
                    1,
                    'music',
                );
                return result.data;
            },
        })),
    });

    const items = useMemo(() => {
        const seen = new Set<string>();
        const combined: MusicItem[] = [];
        for (const result of queries) {
            const data = result.data;
            if (!data) {
                continue;
            }
            for (const item of data) {
                const key = mediaKey(item);
                if (seen.has(key)) {
                    continue;
                }
                seen.add(key);
                if (matches(item, parsed.words)) {
                    combined.push(item);
                }
            }
        }
        return combined;
    }, [parsed.words, queries]);

    const isLoading =
        keyword !== '' &&
        queries.length > 0 &&
        queries.every(result => result.isLoading);
    const isError =
        queries.length > 0 &&
        queries.every(result => result.isError) &&
        items.length === 0;
    const isRefetching = queries.some(result => result.isRefetching);
    const refresh = useCallback(() => {
        for (const result of queries) {
            result.refetch().catch(() => {});
        }
    }, [queries]);

    return {
        items,
        sources,
        hasSelection,
        isLoading,
        isError,
        isRefetching,
        refresh,
    };
}
