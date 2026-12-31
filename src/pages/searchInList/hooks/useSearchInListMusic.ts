import { useLoadedPlaylistDetail } from '@/core/playlist';

import type { MusicItem } from '@/types';
import type { MusicItemOptionsSource } from '@/widgets/overlays/MusicItemOptionsPanel';

/**
 * 集合内搜索的曲目列表：本地歌单订阅实时详情，移除歌曲后立即刷新；
 * 历史、本地库和远程集合仍消费进入搜索时的一次性快照。
 */
export function useSearchInListMusic(
    snapshot: readonly MusicItem[],
    itemOptionsSource: MusicItemOptionsSource | undefined,
): readonly MusicItem[] {
    const playlistId =
        itemOptionsSource?.kind === 'localPlaylist'
            ? itemOptionsSource.playlistId
            : '';
    const detail = useLoadedPlaylistDetail(playlistId);
    return playlistId && detail ? detail.musicList : snapshot;
}
