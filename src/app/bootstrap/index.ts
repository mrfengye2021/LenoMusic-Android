/**
 * 启动序列：装配 container，再执行 pluginManager 和 player 的 setup
 * 同步装配与主题恢复在首次渲染前完成；异步 setup 不阻塞首屏，插件列表由 pluginsAtom 反应式更新
 */
import { Platform } from 'react-native';

import { showToast } from '@/components/overlay';
import { appWidget } from '@/core/appWidget';
import { audioEffect } from '@/core/audioEffect';
import { cast } from '@/core/cast';
import { config } from '@/core/config';
import { download, downloadFileNameOf } from '@/core/download';
import { floatingLyric } from '@/core/floatingLyric';
import { history } from '@/core/history';
import { localMusic, migrateLegacyDownloads } from '@/core/localMusic';
import { lyric } from '@/core/lyric';
import { mediaLibrary } from '@/core/mediaLibrary';
import { mediaMeta } from '@/core/mediaMeta';
import { player } from '@/core/player';
import { playlist } from '@/core/playlist';
import { pluginManager } from '@/core/plugin';
import { sessionLyric } from '@/core/sessionLyric';
import { sleepTimer } from '@/core/sleepTimer';
import { t } from '@/i18n';
import {
    checkNotificationPermission,
    requestNotificationPermission,
} from '@/infra/permission';
import { isLocalPlatform } from '@/utils/media';
import { confirmCellularPlayback } from '@/widgets/overlays/CellularPrompt';

import { assembleContainer } from '../container';

import { subscribeCastNotices } from './castNotices';
import { syncCustomNotificationButtons } from './customNotificationButtons';
import { activateDeepLinkHandling, captureDeepLinks } from './deepLinkHandler';
import { installErrorHandlers } from './errorHandlers';
import {
    subscribeFloatingLyricRequests,
    syncFloatingLyricLabels,
} from './floatingLyricHandlers';
import { restoreLocale } from './locale';
import { activateTheme } from './theme';

import type { PlayerErrorCode } from '@/core/player';
import type { PlainKey } from '@/i18n';

/** 需要向用户 toast 的播放错误码 → 文案 key；未列入的 code 不弹（内部 / 非用户可感知） */
const PLAYBACK_ERROR_TOAST: Partial<Record<PlayerErrorCode, PlainKey>> = {
    invalidItem: 'feedback.playback.invalidItem',
    // 流量闸 cellularBlocked 走确认弹窗（是否使用移动网络播放），单独处理，见 subscribeError
    // 拉源失败 sourceUnavailable：在线平台暂不提示（渠道仍上报，待合适 UI 再定）；本地平台见 subscribeError
};

/** 同一时间只让一次流量确认→重试在跑，连续失败不叠弹窗/不重复起播 */
let cellularPlaybackPrompting = false;

/**
 * Android 13+ 通知权限是运行时门：首次启动问一次，用户拒绝后不再反复打扰，
 * 之后由设置页「权限 → 通知」重新授权。没有它播放通知不会出现在下拉状态栏。
 */
async function ensureNotificationPermission(): Promise<void> {
    if (Platform.OS !== 'android' || Number(Platform.Version) < 33) {
        return;
    }
    if (config.get('app.notificationAsked') === true) {
        return;
    }
    config.set('app.notificationAsked', true);
    try {
        if ((await checkNotificationPermission()) !== 'granted') {
            await requestNotificationPermission();
        }
    } catch {
        // 权限流程失败不拖垮启动；设置页仍可再次请求
    }
}

