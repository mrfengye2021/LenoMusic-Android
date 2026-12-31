/**
 * app 私有文件路径布局
 * basePath = app 私有外部根目录（Android 外部私有目录 / iOS 文档目录）：免权限、文件管理器可见、= legacy 原路径
 * （Android 外部私有目录不可写时退到内部文件目录，见 basePath）
 * 持久化 MMKV、插件源码、下载等「用户可见 / 需升级延续」的文件都挂在此根下
 */
import {
    DocumentDirectoryPath,
    ExternalDirectoryPath,
} from '@dr.pogodin/react-native-fs';
import { createMMKV } from 'react-native-mmkv';

import { os } from '@/infra/device';

/**
 * 外部私有目录能否放 MMKV：部分模拟器（如雷电）上它可能为 null 或无法 mmap，
 * MMKV 照样建出实例、写入时才抛错，启动装配随之中断（#740）。故先建个探针写一次
 */
function canStoreIn(dir: string | null | undefined): dir is string {
    if (!dir) {
        return false;
    }
    try {
        createMMKV({ id: 'App.storageProbe', path: `${dir}/mmkv` }).set(
            'ok',
            true,
        );
        return true;
    } catch {
        return false;
    }
}

/**
 * ExternalDirectoryPath 在 iOS 为空串，故 iOS 走文档目录；
 * Android 外部私有目录不可写时退到内部文件目录（文件管理器看不到，但 App 能用）
 */
export const basePath =
    os !== 'ios' && canStoreIn(ExternalDirectoryPath)
        ? ExternalDirectoryPath
        : DocumentDirectoryPath;

/**
 * **默认**下载目录：Android 上放到公共音乐区的 LenoMusic 子目录，方便用户直接在文件管理器里找到；
 * 其它平台仍回落到 app 私有目录。有效目录一律问 `core/download`（`resolveDownloadDir`），
 * 别在别处拿这个常量当「下载目录」用
 */
export const defaultDownloadDir =
    os === 'android'
        ? '/storage/emulated/0/Music/LenoMusic'
        : `${basePath}/download`;

/**
 * 本地备份目录：与下载目录分开，固定在 app 私有 files 根下的 backup/
 * 备份是应用数据快照，不需要用户逐层翻文件管理器才能恢复；设置页会显示完整路径
 */
export const backupDir = `${basePath}/backup`;

/**
 * 歌词文本根目录（app 私有根下的 lyric/）
 * 其下分两区：custom/ 是用户手工编辑的词（持久），cache-v3/ 是插件词与关联来源的词（可淘汰；更早的 cache/、cache-v2/ 已作废）
 */
export const lyricDir = `${basePath}/lyric`;
