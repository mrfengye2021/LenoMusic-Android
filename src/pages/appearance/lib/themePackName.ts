import {
    BUILTIN_BLUE_DARK_PACK_ID,
    BUILTIN_BLUE_LIGHT_PACK_ID,
    BUILTIN_CYAN_DARK_PACK_ID,
    BUILTIN_CYAN_LIGHT_PACK_ID,
    BUILTIN_DARK_PACK_ID,
    BUILTIN_GREEN_DARK_PACK_ID,
    BUILTIN_GREEN_LIGHT_PACK_ID,
    BUILTIN_LIGHT_PACK_ID,
    BUILTIN_PINK_DARK_PACK_ID,
    BUILTIN_PINK_LIGHT_PACK_ID,
    BUILTIN_PURPLE_DARK_PACK_ID,
    BUILTIN_PURPLE_LIGHT_PACK_ID,
} from '@/core/theme';

import type { ThemePack } from '@/core/theme';
import type { PlainKey, t } from '@/i18n';

const BUILTIN_NAME_KEYS: Readonly<Record<string, PlainKey>> = {
    [BUILTIN_LIGHT_PACK_ID]: 'appearance.theme.builtinLight',
    [BUILTIN_DARK_PACK_ID]: 'appearance.theme.builtinDark',
    [BUILTIN_CYAN_LIGHT_PACK_ID]: 'appearance.theme.builtinCyanLight',
    [BUILTIN_CYAN_DARK_PACK_ID]: 'appearance.theme.builtinCyanDark',
    [BUILTIN_BLUE_LIGHT_PACK_ID]: 'appearance.theme.builtinBlueLight',
    [BUILTIN_BLUE_DARK_PACK_ID]: 'appearance.theme.builtinBlueDark',
    [BUILTIN_GREEN_LIGHT_PACK_ID]: 'appearance.theme.builtinGreenLight',
    [BUILTIN_GREEN_DARK_PACK_ID]: 'appearance.theme.builtinGreenDark',
    [BUILTIN_PURPLE_LIGHT_PACK_ID]: 'appearance.theme.builtinPurpleLight',
    [BUILTIN_PURPLE_DARK_PACK_ID]: 'appearance.theme.builtinPurpleDark',
    [BUILTIN_PINK_LIGHT_PACK_ID]: 'appearance.theme.builtinPinkLight',
    [BUILTIN_PINK_DARK_PACK_ID]: 'appearance.theme.builtinPinkDark',
};

/** 主题显示名：内置主题的名字来自 i18n（core 不持文案），用户主题用自己的命名 */
function themePackName(pack: ThemePack, translate: typeof t): string {
    const key = BUILTIN_NAME_KEYS[pack.id];
    return key === undefined ? pack.name : translate(key);
}

export { themePackName };
