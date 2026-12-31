import { useCallback, useMemo } from 'react';

import { config, useConfig } from '@/core/config';
import { useSearchablePlugins } from '@/core/plugin';

/**
 * 搜索平台的勾选态：缺省（从未选过）代表全部内置平台；存过就只搜勾选的。
 * 空数组是有效选择（一个都不搜），不能和“没存过”混为一谈。
 */
export function useSearchPlatforms() {
    const plugins = useSearchablePlugins('music');
    const stored = useConfig('search.platforms');
    const selectedPlatforms = useMemo(() => {
        if (stored === undefined) {
            return plugins.map(plugin => plugin.platform);
        }
        const wanted = new Set(stored);
        return plugins
            .filter(plugin => wanted.has(plugin.platform))
            .map(plugin => plugin.platform);
    }, [plugins, stored]);
    const selected = useMemo(() => {
        const wanted = new Set(selectedPlatforms);
        return plugins.filter(plugin => wanted.has(plugin.platform));
    }, [plugins, selectedPlatforms]);
    const toggle = useCallback(
        (platform: string) => {
            const next = new Set(selectedPlatforms);
            if (next.has(platform)) {
                next.delete(platform);
            } else {
                next.add(platform);
            }
            // 按插件固定顺序保存，勾选顺序不影响结果合并顺序
            config.set(
                'search.platforms',
                plugins
                    .filter(plugin => next.has(plugin.platform))
                    .map(plugin => plugin.platform),
            );
        },
        [plugins, selectedPlatforms],
    );
    return {
        plugins,
        selected,
        selectedPlatforms,
        toggle,
        hasSelection: selected.length > 0,
    };
}
