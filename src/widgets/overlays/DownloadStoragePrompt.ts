/**
 * 下载前的存储访问门：默认下载目录现在是公共 Music/LenoMusic，首次使用需要文件访问权限。
 * app 私有目录（files/ 下）不需要这道门；已经授予时直接放行，不重复打扰。
 */
import { showToast } from '@/components/overlay';
import { download } from '@/core/download';
import { t } from '@/i18n';
import { basePath } from '@/infra/paths';
import {
    checkStorageWriteAccess,
    openStorageSettings,
    requestStorageWriteAccess,
} from '@/infra/permission';

import type { StorageAccessStatus } from '@/infra/permission';

let prompting: Promise<boolean> | null = null;

export async function confirmDownloadStorageAccess(): Promise<boolean> {
    const dir = download.getDownloadDir();
    // 应用私有根下的目录免权限；只有选到公共存储（默认 Music/LenoMusic 就在那里）才需要
    if (dir === basePath || dir.startsWith(`${basePath}/`)) {
        return true;
    }
    if ((await checkStorageWriteAccess().catch(() => 'denied')) === 'granted') {
        return true;
    }
    if (!prompting) {
        prompting = requestStorageWriteAccess()
            .catch((): StorageAccessStatus => 'denied')
            .then(status => {
                if (status === 'granted') {
                    return true;
                }
                showToast(t('feedback.download.storagePermission'), {
                    type: 'info',
                });
                if (status === 'blocked') {
                    openStorageSettings().catch(() => undefined);
                }
                return false;
            })
            .finally(() => {
                prompting = null;
            });
    }
    return prompting;
}
