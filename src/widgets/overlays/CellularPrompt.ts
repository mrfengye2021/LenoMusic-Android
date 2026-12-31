import { config } from '@/core/config';
import { t } from '@/i18n';
import { getNetworkClass } from '@/infra/network';

import { showConfirmDialog } from './ConfirmDialog';

let pendingDownload: Promise<boolean> | null = null;
let pendingPlayback: Promise<boolean> | null = null;

/**
 * 移动网络下载确认：只有「移动数据 + 未授权」才问。
 * 确认后把设置打开，后续下载不再询问；取消则不开始。
 */
export function confirmCellularDownload(): Promise<boolean> {
    if (config.get('basic.useCelluarNetworkDownload')) {
        return Promise.resolve(true);
    }
    if (pendingDownload) {
        return pendingDownload;
    }
    pendingDownload = (async () => {
        const network = await getNetworkClass().catch(() => 'unknown');
        if (network === 'nonCellular') {
            return true;
        }
        const confirmed = await showConfirmDialog({
            title: t('cellularPrompt.download.title'),
            message: t('cellularPrompt.download.message'),
            confirmText: t('cellularPrompt.download.confirm'),
        });
        if (confirmed !== true) {
            return false;
        }
        config.set('basic.useCelluarNetworkDownload', true);
        return true;
    })().finally(() => {
        pendingDownload = null;
    });
    return pendingDownload;
}

/**
 * 移动网络播放确认：播放器已经因流量闸失败时才调用。
 * 如果期间已切回 Wi-Fi，直接让调用方重试，不改设置。
 */
export function confirmCellularPlayback(): Promise<boolean> {
    if (config.get('basic.useCelluarNetworkPlay')) {
        return Promise.resolve(true);
    }
    if (pendingPlayback) {
        return pendingPlayback;
    }
    pendingPlayback = (async () => {
        const network = await getNetworkClass().catch(() => 'unknown');
        if (network === 'nonCellular') {
            return true;
        }
        const confirmed = await showConfirmDialog({
            title: t('cellularPrompt.play.title'),
            message: t('cellularPrompt.play.message'),
            confirmText: t('cellularPrompt.play.confirm'),
        });
        if (confirmed !== true) {
            return false;
        }
        config.set('basic.useCelluarNetworkPlay', true);
        return true;
    })().finally(() => {
        pendingPlayback = null;
    });
    return pendingPlayback;
}
