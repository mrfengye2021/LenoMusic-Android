import { useCallback } from 'react';

import { MediaList } from '@/components/ui/MediaList';
import { config } from '@/core/config';
import { player } from '@/core/player';
import { useT } from '@/i18n';
import { mediaKey } from '@/utils/media';
import { MusicRow } from '@/widgets/MusicRow';
import { showMusicItemOptionsPanel } from '@/widgets/overlays/MusicItemOptionsPanel';

import { useLenoSearch } from '../hooks/useLenoSearch';

import type { MusicItem } from '@/types';

/**
 * 搜索结果：五个内置音源一次搜完，按来源顺序合并成一张列表。
 * 不暴露来源管理 / 搜索类型页签，只展示歌曲（LenoMusic 的主路径）。
 */
export function SearchResultsPane({ query }: { query: string }) {
    const t = useT();
    const { items, isLoading, isError, isRefetching, refresh, hasSelection } =
        useLenoSearch(query);

    const handlePlay = useCallback(
        (item: MusicItem) => {
            const clickBehavior = config.get('basic.clickMusicInSearch');
            if (clickBehavior === 'playMusicAndReplace') {
                player
                    .replaceQueueAndPlay(item, items)
                    .catch(() => {});
            } else {
                player.play(item).catch(() => {});
            }
        },
        [items],
    );

    const openItemMenu = useCallback((item: MusicItem) => {
        showMusicItemOptionsPanel({
            item,
            source: { kind: 'generic' },
        });
    }, []);

    return (
        <MediaList
            data={items}
            renderItem={({ item }) => (
                <MusicRow
                    item={item}
                    onPress={handlePlay}
                    onMore={openItemMenu}
                />
            )}
            keyExtractor={mediaKey}
            isLoading={isLoading}
            isRefreshing={isRefetching}
            onRefresh={refresh}
            empty={
                !hasSelection
                    ? {
                          icon: 'search',
                          title: t('search.selectPlatform'),
                      }
                    : isError
                      ? {
                            icon: 'search',
                            title: t('feedback.loadFailed'),
                            action: {
                                label: t('common.retry'),
                                onPress: refresh,
                            },
                        }
                      : { icon: 'search', title: t('search.noResults') }
            }
        />
    );
}