/** 启动首步：由 index.js 调；同步装配 + 异步启动，不 await 于渲染 */
export async function bootstrap(): Promise<void> {
    assembleContainer();
    // 紧跟装配：errorLog 此时才存在。更早的模块求值期异常本就不是 JS 处理器能接住的
    installErrorHandlers();
    // 首个 await 前同步恢复主题并建立订阅，避免首屏先画默认主题；文件对账由内部后台启动
    activateTheme();
    captureDeepLinks();
    // 定时关闭：只注册内存订阅（不依赖 player.setup），故紧跟装配——
    // 首个 await 后用户已可能触发定时，此时订阅必须已建立，否则等待态无人收口
    sleepTimer.setup();
    try {
        // 语言排在最前：后续步骤的 toast 与首屏文案都按用户所选语言呈现
        restoreLocale();
    } catch {
        // 存储异常不拖垮启动：保持默认语言
    }
    // 播放失败按需弹提示（并非所有错误码都提示用户）；app 生命周期常驻订阅
    player.subscribeError(error => {
        // 本地曲拉不到源：文件在上次扫描后被移动 / 删除（库里还记着旧路径），或格式不支持 / 文件损坏
        const messageKey =
            error.code === 'sourceUnavailable' &&
            isLocalPlatform(error.item.platform)
                ? 'feedback.playback.localFileUnavailable'
                : PLAYBACK_ERROR_TOAST[error.code];
        if (error.code === 'cellularBlocked') {
            if (cellularPlaybackPrompting) {
                return;
            }
            cellularPlaybackPrompting = true;
            confirmCellularPlayback()
                .then(confirmed => {
                    cellularPlaybackPrompting = false;
                    if (!confirmed) {
                        return;
                    }
                    player.play(error.item).catch(() => {});
                })
                .catch(() => {
                    cellularPlaybackPrompting = false;
                });
        } else if (messageKey) {
            showToast(t(messageKey), { type: 'error' });
        }
    });
    player.subscribePlaybackStarted(item => history.add(item));

    try {
        // 歌单启动迁移：读 legacy LocalSheet.* → 写干净 Playlist.*（setup 恒 resolve、独立于插件/播放器）
        await playlist.setup();
    } catch {
        // 隔离意外异常，不拖垮后续启动步骤
    }
    try {
        await pluginManager.setup();
    } catch {
        // setup 失败不挡启动：列表为空，用户可重试；下轮启动再对账
    }
    try {
        // 插件就绪后启动 player；会话恢复的自动续播依赖插件解析音源
        await player.setup();
    } catch {
        // player setup 失败不阻塞启动；会话恢复失败时保持空播放态
    }
    activateDeepLinkHandling();
    // 音效：原生音效链挂在播放引擎上（player.setup 内建），故放其后；迁移旧均衡器配置 + 把持久选择同步给原生
    // 不 await：读回选择是同步的，包索引与引擎探测在后台完成，不拖后面的歌词等模块
    audioEffect.setup().catch(() => {
        // 原生缺失等意外：可用性置 false，入口自动隐藏
    });
    // 歌词管理器：订阅切歌 / 进度；放 player.setup 后，好让 subscribeCurrentMusic 回放到已恢复的当前歌
    lyric.setup();
    try {
        // 桌面歌词：放最后，让当前歌 / 歌词内容订阅回放到已恢复态；Android-only，内部按平台守卫
        // 文案先于 setup 推入：浮层是原生视图，自己不认识任何用户可见文案
        syncFloatingLyricLabels();
        floatingLyric.setup();
        // 订阅 core 的 UI 请求事件（设置键打开面板 / 无权限引导授权 / 回正在播放页）；随进程存活
        subscribeFloatingLyricRequests();
    } catch (e) {
        // 启动失败（如 Android 缺原生模块）：dev 下抛出暴露配置错误，生产静默不拖垮启动
        if (__DEV__) {
            throw e;
        }
    }
    // 车机与蓝牙：歌词放在歌词管理器之后（切歌时要晚于它清掉旧内容）；浏览树放在会话恢复之后，
    // 首份快照即是恢复后的队列。投放只镜像原生状态，不依赖播放器。均 Android-only，内部按平台守卫；互不牵连
    for (const start of [
        () => sessionLyric.setup(),
        () => mediaLibrary.setup(),
        () => {
            cast.setup();
            subscribeCastNotices();
        },
    ]) {
        try {
            start();
        } catch (e) {
            // 启动失败（如 Android 缺原生模块）：dev 下抛出暴露配置错误，生产静默不拖垮启动
            if (__DEV__) {
                throw e;
            }
        }
    }
    // 通知栏自定义按钮（收藏 / 桌面歌词）：放桌面歌词之后，好让歌词按钮态读到已恢复的配置
    syncCustomNotificationButtons();
    // 桌面小部件歌词卡：订阅歌词内容（放 lyric.setup 之后，订阅即回放当前句）；Android-only，内部按平台守卫
    appWidget.setup();
    // 下载：初始化引擎 + 清上次进程残留的 `.part`
    // 放最后：它要扫盘，不该拖住前面那些用户能直接感知的初始化；内部恒 resolve
    await download.setup();
    // 0.x 旧下载迁成新版下载并入库：要用到已就绪的下载目录；不 await，纯后台
    migrateLegacyDownloads({
        localMusic,
        mediaMeta,
        downloadDir: download.getDownloadDir(),
        downloadFileNameOf,
        hasPluginPlatform: platform =>
            pluginManager.getByPlatform(platform) !== undefined,
    }).catch(() => undefined);
    ensureNotificationPermission().catch(() => undefined);
}
