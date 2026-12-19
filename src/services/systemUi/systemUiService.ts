import { invoke } from '@tauri-apps/api/core';
import type { ResolvedTheme } from '@/types/preferences';

/** 原生层返回的四向安全区 CSS 像素值 */
export interface SafeAreaInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** 判断当前是否运行在 Tauri 原生宿主环境中（避免浏览器预览误调用 IPC） */
function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/** 将未知输入规范化为非负整数像素值，非法值返回 `null` */
function toNonNegativePx(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return Math.ceil(value);
}

/** 校验并归一化原生返回的安全区载荷 */
export function normalizeSafeAreaInsets(raw: unknown): SafeAreaInsets | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const top = toNonNegativePx(record.top);
  const right = toNonNegativePx(record.right);
  const bottom = toNonNegativePx(record.bottom);
  const left = toNonNegativePx(record.left);
  if (top === null || right === null || bottom === null || left === null) {
    return null;
  }
  return { top, right, bottom, left };
}

/** 同步 Android 系统状态栏与导航栏图标明暗极性（非 Android 或非 Tauri 宿主静默降级） */
export async function setSystemBarTheme(
  resolvedTheme: ResolvedTheme,
): Promise<void> {
  if (!isTauriRuntime()) {
    return;
  }
  try {
    await invoke('set_system_bar_theme', { resolvedTheme });
  } catch {
    // 非 Android 平台或旧宿主不支持时静默降级，避免产生未捕获异步错误
  }
}

/** 主动拉取原生层缓存的四向安全区 CSS 像素值（非 Android 或非 Tauri 宿主返回 `null`） */
export async function getSafeAreaInsets(): Promise<SafeAreaInsets | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  try {
    const raw = await invoke<unknown>('get_safe_area_insets');
    return normalizeSafeAreaInsets(raw);
  } catch {
    return null;
  }
}

/** 将原生安全区 CSS 像素值写入根元素自定义属性 */
export function applyNativeSafeAreaInsets(
  insets: SafeAreaInsets,
  root: HTMLElement = document.documentElement,
): void {
  root.style.setProperty('--nb-native-safe-top', `${insets.top}px`);
  root.style.setProperty('--nb-native-safe-right', `${insets.right}px`);
  root.style.setProperty('--nb-native-safe-bottom', `${insets.bottom}px`);
  root.style.setProperty('--nb-native-safe-left', `${insets.left}px`);
}
