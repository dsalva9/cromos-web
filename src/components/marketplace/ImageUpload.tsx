'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { ModernCard, ModernCardContent } from '@/components/ui/modern-card';
import {
  Upload,
  X,
  Image as ImageIcon,
  Camera,
  QrCode,
  Star,
  CheckCircle2,
  ShieldCheck,
  Loader2,
  Plus,
} from 'lucide-react';
import { useSupabaseClient } from '@/components/providers/SupabaseProvider';
import { toast } from 'sonner';
import Image from 'next/image';
import { logger } from '@/lib/logger';
import { CameraCaptureModal } from '@/components/marketplace/CameraCaptureModal';
import {
  processImageBeforeUpload,
  generateThumbnail,
  isQRCodeError,
  type DetectedSlabQr,
} from '@/lib/images/processImageBeforeUpload';
import { isNativeCameraAvailable, triggerHapticImpact } from '@/lib/nativeCamera';
import type { QRGenerationData } from '@/components/marketplace/SimplifiedListingForm';
import QRCode from 'qrcode';
import { siteConfig } from '@/config/site';
import { useTranslations } from 'next-intl';
import { createClient } from '@/lib/supabase/client';
import { track } from '@vercel/analytics/react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cn } from '@/lib/utils';

export const MAX_RAW_IMAGE_SIZE_MB = 15;
export const MAX_RAW_IMAGE_BYTES = MAX_RAW_IMAGE_SIZE_MB * 1024 * 1024;
export const MAX_LISTING_PHOTOS = 4;

export type ListingPhotoRole = 'front' | 'back' | 'detail' | 'slab_label';

export interface ListingPhotoItem {
  id: string;
  role: ListingPhotoRole;
  /** Local object URL (for newly added local photos) or remote public URL (for edit mode) */
  previewUrl: string;
  /** Processed full-size Blob pending upload on form submit */
  blob?: Blob;
  /** Processed 400px thumbnail Blob pending upload on form submit */
  thumbBlob?: Blob | null;
  /** Already-uploaded full image URL (preserved without re-uploading on edit) */
  uploadedUrl?: string;
  /** Already-uploaded thumbnail URL (preserved without re-uploading on edit) */
  uploadedThumbUrl?: string | null;
  /** Present if an allowlisted grading slab QR (PSA/CGC/BGS/PCA/GRAAD/AP/ACE) was detected */
  detectedSlabQr?: DetectedSlabQr;
}

/** Row shape expected by `p_images` JSONB on create/update/publish RPCs */
export interface UploadedListingImagePayload {
  image_url: string;
  thumbnail_url: string | null;
  role: ListingPhotoRole;
  sort_order: number;
}

export interface UploadPendingPhotosResult {
  images: UploadedListingImagePayload[];
  coverImageUrl: string | null;
  coverThumbnailUrl: string | null;
}

/**
 * Upload all pending local photos in `photos` to Supabase Storage (`sticker-images/marketplace/`),
 * preserving any already-uploaded photos (e.g. during Edit Listing) without re-uploading them.
 * Call this inside the form's `onSubmit` handler so abandoned forms never leak orphan images.
 */
export async function uploadPendingListingPhotos(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>,
  userId: string,
  photos: ListingPhotoItem[]
): Promise<UploadPendingPhotosResult> {
  if (!photos || photos.length === 0) {
    return { images: [], coverImageUrl: null, coverThumbnailUrl: null };
  }

  const userPrefix = (userId || 'usr').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'usr';
  const batchTs = Date.now();

  const uploaded = await Promise.all(
    photos.map(async (photo, idx): Promise<UploadedListingImagePayload> => {
      // Already uploaded (e.g. Edit Listing existing photo) — keep URL untouched
      if (photo.uploadedUrl && !photo.blob) {
        return {
          image_url: photo.uploadedUrl,
          thumbnail_url: photo.uploadedThumbUrl ?? null,
          role: photo.role,
          sort_order: idx,
        };
      }

      if (!photo.blob) {
        // Fallback safety: if neither blob nor uploadedUrl exists, use previewUrl if http(s)
        if (photo.previewUrl.startsWith('http://') || photo.previewUrl.startsWith('https://')) {
          return {
            image_url: photo.previewUrl,
            thumbnail_url: photo.uploadedThumbUrl ?? null,
            role: photo.role,
            sort_order: idx,
          };
        }
        throw new Error('La foto seleccionada no está lista para subirse.');
      }

      const fullBlob = photo.blob;
      const fullExt =
        fullBlob.type === 'image/jpeg'
          ? 'jpg'
          : fullBlob.type === 'image/png'
            ? 'png'
            : 'webp';

      const rand = Math.random().toString(36).substring(2, 8);
      const baseName = `${userPrefix}-${batchTs}-${idx}-${rand}`;
      const fullPath = `marketplace/${baseName}.${fullExt}`;

      // Use pre-generated thumbBlob if present, else generate now (non-fatal on error)
      const thumbBlob =
        photo.thumbBlob !== undefined
          ? photo.thumbBlob
          : await generateThumbnail(fullBlob).catch((err) => {
              logger.warn('Thumbnail generation failed (non-fatal):', err);
              return null;
            });

      const thumbExt = thumbBlob?.type === 'image/jpeg' ? 'jpg' : 'webp';
      const thumbPath = `marketplace/${baseName}-thumb.${thumbExt}`;

      const [fullUpload, thumbUpload] = await Promise.all([
        supabase.storage
          .from('sticker-images')
          .upload(fullPath, fullBlob, {
            contentType: fullBlob.type || 'image/webp',
            upsert: true,
          }),
        thumbBlob
          ? supabase.storage
              .from('sticker-images')
              .upload(thumbPath, thumbBlob, {
                contentType: thumbBlob.type || 'image/webp',
                upsert: true,
              })
          : Promise.resolve({ error: new Error('Thumbnail skipped') }),
      ]);

      if (fullUpload.error) {
        throw fullUpload.error;
      }

      const {
        data: { publicUrl: imageUrl },
      } = supabase.storage.from('sticker-images').getPublicUrl(fullPath);

      const thumbnailUrl =
        thumbUpload.error || !thumbBlob
          ? null
          : supabase.storage.from('sticker-images').getPublicUrl(thumbPath).data.publicUrl;

      return {
        image_url: imageUrl,
        thumbnail_url: thumbnailUrl,
        role: photo.role,
        sort_order: idx,
      };
    })
  );

  return {
    images: uploaded,
    coverImageUrl: uploaded[0]?.image_url ?? null,
    coverThumbnailUrl: uploaded[0]?.thumbnail_url ?? null,
  };
}

