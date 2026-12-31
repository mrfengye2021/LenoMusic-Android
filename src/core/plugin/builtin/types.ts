/**
 * LenoMusic 内置音源的类型与身份映射。
 *
 * platform 直接使用面向用户的中文名称：搜索页来源标签、歌单/下载记录里的记录都靠它，
 * 便于与 MusicFree 既有的 `platform` 字段兼容，也无需再维护一层显示名翻译。
 */

export type LenoSourceId = 'kuwo' | 'netease' | 'kugou' | 'qq' | 'yinyueku';

export const LENO_SOURCE_ORDER: readonly LenoSourceId[] = [
    'kuwo',
    'netease',
    'kugou',
    'qq',
    'yinyueku',
];

export const LENO_PLATFORM_BY_SOURCE: Record<LenoSourceId, string> = {
    kuwo: '酷我',
    netease: '网易云',
    kugou: '酷狗',
    qq: 'QQ音乐',
    yinyueku: '音乐库',
};

const LENO_SOURCE_BY_PLATFORM: Record<string, LenoSourceId> = Object.fromEntries(
    LENO_SOURCE_ORDER.map(source => [LENO_PLATFORM_BY_SOURCE[source], source]),
);

export function platformOf(source: LenoSourceId): string {
    return LENO_PLATFORM_BY_SOURCE[source];
}

export function sourceOfPlatform(platform: string): LenoSourceId | undefined {
    return LENO_SOURCE_BY_PLATFORM[platform];
}

export function isLenoPlatform(platform: string): boolean {
    return sourceOfPlatform(platform) !== undefined;
}

/** 单条搜索结果。MusicItem 由它映射而来，搜索层不直接接触外观字段。 */
export interface LenoTrack {
    readonly source: LenoSourceId;
    readonly id: string;
    readonly title: string;
    readonly artist: string;
    readonly album: string;
    readonly artwork: string;
    /** 秒；未知为 0 */
    readonly duration: number;
    /** 可播格式，未知不填 */
    readonly ext?: string;
    /** 已知文件大小（字节） */
    readonly size?: number;
    /** 导入歌单时在音源里没匹配到 */
    readonly unavailable?: boolean;
}

export interface ResolvedMedia {
    readonly url: string;
    readonly ext?: string;
    readonly size?: number;
    readonly quality: 'low' | 'standard' | 'high' | 'super';
    readonly headers?: Record<string, string>;
}

export interface ResolvedLyric {
    readonly rawLrc?: string;
    readonly translation?: string;
}
