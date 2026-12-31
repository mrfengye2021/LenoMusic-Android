import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { useLoadedPlaylistDetail } from '@/core/playlist';

import { useSearchInListMusic } from './useSearchInListMusic';

import type { LocalPlaylistDetail } from '@/core/playlist';
import type { MusicItem } from '@/types';
import type { MusicItemOptionsSource } from '@/widgets/overlays/MusicItemOptionsPanel';

jest.mock('@/core/playlist', () => ({
    useLoadedPlaylistDetail: jest.fn(),
}));

const mockUseDetail = jest.mocked(useLoadedPlaylistDetail);

function song(id: string): MusicItem {
    return { platform: 'qq', id, title: id } as MusicItem;
}

function detail(musicList: readonly MusicItem[]): LocalPlaylistDetail {
    return { id: 'p1', kind: 'user', musicList } as LocalPlaylistDetail;
}

let current: readonly MusicItem[] = [];
let source: MusicItemOptionsSource | undefined;

function Probe() {
    const snapshot = [song('a'), song('b')];
    current = useSearchInListMusic(snapshot, source);
    return null;
}

let renderer: ReactTestRenderer | undefined;

afterEach(() => {
    act(() => renderer?.unmount());
    renderer = undefined;
    mockUseDetail.mockReset();
});

it('本地歌单跟随实时详情，移除歌曲后立即消失', () => {
    source = { kind: 'localPlaylist', playlistId: 'p1' };
    mockUseDetail.mockReturnValue(detail([song('a'), song('b')]));
    act(() => {
        renderer = create(<Probe />);
    });
    expect(mockUseDetail).toHaveBeenCalledWith('p1');
    expect(current.map(item => item.id)).toEqual(['a', 'b']);

    mockUseDetail.mockReturnValue(detail([song('a')]));
    act(() => {
        renderer?.update(<Probe />);
    });
    expect(current.map(item => item.id)).toEqual(['a']);
});

it('本地歌单详情尚未加载时先显示进入时的快照', () => {
    source = { kind: 'localPlaylist', playlistId: 'p1' };
    mockUseDetail.mockReturnValue(undefined);
    act(() => {
        renderer = create(<Probe />);
    });
    expect(current.map(item => item.id)).toEqual(['a', 'b']);
});

it('非本地歌单来源不订阅歌单详情', () => {
    source = { kind: 'generic' };
    mockUseDetail.mockReturnValue(detail([]));
    act(() => {
        renderer = create(<Probe />);
    });
    expect(mockUseDetail).toHaveBeenCalledWith('');
    expect(current.map(item => item.id)).toEqual(['a', 'b']);
});
