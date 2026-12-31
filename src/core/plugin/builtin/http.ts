import CryptoJS from 'crypto-js';

import { firstNonBlank } from '@/utils/text';

export const LENO_UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';

export interface FetchOptions {
    method?: 'GET' | 'POST';
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
}

/** 带超时的 fetch；网络错误/HTTP 非 2xx 直接抛，由各音源自己决定回退。 */
export async function request(
    url: string,
    options: FetchOptions = {},
): Promise<Response> {
    const { method = 'GET', headers, body, timeoutMs = 12000 } = options;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetch(url, {
            method,
            headers: {
                'User-Agent': LENO_UA,
                Accept: 'application/json,text/plain,*/*',
                ...headers,
            },
            body,
            signal: controller.signal,
        });
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        return response;
    } finally {
        clearTimeout(timer);
    }
}

export async function getJson<T>(
    url: string,
    options: Omit<FetchOptions, 'method' | 'body'> = {},
): Promise<T | null> {
    const response = await request(url, options);
    const text = await response.text();
    if (!text) {
        return null;
    }
    try {
        return JSON.parse(text) as T;
    } catch {
        return null;
    }
}

export async function postForm<T>(
    url: string,
    params: Record<string, string>,
    options: Omit<FetchOptions, 'method' | 'body'> = {},
): Promise<T | null> {
    const body = Object.entries(params)
        .map(
            ([key, value]) =>
                `${encodeURIComponent(key)}=${encodeURIComponent(value)}`,
        )
        .join('&');
    const response = await request(url, {
        ...options,
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            ...options.headers,
        },
        body,
    });
    const text = await response.text();
    if (!text) {
        return null;
    }
    try {
        return JSON.parse(text) as T;
    } catch {
        return null;
    }
}

export async function postJson<T>(
    url: string,
    payload: unknown,
    options: Omit<FetchOptions, 'method' | 'body'> = {},
): Promise<T | null> {
    const response = await request(url, {
        ...options,
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...options.headers,
        },
        body: JSON.stringify(payload),
    });
    const text = await response.text();
    if (!text) {
        return null;
    }
    try {
        return JSON.parse(text) as T;
    } catch {
        return null;
    }
}

export function encodeQuery(
    params: Record<string, string | number | undefined | null>,
): string {
    return Object.entries(params)
        .filter(([, value]) => value !== undefined && value !== null)
        .map(
            ([key, value]) =>
                `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`,
        )
        .join('&');
}

/** 仅用于对象字段是 unknown/任意 JSON 时安全地取字符串。 */
export function textOf(value: unknown): string {
    return typeof value === 'string' ? value.trim() : '';
}

export function numberOf(value: unknown, fallback = 0): number {
    if (typeof value === 'number' && Number.isFinite(value)) {
        return value;
    }
    if (typeof value === 'string') {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) {
            return parsed;
        }
    }
    return fallback;
}

export function recordOf(value: unknown): Record<string, unknown> | undefined {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : undefined;
}

export function listOf(value: unknown): unknown[] {
    return Array.isArray(value) ? value : [];
}

export function pickString(
    source: Record<string, unknown>,
    keys: readonly string[],
): string {
    return firstNonBlank(...keys.map(key => source[key])) ?? '';
}

export function md5(value: string): string {
    return CryptoJS.MD5(value).toString();
}

export function decodeBase64Utf8(value: string): string {
    if (!value) {
        return '';
    }
    try {
        return CryptoJS.enc.Utf8.stringify(CryptoJS.enc.Base64.parse(value));
    } catch {
        return '';
    }
}

/** 从 URL 路径末尾取扩展名（忽略 query/hash）。 */
export function extFromUrl(url: string): string {
    const clean = url.split('#')[0]?.split('?')[0]?.toLowerCase() ?? '';
    const match = /\.([a-z0-9]{2,5})$/.exec(clean);
    return match?.[1] ?? '';
}

/** 解析 "52.83MB" / "999.06Kb" / "7.73Mb" 这类体积文本为字节数。 */
export function parseSizeText(value: string): number {
    const match = /^([\d.]+)\s*(kb|mb|gb|b)$/i.exec(value.trim());
    if (!match) {
        return 0;
    }
    const amount = Number(match[1]);
    if (!Number.isFinite(amount)) {
        return 0;
    }
    const unit = match[2]?.toLowerCase();
    const factor =
        unit === 'gb'
            ? 1024 * 1024 * 1024
            : unit === 'mb'
              ? 1024 * 1024
              : unit === 'kb'
                ? 1024
                : 1;
    return Math.round(amount * factor);
}

export function qualityOfExt(ext: string | undefined): 'high' | 'super' {
    const value = (ext ?? '').toLowerCase();
    return value === 'flac' || value === 'ape' || value === 'wav'
        ? 'super'
        : 'high';
}

/** 把下载/搜索接口返回的 title 等字段里常见空白压成单行显示。 */
export function normalizedText(value: string): string {
    return value.replace(/\s+/g, ' ').trim();
}