/**
 * Revoke local `blob:` preview URLs for a list of ListingPhotoItems (call on cleanup/unmount if desired).
 */
export function revokeListingPhotoPreviews(photos: ListingPhotoItem[]): void {
  for (const p of photos) {
    if (p.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(p.previewUrl);
    }
  }
}

interface ImageUploadProps {
  /** Legacy single-image mode: current uploaded image URL */
  value?: string | null;
  /**
   * Legacy single-image mode callback (used when `photos`/`onPhotosChange` are NOT provided).
   * @param imageUrl     - Public URL of the full-size image
   * @param thumbnailUrl - Public URL of the 400px thumbnail, or null
   */
  onChange?: (imageUrl: string | null, thumbnailUrl?: string | null) => void;
  /**
   * Multi-photo deferred-upload mode: controlled array of up to `maxPhotos` photos.
   * When provided alongside `onPhotosChange`, NO images are uploaded to storage until form submit
   * via `uploadPendingListingPhotos(supabase, userId, photos)`.
   */
  photos?: ListingPhotoItem[];
  onPhotosChange?: (photos: ListingPhotoItem[]) => void;
  /** Maximum number of photos in multi-photo mode (default: 4) */
  maxPhotos?: number;
  /** Optional callback invoked when a grading slab QR (PSA/CGC/BGS/PCA/GRAAD/AP/ACE) is detected */
  onSlabQrDetected?: (qr: DetectedSlabQr) => void;
  /** When provided, shows a "Generate QR" button to use a trade QR as a listing photo */
  qrData?: QRGenerationData;
  /** Disable interactions (e.g. while parent form is submitting) */
  disabled?: boolean;
}

