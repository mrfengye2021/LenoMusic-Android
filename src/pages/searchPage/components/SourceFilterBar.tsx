import { ScrollView, StyleSheet, View } from 'react-native';

import { Chip } from '@/components/ui/Chip';
import { Text } from '@/components/ui/Text';
import { borderWidth, layout, space, useColors } from '@/design';
import { useT } from '@/i18n';

import { useSearchPlatforms } from '../hooks/useSearchPlatforms';

/**
 * 搜索平台勾选行：只搜勾选的平台；默认全选，勾选结果持久化。
 * 五路音源的名字就是平台显示名，不另建文案映射。
 */
export function SourceFilterBar() {
    const t = useT();
    const colors = useColors();
    const { plugins, selectedPlatforms, toggle } = useSearchPlatforms();
    return (
        <View
            style={[
                styles.root,
                {
                    borderBottomColor: colors.border,
                    backgroundColor: colors.surface,
                },
            ]}
        >
            <Text
                size="sm"
                color="textSecondary"
                accessibilityRole="header"
                style={styles.label}
            >
                {t('search.platformLabel')}
            </Text>
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                style={styles.list}
                contentContainerStyle={styles.listContent}
            >
                {plugins.map(plugin => (
                    <Chip
                        key={plugin.platform}
                        label={plugin.platform}
                        accessibilityRole="checkbox"
                        accessibilityLabel={plugin.platform}
                        selected={selectedPlatforms.includes(plugin.platform)}
                        onPress={() => toggle(plugin.platform)}
                    />
                ))}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flexDirection: 'row',
        alignItems: 'center',
        borderBottomWidth: borderWidth.hairline,
        paddingLeft: layout.screenGutter,
    },
    label: {
        flexShrink: 0,
        marginRight: space.sm,
    },
    list: {
        flex: 1,
    },
    listContent: {
        alignItems: 'center',
        gap: space.sm,
        paddingRight: layout.screenGutter,
        paddingVertical: space.xs,
    },
});
