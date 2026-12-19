'use client';

import { Capacitor, registerPlugin } from '@capacitor/core';
import { logger } from '@/lib/logger';

/**
 * Minimal bridge interfaces for Capacitor Camera & Haptics plugins.
 * Registered directly via `registerPlugin` from `@capacitor/core` — NEVER dynamic
 * `import('@capacitor/camera')` which hangs when loaded from a remote `server.url` (Vercel).
 * Pattern matches `src/hooks/useInAppPurchase.ts`.
 */
interface NativeCameraPhoto {
  dataUrl?: string;
  base64String?: string;
  format?: string;
}

interface NativeCameraPlugin {
  getPhoto(options: {
    width?: number;
    height?: number;
    quality?: number;
    allowEditing?: boolean;
    resultType: 'uri' | 'base64' | 'dataUrl';
    source?: 'PROMPT' | 'CAMERA' | 'PHOTOS';
    correctOrientation?: boolean;
    saveToGallery?: boolean;
  }): Promise<NativeCameraPhoto>;
}

interface NativeHapticsPlugin {
  impact(options?: { style?: 'HEAVY' | 'MEDIUM' | 'LIGHT' }): Promise<void>;
  vibrate(options?: { duration?: number }): Promise<void>;
}

export interface CapturedNativePhoto {
  blob: Blob;
  fileName: string;
}

export type NativeCaptureOutcome =
  | { status: 'captured'; photo: CapturedNativePhoto }
  | { status: 'cancelled' }
  | { status: 'unavailable'; reason?: string };

let cameraPluginInstance: NativeCameraPlugin | null = null;
let cameraPluginLoadError: string | null = null;

let hapticsPluginInstance: NativeHapticsPlugin | null = null;
let hapticsPluginLoadError: string | null = null;

function getNativeCameraPlugin(): NativeCameraPlugin | null {
  if (cameraPluginInstance) return cameraPluginInstance;
  if (cameraPluginLoadError) return null;

  try {
    cameraPluginInstance = registerPlugin<NativeCameraPlugin>('Camera');
    return cameraPluginInstance;
  } catch (err: unknown) {
    cameraPluginLoadError =
      err instanceof Error ? err.message : 'registerPlugin(Camera) failed';
    return null;
  }
}

function getNativeHapticsPlugin(): NativeHapticsPlugin | null {
  if (hapticsPluginInstance) return hapticsPluginInstance;
  if (hapticsPluginLoadError) return null;

  try {
    hapticsPluginInstance = registerPlugin<NativeHapticsPlugin>('Haptics');
    return hapticsPluginInstance;
  } catch (err: unknown) {
    hapticsPluginLoadError =
      err instanceof Error ? err.message : 'registerPlugin(Haptics) failed';
    return null;
  }
}

/**
 * Returns true when running inside a native Capacitor shell (Android/iOS)
 * with the Camera plugin compiled into the binary.
 */
export function isNativeCameraAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.isPluginAvailable('Camera') &&
      getNativeCameraPlugin() !== null
    );
  } catch {
    return false;
  }
}

/**
 * Decode a base64 data URL (e.g. `data:image/jpeg;base64,...`) directly into a Blob
 * without going through `fetch(dataUrl)` (faster & CSP-safe across WebViews).
 */
function dataUrlToBlob(dataUrl: string, fallbackMime = 'image/jpeg'): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Invalid image dataUrl returned by native camera');
  }

  const header = dataUrl.slice(0, commaIdx);
  const base64 = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/data:([^;]+);base64/i);
  const mimeType = mimeMatch?.[1] || fallbackMime;

  const binaryStr = atob(base64);
  const len = binaryStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }

  return new Blob([bytes], { type: mimeType });
}

function isCancellationError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message?: unknown }).message ?? '')
          : '';
  return /cancel|user denied|aborted|no image picked/i.test(msg);
}

/**
 * Detailed native camera capture returning distinct `captured`, `cancelled`, and `unavailable`
 * outcomes so callers can close cleanly on Back/Cancel and fall back to WebView `getUserMedia`
 * only when the native plugin is unavailable or fails unexpectedly.
 */
export async function captureNativePhotoDetailed(): Promise<NativeCaptureOutcome> {
  if (!isNativeCameraAvailable()) {
    return { status: 'unavailable', reason: 'not_native_or_missing_plugin' };
  }

  const Camera = getNativeCameraPlugin();
  if (!Camera) {
    return { status: 'unavailable', reason: cameraPluginLoadError ?? 'plugin_null' };
  }

  try {
    const photo = await Camera.getPhoto({
      width: 1600,
      quality: 88,
      resultType: 'dataUrl',
      source: 'CAMERA',
      correctOrientation: true,
      saveToGallery: false,
      allowEditing: false,
    });

    if (!photo?.dataUrl) {
      return { status: 'cancelled' };
    }

    const format = (photo.format || 'jpeg').toLowerCase();
    const fallbackMime =
      format === 'png'
        ? 'image/png'
        : format === 'webp'
          ? 'image/webp'
          : 'image/jpeg';

    const blob = dataUrlToBlob(photo.dataUrl, fallbackMime);
    if (blob.size === 0) {
      return { status: 'unavailable', reason: 'empty_blob' };
    }

    const ext =
      blob.type === 'image/png'
        ? 'png'
        : blob.type === 'image/webp'
          ? 'webp'
          : 'jpg';
    const fileName = `native-photo-${Date.now()}.${ext}`;

    return {
      status: 'captured',
      photo: { blob, fileName },
    };
  } catch (err: unknown) {
    if (isCancellationError(err)) {
      return { status: 'cancelled' };
    }
    logger.warn('Native Camera.getPhoto failed, will allow WebView fallback:', err);
    return {
      status: 'unavailable',
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Launch the native Android/iOS camera (HDR, autofocus, flash) via Capacitor bridge.
 * Returns `{ blob, fileName }` on success, or `null` if cancelled or unavailable.
 */
export async function captureNativePhoto(): Promise<CapturedNativePhoto | null> {
  const outcome = await captureNativePhotoDetailed();
  return outcome.status === 'captured' ? outcome.photo : null;
}

/**
 * Trigger a subtle native haptic impact on Capacitor (silent no-op on Web or error).
 */
export async function triggerHapticImpact(
  style: 'LIGHT' | 'MEDIUM' | 'HEAVY' = 'LIGHT'
): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if (Capacitor.isNativePlatform()) {
      const Haptics = getNativeHapticsPlugin();
      if (Haptics) {
        try {
          await Haptics.impact({ style });
          return;
        } catch {
          await Haptics.vibrate({ duration: style === 'HEAVY' ? 25 : style === 'MEDIUM' ? 18 : 10 });
          return;
        }
      }
    }
  } catch {
    // Non-fatal: ignore haptic failures
  }
}