function createPhotoId(): string {
  return `photo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getNextDefaultRole(existing: ListingPhotoItem[]): ListingPhotoRole {
  if (existing.length === 0) return 'front';
  const hasFront = existing.some((p) => p.role === 'front');
  if (!hasFront) return 'front';
  const hasBack = existing.some((p) => p.role === 'back');
  if (!hasBack) return 'back';
  return 'detail';
}

export function ImageUpload({
  value,
  onChange,
  photos,
  onPhotosChange,
  maxPhotos = MAX_LISTING_PHOTOS,
  onSlabQrDetected,
  qrData,
  disabled = false,
}: ImageUploadProps) {
  const isMultiDeferred = Array.isArray(photos) && typeof onPhotosChange === 'function';
  const supabase = useSupabaseClient();
  const [processing, setProcessing] = useState(false);
  const [generatingQR, setGeneratingQR] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [pendingRole, setPendingRole] = useState<ListingPhotoRole | null>(null);
  const [supportsCamera, setSupportsCamera] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const singleSlotFileInputRef = useRef<HTMLInputElement>(null);

  const tCreate = useTranslations('createListing');
  const tr = useCallback(
    (key: string, fallback: string, values?: Record<string, string | number>): string => {
      try {
        const translator = tCreate as unknown as {
          has?: (k: string) => boolean;
          (k: string, v?: Record<string, string | number>): string;
        };
        if (typeof translator.has === 'function' && translator.has(key)) {
          return translator(key, values);
        }
      } catch {
        // Fallback below
      }
      return fallback;
    },
    [tCreate]
  );

  useEffect(() => {
    const hasNative = isNativeCameraAvailable();
    const hasWebCam =
      typeof navigator !== 'undefined' &&
      'mediaDevices' in navigator &&
      'getUserMedia' in navigator.mediaDevices;
    setSupportsCamera(hasNative || hasWebCam);
  }, []);

  const getRoleLabel = useCallback(
    (role: ListingPhotoRole, index: number): string => {
      if (index === 0) return tr('photoRoleCover', 'Portada');
      switch (role) {
        case 'front':
          return tr('photoRoleFront', 'Frontal');
        case 'back':
          return tr('photoRoleBack', 'Reverso');
        case 'slab_label':
          return tr('photoRoleSlab', 'Etiqueta Slab');
        default:
          return tr('photoRoleDetail', 'Detalle');
      }
    },
    [tr]
  );

  // Process a single File/Blob locally ONCE (no network upload)
  const processLocalPhoto = useCallback(
    async (
      fileOrBlob: File | Blob,
      role: ListingPhotoRole
    ): Promise<ListingPhotoItem> => {
      const fileToProcess =
        fileOrBlob instanceof File
          ? fileOrBlob
          : new File([fileOrBlob], 'photo.jpg', {
              type: fileOrBlob.type || 'image/jpeg',
            });

      const result = await processImageBeforeUpload(fileToProcess, {
        maxSizeMB: 2,
        maxWidthOrHeight: 1600,
        convertToWebP: true,
        quality: 0.85,
      });

      const thumbBlob = await generateThumbnail(result.blob).catch((err) => {
        logger.warn('Thumbnail generation failed (non-fatal):', err);
        return null;
      });

      const previewUrl = URL.createObjectURL(result.blob);
      const resolvedRole: ListingPhotoRole =
        result.detectedSlabQr && role === 'detail' ? 'slab_label' : role;

      return {
        id: createPhotoId(),
        role: resolvedRole,
        previewUrl,
        blob: result.blob,
        thumbBlob,
        ...(result.detectedSlabQr ? { detectedSlabQr: result.detectedSlabQr } : {}),
      };
    },
    []
  );

  // Legacy single-image immediate upload path (preserves SimplifiedListingForm until Wave 2)
  const uploadLegacySingleImage = useCallback(
    async (file: File | Blob, fileName?: string) => {
      if (!onChange) return;
      try {
        setProcessing(true);

        const fileToProcess =
          file instanceof File
            ? file
            : new File([file], 'upload.jpg', { type: file.type || 'image/jpeg' });

        const result = await processImageBeforeUpload(fileToProcess, {
          maxSizeMB: 2,
          maxWidthOrHeight: 1600,
          convertToWebP: true,
          quality: 0.85,
        });
        const fullBlob = result.blob;
        const fullExt = fullBlob.type === 'image/jpeg' ? 'jpg' : 'webp';

        if (result.detectedSlabQr) {
          onSlabQrDetected?.(result.detectedSlabQr);
        }

        const baseName =
          fileName?.replace(/\.(webp|jpe?g|png)$/i, '') ||
          `${Date.now()}-${Math.random().toString(36).substring(2)}`;
        const fullPath = `marketplace/${baseName}.${fullExt}`;

        const thumbnailBlob = await generateThumbnail(fullBlob).catch((err) => {
          logger.warn('Thumbnail generation failed (non-fatal):', err);
          return null;
        });
        const thumbExt = thumbnailBlob?.type === 'image/jpeg' ? 'jpg' : 'webp';
        const thumbPath = `marketplace/${baseName}-thumb.${thumbExt}`;

        const [fullUpload, thumbUpload] = await Promise.all([
          supabase.storage
            .from('sticker-images')
            .upload(fullPath, fullBlob, {
              contentType: fullBlob.type || 'image/webp',
              upsert: true,
            }),
          thumbnailBlob
            ? supabase.storage
                .from('sticker-images')
                .upload(thumbPath, thumbnailBlob, {
                  contentType: thumbnailBlob.type || 'image/webp',
                  upsert: true,
                })
            : Promise.resolve({ error: new Error('Thumbnail skipped') }),
        ]);

        if (fullUpload.error) throw fullUpload.error;

        const {
          data: { publicUrl: imageUrl },
        } = supabase.storage.from('sticker-images').getPublicUrl(fullPath);

        const thumbnailUrl =
          thumbUpload.error || !thumbnailBlob
            ? null
            : supabase.storage.from('sticker-images').getPublicUrl(thumbPath).data.publicUrl;

        onChange(imageUrl, thumbnailUrl);
        toast.success('Imagen subida con éxito');
      } catch (error) {
        if (isQRCodeError(error)) {
          toast.error(
            error instanceof Error
              ? error.message
              : 'Subida bloqueada: No se permiten códigos QR en las imágenes.'
          );
        } else {
          logger.error('Upload error:', error);
          const message =
            error instanceof Error ? error.message : 'Error al subir la imagen';
          toast.error(message);
        }
      } finally {
        setProcessing(false);
      }
    },
    [onChange, onSlabQrDetected, supabase.storage]
  );

  // Add one or more Files/Blobs in multi-photo deferred mode
  const addDeferredPhotos = useCallback(
    async (inputs: Array<File | Blob>, preferredRole?: ListingPhotoRole | null) => {
      if (!isMultiDeferred || !photos || !onPhotosChange) return;

      const remaining = Math.max(0, maxPhotos - photos.length);
      if (remaining === 0) {
        toast.error(
          tr('maxPhotosReached', `Máximo ${maxPhotos} fotos por anuncio`, {
            max: maxPhotos,
          })
        );
        return;
      }

      const validInputs: Array<File | Blob> = [];
      for (const item of inputs.slice(0, remaining)) {
        if (item instanceof File) {
          if (!item.type.startsWith('image/')) {
            toast.error('Por favor selecciona un archivo de imagen');
            continue;
          }
          if (item.size > MAX_RAW_IMAGE_BYTES) {
            toast.error(
              tr(
                'imageTooLarge15MB',
                `La imagen debe ser menor a ${MAX_RAW_IMAGE_SIZE_MB}MB`
              )
            );
            continue;
          }
        }
        validInputs.push(item);
      }

      if (inputs.length > remaining) {
        toast.info(
          tr('photosTrimmedToMax', `Solo se han añadido hasta ${maxPhotos} fotos`, {
            max: maxPhotos,
          })
        );
      }

      if (validInputs.length === 0) return;

      setProcessing(true);
      try {
        const nextList = [...photos];
        let detectedQrToNotify: DetectedSlabQr | null = null;

        for (let i = 0; i < validInputs.length; i++) {
          const item = validInputs[i];
          const assignedRole =
            i === 0 && preferredRole ? preferredRole : getNextDefaultRole(nextList);

          try {
            const processedItem = await processLocalPhoto(item, assignedRole);
            nextList.push(processedItem);
            if (processedItem.detectedSlabQr && !detectedQrToNotify) {
              detectedQrToNotify = processedItem.detectedSlabQr;
            }
          } catch (error) {
            if (isQRCodeError(error)) {
              toast.error(
                error instanceof Error
                  ? error.message
                  : 'Subida bloqueada: No se permiten códigos QR en las imágenes.'
              );
            } else {
              logger.error('Image processing error:', error);
              toast.error(
                error instanceof Error
                  ? error.message
                  : 'Error al procesar la imagen'
              );
            }
          }
        }

        if (nextList.length !== photos.length) {
          onPhotosChange(nextList);
          void triggerHapticImpact('LIGHT');

          if (detectedQrToNotify) {
            onSlabQrDetected?.(detectedQrToNotify);
            toast.success(
              tr(
                'slabQrDetected',
                `Slab ${detectedQrToNotify.grader}${detectedQrToNotify.certNumber ? ` #${detectedQrToNotify.certNumber}` : ''} detectado`,
                {
                  grader: detectedQrToNotify.grader,
                  cert: detectedQrToNotify.certNumber
                    ? ` #${detectedQrToNotify.certNumber}`
                    : '',
                }
              )
            );
          }
        }
      } finally {
        setProcessing(false);
        setPendingRole(null);
      }
    },
    [isMultiDeferred, photos, onPhotosChange, maxPhotos, processLocalPhoto, onSlabQrDetected, tr]
  );

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    // Reset input value so picking the same file again triggers onChange
    event.target.value = '';

    if (isMultiDeferred) {
      await addDeferredPhotos(files, pendingRole);
      return;
    }

    const file = files[0];
    if (!file.type.startsWith('image/')) {
      toast.error('Por favor selecciona un archivo de imagen');
      return;
    }

    if (file.size > MAX_RAW_IMAGE_BYTES) {
      toast.error(
        tr(
          'imageTooLarge15MB',
          `La imagen debe ser menor a ${MAX_RAW_IMAGE_SIZE_MB}MB`
        )
      );
      return;
    }

    await uploadLegacySingleImage(file);
  };

  const handleCameraCapture = async (blob: Blob, fileName: string) => {
    if (isMultiDeferred) {
      await addDeferredPhotos([blob], pendingRole);
      return;
    }
    await uploadLegacySingleImage(blob, fileName);
  };

  /**
   * Generate a trade-match QR code on an offscreen canvas.
   * In multi-photo deferred mode, keeps the blob locally until submit (no orphan upload!).
   * In legacy single-image mode, uploads as before.
   */
  const handleGenerateQR = useCallback(async () => {
    if (!qrData) return;
    setGeneratingQR(true);
    try {
      const qrUrl = `${siteConfig.url}/match/${qrData.userId}/${qrData.copyId}?name=${encodeURIComponent(qrData.nickname)}&album=${encodeURIComponent(qrData.copyTitle)}`;

      const canvas = document.createElement('canvas');
      await QRCode.toCanvas(canvas, qrUrl, {
        width: 512,
        margin: 3,
        color: { dark: '#0f172a', light: '#ffffff' },
        errorCorrectionLevel: 'M',
      });

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to create QR blob'))),
          'image/png',
          1
        );
      });

      const fileName = `qr-${Date.now()}-${Math.random().toString(36).substring(2)}`;
      if (isMultiDeferred) {
        await addDeferredPhotos([blob], pendingRole);
      } else {
        await uploadLegacySingleImage(blob, fileName);
      }

      // Analytics: track QR image generation (fire-and-forget)
      track('listing_qr_image_generated', {
        copy_id: String(qrData.copyId),
        copy_title: qrData.copyTitle,
      });
      const supabaseClient = createClient();
      supabaseClient
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .from('analytics_events' as any)
        .insert({
          event_name: 'listing_qr_image_generated',
          user_id: qrData.userId,
          metadata: { copy_id: qrData.copyId, copy_title: qrData.copyTitle },
        })
        .then(() => {});
    } catch (err) {
      logger.error('QR generation failed:', err);
      toast.error(tCreate('qrGenerateError'));
    } finally {
      setGeneratingQR(false);
    }
  }, [qrData, isMultiDeferred, addDeferredPhotos, pendingRole, uploadLegacySingleImage, tCreate]);

  // Multi-photo manipulation helpers
  const handleRemoveMultiPhoto = (photoId: string) => {
    if (!isMultiDeferred || !photos || !onPhotosChange) return;
    const target = photos.find((p) => p.id === photoId);
    if (target?.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(target.previewUrl);
    }
    const next = photos.filter((p) => p.id !== photoId);
    // Ensure index 0 has role 'front' if remaining photos exist and none is 'front'
    if (next.length > 0 && next[0].role !== 'front' && !next.some((p) => p.role === 'front')) {
      next[0] = { ...next[0], role: 'front' };
    }
    onPhotosChange(next);
  };

  const handleSetCover = (photoId: string) => {
    if (!isMultiDeferred || !photos || !onPhotosChange) return;
    const idx = photos.findIndex((p) => p.id === photoId);
    if (idx <= 0) return;

    const next = [...photos];
    const [selected] = next.splice(idx, 1);
    const prevCover = next[0];

    // Swap front role cleanly
    const demotedRole: ListingPhotoRole =
      prevCover.role === 'front'
        ? selected.role === 'back'
          ? 'back'
          : 'detail'
        : prevCover.role;

    next[0] = { ...prevCover, role: demotedRole };
    next.unshift({ ...selected, role: 'front' });
    onPhotosChange(next);
    void triggerHapticImpact('LIGHT');
  };

  const handleCycleRole = (photoId: string) => {
    if (!isMultiDeferred || !photos || !onPhotosChange) return;
    const idx = photos.findIndex((p) => p.id === photoId);
    if (idx <= 0) return; // Index 0 is always Cover / Portada

    const cycle: ListingPhotoRole[] = ['back', 'detail', 'slab_label'];
    const current = photos[idx].role;
    const nextRole = cycle[(cycle.indexOf(current) + 1) % cycle.length];

    const next = photos.map((p, i) => (i === idx ? { ...p, role: nextRole } : p));
    onPhotosChange(next);
  };

  const triggerSlotFilePick = (role: ListingPhotoRole) => {
    setPendingRole(role);
    singleSlotFileInputRef.current?.click();
  };

  const triggerSlotCamera = (role: ListingPhotoRole) => {
    setPendingRole(role);
    setCameraOpen(true);
  };

  const handleLegacyRemove = () => {
    onChange?.(null, null);
  };

  const isDisabled = disabled || processing || generatingQR;

  // =========================================================================
  // MULTI-PHOTO DEFERRED UPLOAD UI (up to 4 photos: Portada, Reverso, Detalles)
  // =========================================================================
  if (isMultiDeferred) {
    const currentPhotos = photos ?? [];
    const hasFrontAndBack =
      currentPhotos.length >= 2 &&
      currentPhotos.some((p) => p.role === 'back');
    const canAddMore = currentPhotos.length < maxPhotos;
    const emptySlotCount = Math.max(0, maxPhotos - currentPhotos.length);

    // Determine suggested empty slot labels based on which roles aren't filled yet
    const hasBackPhoto = currentPhotos.some((p) => p.role === 'back');
    const emptySlots: Array<{ role: ListingPhotoRole; label: string }> = [];
    for (let i = 0; i < emptySlotCount; i++) {
      if (currentPhotos.length === 0 && i === 0) {
        emptySlots.push({
          role: 'front',
          label: tr('photoSlotFront', 'Portada'),
        });
      } else if (!hasBackPhoto && !emptySlots.some((s) => s.role === 'back')) {
        emptySlots.push({
          role: 'back',
          label: tr('photoSlotBack', 'Reverso'),
        });
      } else {
        const detailIdx =
          currentPhotos.filter((p) => p.role === 'detail' || p.role === 'slab_label').length +
          emptySlots.filter((s) => s.role === 'detail').length +
          1;
        emptySlots.push({
          role: 'detail',
          label: tr(`photoSlotDetail${detailIdx}`, `Detalle ${detailIdx}`),
        });
      }
    }

    return (
      <>
        <div className="space-y-3">
          {/* Hidden shared file inputs */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleFileSelect}
            disabled={isDisabled}
            className="hidden"
          />
          <input
            ref={singleSlotFileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileSelect}
            disabled={isDisabled}
            className="hidden"
          />

          {currentPhotos.length === 0 ? (
            <ModernCard className="border-2 border-dashed border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900/60">
              <ModernCardContent className="p-6 sm:p-8">
                <div className="flex flex-col items-center justify-center space-y-4">
                  <div
                    className="w-16 h-16 rounded-2xl bg-gold/15 border-2 border-black dark:border-gold/70 flex items-center justify-center shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] dark:shadow-none"
                    aria-hidden="true"
                  >
                    <ImageIcon className="h-8 w-8 text-gray-900 dark:text-gold" />
                  </div>
                  <div className="text-center max-w-sm">
                    <p className="text-gray-900 dark:text-white font-black text-base mb-1">
                      {tr('multiPhotoTitle', `Añadir Fotos (hasta ${maxPhotos})`, {
                        max: maxPhotos,
                      })}
                    </p>
                    <p className="text-gray-600 dark:text-gray-400 text-sm mb-4">
                      {tr(
                        'multiPhotoSubtitle',
                        'Añade portada, reverso y detalles para generar más confianza.'
                      )}
                    </p>
                    <div className="flex gap-2 justify-center flex-wrap">
                      <Button
                        type="button"
                        onClick={() => {
                          setPendingRole(null);
                          fileInputRef.current?.click();
                        }}
                        disabled={isDisabled}
                        className="bg-gold text-black hover:bg-gold-light font-black border-2 border-black"
                      >
                        {processing ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            {tr('processingPhoto', 'Procesando...')}
                          </>
                        ) : (
                          <>
                            <Upload className="h-4 w-4 mr-2" aria-hidden="true" />
                            {tr('choosePhotos', 'Elegir fotos')}
                          </>
                        )}
                      </Button>

                      {supportsCamera && (
                        <Button
                          type="button"
                          onClick={() => {
                            setPendingRole('front');
                            setCameraOpen(true);
                          }}
                          disabled={isDisabled}
                          variant="outline"
                          className="border-2 border-black dark:border-gold text-gray-900 dark:text-gold hover:bg-gold hover:text-black font-bold"
                        >
                          <Camera className="h-4 w-4 mr-2" />
                          {tr('cameraButton', 'Cámara')}
                        </Button>
                      )}

                      {qrData && (
                        <Button
                          type="button"
                          onClick={handleGenerateQR}
                          disabled={isDisabled}
                          variant="outline"
                          className="border-2 border-blue-500 text-blue-600 dark:text-blue-400 hover:bg-blue-500 hover:text-white font-bold"
                        >
                          {generatingQR ? (
                            <>
                              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                              {tCreate('qrGenerating')}
                            </>
                          ) : (
                            <>
                              <QrCode className="h-4 w-4 mr-2" />
                              QR
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                    <p className="text-gray-500 dark:text-gray-400 text-xs mt-3">
                      {qrData
                        ? `${tCreate('imageHintWithQR')} · máx. ${MAX_RAW_IMAGE_SIZE_MB}MB`
                        : tr(
                            'imageHint15MB',
                            `JPG, PNG o WebP (máx. ${MAX_RAW_IMAGE_SIZE_MB}MB · hasta ${maxPhotos} fotos)`
                          )}
                    </p>
                  </div>
                </div>
              </ModernCardContent>
            </ModernCard>
          ) : (
            <ModernCard className="border-2 border-black/15 dark:border-gray-700 bg-white dark:bg-gray-900/60">
              <ModernCardContent className="p-4 space-y-3">
                {/* Status & quick-action header */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-black bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white border border-gray-300 dark:border-gray-600">
                      {currentPhotos.length}/{maxPhotos}{' '}
                      {tr('photosCountLabel', 'fotos')}
                    </span>

                    {hasFrontAndBack && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 border border-emerald-400/70">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {tr('frontAndBackBadge', 'Frontal + Reverso')}
                      </span>
                    )}

                    {processing && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        {tr('processingPhoto', 'Procesando...')}
                      </span>
                    )}
                  </div>

                  {canAddMore && (
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setPendingRole(null);
                          fileInputRef.current?.click();
                        }}
                        disabled={isDisabled}
                        className="h-8 bg-gold text-black hover:bg-gold-light font-bold border border-black text-xs px-2.5"
                      >
                        <Plus className="h-3.5 w-3.5 mr-1" />
                        {tr('addPhoto', 'Añadir')}
                      </Button>
                      {supportsCamera && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setPendingRole(getNextDefaultRole(currentPhotos));
                            setCameraOpen(true);
                          }}
                          disabled={isDisabled}
                          className="h-8 border border-black dark:border-gold text-gray-900 dark:text-gold hover:bg-gold hover:text-black font-bold text-xs px-2.5"
                        >
                          <Camera className="h-3.5 w-3.5 mr-1" />
                          {tr('cameraButton', 'Cámara')}
                        </Button>
                      )}
                      {qrData && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={handleGenerateQR}
                          disabled={isDisabled}
                          className="h-8 border border-blue-500 text-blue-600 dark:text-blue-400 hover:bg-blue-500 hover:text-white font-bold text-xs px-2"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  )}
                </div>

                {/* 4-Slot Photo Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {currentPhotos.map((photo, index) => {
                    const isCover = index === 0;
                    const roleLabel = getRoleLabel(photo.role, index);

                    return (
                      <div
                        key={photo.id}
                        className={cn(
                          'group relative aspect-square rounded-xl overflow-hidden bg-gray-50 dark:bg-gray-800 flex items-center justify-center transition-all',
                          isCover
                            ? 'border-2 border-gold ring-2 ring-gold/40 shadow-sm'
                            : 'border-2 border-gray-200 dark:border-gray-700'
                        )}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photo.previewUrl}
                          alt={`${roleLabel} ${index + 1}`}
                          className="w-full h-full object-contain"
                        />

                        {/* Top-left role badge (clickable on non-cover slots to switch Reverso/Detalle/Slab) */}
                        {isCover ? (
                          <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-gold text-black border border-black shadow-sm">
                            <Star className="h-2.5 w-2.5 fill-black" />
                            {roleLabel}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleCycleRole(photo.id)}
                            disabled={isDisabled}
                            title={tr('tapToChangeRole', 'Toca para cambiar etiqueta')}
                            className="absolute top-1.5 left-1.5 inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-black/75 text-white hover:bg-black transition-colors"
                          >
                            {roleLabel}
                          </button>
                        )}

                        {/* Top-right remove button */}
                        <button
                          type="button"
                          onClick={() => handleRemoveMultiPhoto(photo.id)}
                          disabled={isDisabled}
                          aria-label={tr('removePhoto', 'Eliminar foto')}
                          className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-red-600/90 hover:bg-red-600 text-white flex items-center justify-center shadow-sm transition-colors disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>

                        {/* Slab QR detection badge */}
                        {photo.detectedSlabQr && (
                          <span
                            className="absolute bottom-8 left-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-600/90 text-white text-[10px] font-black shadow-sm"
                            title={photo.detectedSlabQr.url}
                          >
                            <ShieldCheck className="h-3 w-3" />
                            {photo.detectedSlabQr.grader}
                            {photo.detectedSlabQr.certNumber
                              ? ` #${photo.detectedSlabQr.certNumber.slice(0, 8)}`
                              : ''}
                          </span>
                        )}

                        {/* Bottom action strip for non-cover photos: set as cover */}
                        {!isCover && (
                          <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/70 via-black/40 to-transparent flex justify-center">
                            <button
                              type="button"
                              onClick={() => handleSetCover(photo.id)}
                              disabled={isDisabled}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/95 dark:bg-gray-900/95 text-gray-900 dark:text-white hover:bg-gold hover:text-black text-[10px] font-bold shadow-sm transition-colors"
                            >
                              <Star className="h-2.5 w-2.5" />
                              {tr('makeCover', 'Hacer portada')}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Guided empty slots (Reverso, Detalle 1, Detalle 2) */}
                  {emptySlots.map((slot, slotIdx) => (
                    <div
                      key={`empty-${slot.role}-${slotIdx}`}
                      className="aspect-square rounded-xl border-2 border-dashed border-gray-300 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800/40 flex flex-col items-center justify-center p-2 text-center gap-2 hover:border-gold transition-colors"
                    >
                      <span className="text-[11px] font-bold text-gray-600 dark:text-gray-300 leading-tight">
                        {slot.label}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => triggerSlotFilePick(slot.role)}
                          disabled={isDisabled}
                          aria-label={`${tr('choosePhotos', 'Elegir')} ${slot.label}`}
                          className="inline-flex items-center justify-center h-8 w-8 rounded-lg bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:border-black hover:bg-gold hover:text-black transition-colors disabled:opacity-50"
                        >
                          <Upload className="h-3.5 w-3.5" />
                        </button>
                        {supportsCamera && (
                          <button
                            type="button"
                            onClick={() => triggerSlotCamera(slot.role)}
                            disabled={isDisabled}
                            aria-label={`${tr('cameraButton', 'Cámara')} ${slot.label}`}
                            className="inline-flex items-center justify-center h-8 w-8 rounded-lg bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:border-black hover:bg-gold hover:text-black transition-colors disabled:opacity-50"
                          >
                            <Camera className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  {tr(
                    'multiPhotoFooterHint',
                    `JPG, PNG o WebP (máx. ${MAX_RAW_IMAGE_SIZE_MB}MB). Toca la etiqueta de una foto secundaria para cambiar entre Reverso, Detalle o Slab.`
                  )}
                </p>
              </ModernCardContent>
            </ModernCard>
          )}
        </div>

        <CameraCaptureModal
          open={cameraOpen}
          onClose={() => {
            setCameraOpen(false);
            setPendingRole(null);
          }}
          onCapture={handleCameraCapture}
          skipProcessing
        />
      </>
    );
  }

  // =========================================================================
  // BACKWARD-COMPATIBLE SINGLE-IMAGE MODE (when `photos`/`onPhotosChange` omitted)
  // =========================================================================
  return (
    <>
      <div className="space-y-4">
        {value ? (
          <div className="relative">
            <ModernCard className="bg-white dark:bg-gray-800">
              <ModernCardContent className="p-0">
                <div className="relative min-h-[300px] flex items-center justify-center bg-gray-50 dark:bg-gray-900 rounded-lg overflow-hidden">
                  <Image
                    src={value}
                    alt="Vista previa del anuncio"
                    fill
                    sizes="(max-width: 768px) 100vw, 600px"
                    className="object-contain"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    className="absolute top-2 right-2"
                    onClick={handleLegacyRemove}
                    aria-label="Eliminar imagen"
                    disabled={isDisabled}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </ModernCardContent>
            </ModernCard>
          </div>
        ) : (
          <ModernCard>
            <ModernCardContent className="p-8">
              <div className="flex flex-col items-center justify-center space-y-4">
                <div
                  className="w-16 h-16 rounded-full bg-gray-50 dark:bg-gray-800 border-2 border-black dark:border-gold flex items-center justify-center"
                  aria-hidden="true"
                >
                  <ImageIcon className="h-8 w-8 text-gray-600 dark:text-gold" />
                </div>
                <div className="text-center">
                  <p className="text-gray-900 dark:text-white font-bold mb-2">
                    Añadir Imagen
                  </p>
                  <p className="text-gray-600 dark:text-gray-400 text-sm mb-4">
                    Sube una foto de tu cromo para mayor visibilidad
                  </p>
                  <div className="flex gap-2 justify-center flex-wrap">
                    <div className="relative">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileSelect}
                        disabled={isDisabled}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                      />
                      <Button
                        type="button"
                        aria-label={processing ? 'Subiendo imagen' : 'Elegir imagen'}
                        disabled={isDisabled}
                        className="bg-gold text-black hover:bg-gold-light font-bold border-2 border-black"
                      >
                        {processing ? (
                          <>
                            <div className="animate-spin h-4 w-4 border-2 border-black border-r-transparent rounded-full mr-2" />
                            Subiendo...
                          </>
                        ) : (
                          <>
                            <Upload className="h-4 w-4 mr-2" aria-hidden="true" />
                            Elegir
                          </>
                        )}
                      </Button>
                    </div>
                    {supportsCamera && (
                      <Button
                        type="button"
                        onClick={() => setCameraOpen(true)}
                        disabled={isDisabled}
                        variant="outline"
                        className="border-2 border-gold text-gold hover:bg-gold hover:text-black font-bold"
                      >
                        <Camera className="h-4 w-4 mr-2" />
                        Cámara
                      </Button>
                    )}
                    {qrData && (
                      <Button
                        type="button"
                        onClick={handleGenerateQR}
                        disabled={isDisabled}
                        variant="outline"
                        className="border-2 border-blue-500 text-blue-600 hover:bg-blue-500 hover:text-white font-bold"
                      >
                        {generatingQR ? (
                          <>
                            <div className="animate-spin h-4 w-4 border-2 border-blue-500 border-r-transparent rounded-full mr-2" />
                            {tCreate('qrGenerating')}
                          </>
                        ) : (
                          <>
                            <QrCode className="h-4 w-4 mr-2" />
                            QR
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                  <p className="text-gray-500 dark:text-gray-400 text-xs mt-2">
                    {qrData
                      ? `${tCreate('imageHintWithQR')} (máx. ${MAX_RAW_IMAGE_SIZE_MB}MB)`
                      : `JPG, PNG o WebP (máx. ${MAX_RAW_IMAGE_SIZE_MB}MB)`}
                  </p>
                </div>
              </div>
            </ModernCardContent>
          </ModernCard>
        )}
      </div>

      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={handleCameraCapture}
        skipProcessing
      />
    </>
  );
}
