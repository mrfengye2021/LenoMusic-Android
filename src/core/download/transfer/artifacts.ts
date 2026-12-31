/**
 * 下载完成后的随附文件：同名 .lrc / .tran.lrc、封面图片，并把歌词与封面写进音频标签。
 *
 * 最佳努力：任何一步失败都不阻断音频入下载库；失败的只有歌词/封面缺失。
 * 只在新下载完成时做，不扫描已有下载；旧文件重下时同样会补齐。
 */
import { stat, writeFile } from '@dr.pogodin/react-native-fs';
import CryptoJS from 'crypto-js';

import { isAudioTagsSupported, writeTags } from '@/infra/audioTags';
import { withTimeout } from '@/infra/timer';
import { cloneJson } from '@/utils/json';
import { localPathToUri } from '@/utils/media';

import type { IPluginManager } from '@/core/plugin';
import type { DeepReadonly, MusicItem } from '@/types';

const LYRIC_TIMEOUT_MS = 10_000;
const INFO_TIMEOUT_MS = 8_000;
const COVER_TIMEOUT_MS = 10_000;
const COVER_UA = 'Mozilla/5.0';

export interface DownloadArtifacts {
    /** 下载到同目录的封面文件 URI；无封面 / 下载失败为 undefined */
    artwork?: string;
    /** 嵌入歌词/封面后重新 stat 的文件大小；读不到为 undefined */
    sizeBytes?: number;
}

/** 去掉最后一个扩展名，用于同名旁挂文件 */
function sidecarBase(audioPath: string): string {
    const slash = Math.max(
        audioPath.lastIndexOf('/'),
        audioPath.lastIndexOf('\\'),
    );
    const dot = audioPath.lastIndexOf('.');
    return dot > slash ? audioPath.slice(0, dot) : audioPath;
}

function coverExtension(contentType: string, url: string): string {
    const mime = contentType.split(';')[0]?.trim().toLowerCase() ?? '';
    if (mime === 'image/png') {
        return 'png';
    }
    if (mime === 'image/webp') {
        return 'webp';
    }
    if (mime === 'image/jpeg' || mime === 'image/jpg') {
        return 'jpg';
    }
    const clean = url.split('#')[0]?.split('?')[0]?.toLowerCase() ?? '';
    if (clean.endsWith('.png')) {
        return 'png';
    }
    if (clean.endsWith('.webp')) {
        return 'webp';
    }
    return 'jpg';
}

async function fetchCover(
    url: string,
    base: string,
): Promise<{ path: string; mime: string } | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), COVER_TIMEOUT_MS);
    try {
        const response = await fetch(url, {
            headers: { 'User-Agent': COVER_UA },
            signal: controller.signal,
        });
        if (!response.ok) {
            return null;
        }
        const contentType = response.headers.get('content-type') ?? '';
        const bytes = await response.arrayBuffer();
        if (bytes.byteLength === 0) {
            return null;
        }
        const ext = coverExtension(contentType, url);
        const path = `${base}.${ext}`;
        const base64 = CryptoJS.enc.Base64.stringify(
            CryptoJS.lib.WordArray.create(new Uint8Array(bytes)),
        );
        await writeFile(path, base64, 'base64');
        return { path, mime: contentType };
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
}

/**
 * 给刚下完的音频补歌词和封面。
 * 先取插件单曲信息补封面/专辑（QQ 搜索只有 mid），再取词、落旁挂文件、写标签。
 */
export async function attachDownloadArtifacts(
    item: DeepReadonly<MusicItem>,
    audioPath: string,
    pluginManager: IPluginManager,
): Promise<DownloadArtifacts> {
    const snapshot = cloneJson(item) as MusicItem | undefined;
    if (!snapshot) {
        return {};
    }
    const plugin = pluginManager.getByMediaItem(snapshot);
    let info: MusicItem = snapshot;

    if (plugin?.supportedMethods.has('getMusicInfo')) {
        const patch = await withTimeout(
            plugin.methods.getMusicInfo(snapshot),
            INFO_TIMEOUT_MS,
        ).catch(() => null);
        if (patch) {
            info = { ...snapshot, ...patch };
        }
    }

    let rawLrc = '';
    let translation = '';
    if (plugin?.supportedMethods.has('getLyric')) {
        const raw = await withTimeout(
            plugin.methods.getLyric(info),
            LYRIC_TIMEOUT_MS,
        ).catch(() => null);
        if (typeof raw?.rawLrc === 'string') {
            rawLrc = raw.rawLrc;
        }
        if (typeof raw?.translation === 'string') {
            translation = raw.translation;
        }
    }

    const base = sidecarBase(audioPath);
    if (rawLrc.trim() !== '') {
        await writeFile(`${base}.lrc`, rawLrc, 'utf8').catch(() => undefined);
    }
    if (translation.trim() !== '') {
        await writeFile(`${base}.tran.lrc`, translation, 'utf8').catch(
            () => undefined,
        );
    }

    const artworkUrl =
        typeof info.artwork === 'string' ? info.artwork.trim() : '';
    const cover =
        /^https?:\/\//i.test(artworkUrl)
            ? await fetchCover(artworkUrl, base)
            : null;

    if ((rawLrc.trim() !== '' || cover) && isAudioTagsSupported) {
        await writeTags(audioPath, {
            ...(rawLrc.trim() !== '' ? { setFields: { LYRICS: [rawLrc] } } : {}),
            ...(cover
                ? { cover: { op: 'replace', imagePath: cover.path } }
                : {}),
        }).catch(() => undefined);
    }

    const sizeBytes = await stat(audioPath)
        .then(result => result.size)
        .catch(() => undefined);

    return {
        ...(cover ? { artwork: localPathToUri(cover.path) } : {}),
        sizeBytes,
    };
}
