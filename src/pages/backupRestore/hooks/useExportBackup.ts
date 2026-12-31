import { useCallback } from 'react';

import { showToast } from '@/components/overlay';
import {
    backup,
    classifyBackupFailure,
    describeBackupFailure,
} from '@/core/backup';
import { errorLog } from '@/core/errorLog';
import { useT } from '@/i18n';
import { showAlertDialog } from '@/widgets/overlays/AlertDialog';

import { endBackupOp, tryBeginBackupOp } from '../store';

import type { BackupExportDecision } from '@/widgets/overlays/BackupExportPanel';

/**
 * 导出备份到 app 私有 files 根下的 backup/ 目录
 * 操作脱离组件生命周期执行：中途离开本页不会打断导出，结果经 app 级 overlay 反馈
 */
export function useExportBackup(): (decision: BackupExportDecision) => void {
    const t = useT();

    const exportTo = useCallback(
        ({ selection }: BackupExportDecision) => {
            const handle = tryBeginBackupOp('exporting', false);
            if (!handle) {
                showToast(t('backupRestore.opInProgress'), { type: 'info' });
                return;
            }
            backup
                .exportBackupToLocal(selection)
                .then(async result => {
                    if (!result.exceedsInteropGuarantee) {
                        showToast(t('backupRestore.export.savedToLocal'), {
                            type: 'success',
                        });
                        return;
                    }
                    // 导出成功但读不回：这条得让用户真正看到，不塞进一闪而过的 toast
                    await showAlertDialog(
                        result.exceedsReadLimit
                            ? {
                                  title: t(
                                      'backupRestore.export.overReadLimit.title',
                                  ),
                                  message: t(
                                      'backupRestore.export.overReadLimit.message',
                                  ),
                              }
                            : {
                                  title: t(
                                      'backupRestore.export.interopWarning.title',
                                  ),
                                  message: t(
                                      'backupRestore.export.interopWarning.message',
                                  ),
                              },
                    );
                })
                .catch((error: unknown) => {
                    const failure = classifyBackupFailure(error);
                    if (failure === 'cancelled') {
                        return;
                    }
                    errorLog.capture({
                        source: 'uncaught',
                        error: new Error(
                            `Backup export: ${describeBackupFailure(error)}`,
                        ),
                    });
                    showToast(t('backupRestore.export.failed'), {
                        type: 'error',
                    });
                })
                .finally(() => {
                    endBackupOp('exporting');
                });
        },
        [t],
    );

    return exportTo;
}
