import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useState } from 'react';

import { showToast } from '@/components/overlay';
import { Section } from '@/components/ui/Section';
import { backup } from '@/core/backup';
import { useT } from '@/i18n';
import { copyText } from '@/infra/clipboard';
import { backupDir } from '@/infra/paths';

import { ActionRow } from './SettingRows';

import type { LocalBackupFile } from '@/core/backup';

/** 备份分区：显示 backup/ 目录与最近一份备份的完整路径，供用户复制或进入恢复页 */
export function BackupSection() {
    const t = useT();
    const navigation = useNavigation();
    const [latest, setLatest] = useState<LocalBackupFile | undefined>();

    useFocusEffect(
        useCallback(() => {
            let active = true;
            backup
                .listLocalBackups()
                .then(files => {
                    if (active) {
                        setLatest(files[0]);
                    }
                })
                .catch(() => undefined);
            return () => {
                active = false;
            };
        }, []),
    );

    const copyPath = (path: string) => {
        copyText(path)
            .then(() => {
                showToast(t('feedback.copied'), { type: 'success' });
            })
            .catch(() => {
                showToast(t('feedback.operationFailed'), { type: 'error' });
            });
    };

    const latestPath = latest?.path;

    return (
        <Section title={t('settings.backup.section')}>
            <ActionRow
                label={t('settings.backup.dir')}
                description={backupDir}
                onPress={() => copyPath(backupDir)}
                onLongPress={() => copyPath(backupDir)}
            />
            <ActionRow
                label={t('settings.backup.latest')}
                description={
                    latestPath ?? t('settings.backup.noLatest')
                }
                onPress={() => {
                    if (latestPath) {
                        copyPath(latestPath);
                    }
                }}
                onLongPress={() => {
                    if (latestPath) {
                        copyPath(latestPath);
                    }
                }}
            />
            <ActionRow
                label={t('settings.backup.open')}
                description={t('settings.backup.openHint')}
                onPress={() => navigation.navigate('BackupRestore')}
            />
        </Section>
    );
}
