'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { VisuallyHidden } from '@radix-ui/react-visually-hidden';
import { Button } from '@/components/ui/button';
import { Camera, X, RotateCcw, Loader2 } from 'lucide-react';
import { toast } from '@/lib/toast';
import {
  processImageBeforeUpload,
  isQRCodeError,
} from '@/lib/images/processImageBeforeUpload';
import {
  isNativeCameraAvailable,
  captureNativePhotoDetailed,
  triggerHapticImpact,
} from '@/lib/nativeCamera';
import { logger } from '@/lib/logger';

interface CameraCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onCapture: (blob: Blob, fileName: string) => void;
  /**
   * When true, skips `processImageBeforeUpload` inside CameraCaptureModal and delivers the
   * raw captured Blob to `onCapture` (so callers like `ImageUpload` process & QR-scan ONCE).
   * Defaults to `false` to preserve compatibility with `TemplateBasicInfoForm.tsx`.
   */
  skipProcessing?: boolean;
}

interface CapturedFrame {
  blob: Blob;
  previewUrl: string;
}

export function CameraCaptureModal({
  open,
  onClose,
  onCapture,
  skipProcessing = false,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeAttemptedRef = useRef(false);

  const [captured, setCaptured] = useState<CapturedFrame | null>(null);
  const [processing, setProcessing] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [useWebViewFallback, setUseWebViewFallback] = useState(false);
  const [nativeActive, setNativeActive] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const clearCaptured = useCallback(() => {
    setCaptured((prev) => {
      if (prev?.previewUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(prev.previewUrl);
      }
      return null;
    });
  }, []);

  // Process a raw Blob (if skipProcessing is false) and hand it off to onCapture
  const deliverCapturedBlob = useCallback(
    async (rawBlob: Blob, rawFileName: string): Promise<boolean> => {
      if (rawBlob.size === 0) {
        toast.error('La imagen capturada está vacía. Intenta repetir la foto.');
        return false;
      }

      if (skipProcessing) {
        onCapture(rawBlob, rawFileName);
        onClose();
        return true;
      }

      setProcessing(true);
      try {
        const file = new File([rawBlob], rawFileName, {
          type: rawBlob.type || 'image/jpeg',
        });

        const result = await processImageBeforeUpload(file, {
          maxSizeMB: 2,
          maxWidthOrHeight: 1600,
          convertToWebP: true,
          quality: 0.85,
        });

        const ext = result.blob.type === 'image/jpeg' ? 'jpg' : 'webp';
        const fileName = `photo-${Date.now()}.${ext}`;
        onCapture(result.blob, fileName);
        onClose();
        return true;
      } catch (error) {
        logger.info('Processing error:', error);
        if (isQRCodeError(error)) {
          toast.error(
            error instanceof Error
              ? error.message
              : 'Subida bloqueada: No se permiten códigos QR en las imágenes.'
          );
        } else {
          toast.error('Error al procesar la foto');
        }
        return false;
      } finally {
        setProcessing(false);
      }
    },
    [skipProcessing, onCapture, onClose]
  );

  // Reset modal state when closed
  useEffect(() => {
    if (!open) {
      stopStream();
      clearCaptured();
      setPermissionDenied(false);
      setUseWebViewFallback(false);
      setNativeActive(false);
      setProcessing(false);
      nativeAttemptedRef.current = false;
    }
  }, [open, stopStream, clearCaptured]);

  // Ensure tracks and object URLs are always cleaned up on unmount
  useEffect(() => {
    return () => {
      stopStream();
    };
  }, [stopStream]);

  // Native Android/iOS camera path via Capacitor bridge (HDR, autofocus, flash)
  useEffect(() => {
    if (!open || useWebViewFallback) return;
    if (!isNativeCameraAvailable()) return;
    if (nativeAttemptedRef.current) return;

    nativeAttemptedRef.current = true;
    let cancelled = false;

    void (async () => {
      setNativeActive(true);
      const outcome = await captureNativePhotoDetailed();
      if (cancelled) return;

      if (outcome.status === 'captured') {
        void triggerHapticImpact('LIGHT');
        const delivered = await deliverCapturedBlob(
          outcome.photo.blob,
          outcome.photo.fileName
        );
        if (!cancelled) {
          setNativeActive(false);
          if (!delivered) {
            onClose();
          }
        }
        return;
      }

      setNativeActive(false);
      if (outcome.status === 'cancelled') {
        onClose();
        return;
      }

      // Native plugin unavailable or unexpected error: fall back smoothly to WebView camera
      setUseWebViewFallback(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [open, useWebViewFallback, deliverCapturedBlob, onClose]);

  // Web/PWA (or native fallback) getUserMedia camera stream
  const shouldUseWebView =
    open && (!isNativeCameraAvailable() || useWebViewFallback);

  useEffect(() => {
    if (!shouldUseWebView) return;
    if (captured) return; // Pause acquiring new stream while reviewing captured photo

    let isMounted = true;

    async function startCamera() {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        if (isMounted) {
          setPermissionDenied(true);
          toast.error('No se encontró ninguna cámara disponible en este dispositivo.');
        }
        return;
      }

      try {
        let mediaStream: MediaStream;
        try {
          // Upgraded HD rear-camera request for sharp card text & corners
          mediaStream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: 'environment',
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            },
            audio: false,
          });
        } catch (constraintErr) {
          const name =
            constraintErr instanceof DOMException ? constraintErr.name : '';
          if (name === 'OverconstrainedError') {
            mediaStream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: 'environment' },
              audio: false,
            });
          } else {
            throw constraintErr;
          }
        }

        if (!isMounted) {
          mediaStream.getTracks().forEach((track) => track.stop());
          return;
        }

        stopStream();
        streamRef.current = mediaStream;
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
        }
      } catch (error) {
        const errorName = error instanceof DOMException ? error.name : '';
        const isPermissionError =
          errorName === 'NotAllowedError' || errorName === 'NotFoundError';
        const isDeviceBlockedError =
          errorName === 'NotReadableError' ||
          errorName === 'OverconstrainedError';

        if (isPermissionError) {
          logger.info(`Camera permission denied or no camera found (${errorName})`);
        } else if (isDeviceBlockedError) {
          logger.warn(`Camera is blocked or in use by another app (${errorName})`);
        } else {
          logger.error('Unexpected camera error:', error);
        }

        if (isMounted) {
          setPermissionDenied(true);
          if (errorName === 'NotReadableError') {
            toast.error(
              'La cámara está siendo usada por otra aplicación. Por favor, ciérrala e inténtalo de nuevo.'
            );
          } else if (errorName === 'NotAllowedError') {
            toast.error(
              'Permiso denegado para usar la cámara. Verifica la configuración de tu navegador.'
            );
          } else if (errorName === 'NotFoundError') {
            toast.error('No se encontró ninguna cámara en este dispositivo.');
          } else {
            toast.error('No se pudo acceder a la cámara. Verifica los permisos.');
          }
        }
      }
    }

    void startCamera();

    return () => {
      isMounted = false;
      stopStream();
    };
  }, [shouldUseWebView, captured, stopStream]);

  // Capture photo frame from live WebView video stream
  const handleCapture = () => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');

    if (!context) return;

    if (video.videoWidth === 0 || video.videoHeight === 0) {
      toast.error('La cámara aún no está lista. Espera un momento.');
      return;
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob || blob.size === 0) {
          toast.error('La imagen capturada está vacía. Intenta repetir la foto.');
          return;
        }
        void triggerHapticImpact('LIGHT');
        const previewUrl = URL.createObjectURL(blob);
        stopStream();
        setCaptured({ blob, previewUrl });
      },
      'image/jpeg',
      0.92
    );
  };

  // Retake photo
  const handleRetake = () => {
    clearCaptured();
  };

  // Confirm captured WebView photo
  const handleConfirm = async () => {
    if (!captured) return;
    const delivered = await deliverCapturedBlob(
      captured.blob,
      `photo-${Date.now()}.jpg`
    );
    if (!delivered) {
      clearCaptured();
    }
  };

  // While native Android/iOS camera UI is open, avoid flashing a WebView modal underneath
  if (!open) return null;

  if (nativeActive && !useWebViewFallback) {
    if (!processing) return null;
    return (
      <Dialog open={open} onOpenChange={onClose}>
        <DialogContent
          className="max-w-xs p-6 bg-white dark:bg-gray-900 border-2 border-black dark:border-gray-700"
          aria-describedby={undefined}
        >
          <VisuallyHidden>
            <DialogTitle>Procesando foto</DialogTitle>
          </VisuallyHidden>
          <div className="flex flex-col items-center gap-3 py-2 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-gold" />
            <p className="text-sm font-bold text-gray-900 dark:text-white">
              Procesando foto...
            </p>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent
        className="max-w-2xl p-0 overflow-hidden border-2 border-black dark:border-gray-700"
        aria-describedby={undefined}
      >
        <VisuallyHidden>
          <DialogTitle>Capturar foto con cámara</DialogTitle>
        </VisuallyHidden>
        <div className="relative bg-black">
          {permissionDenied ? (
            <div className="p-8 text-center bg-white dark:bg-gray-800">
              <Camera className="h-16 w-16 text-gray-500 mx-auto mb-4" />
              <h3 className="text-gray-900 dark:text-white font-bold text-lg mb-2">
                Permiso de cámara denegado
              </h3>
              <p className="text-gray-600 dark:text-gray-400 mb-4">
                Para usar la cámara, habilita los permisos en la configuración de tu
                navegador.
              </p>
              <Button onClick={onClose} className="bg-gold text-black hover:bg-gold-light font-bold border-2 border-black">
                Cerrar
              </Button>
            </div>
          ) : captured ? (
            // Preview captured image
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={captured.previewUrl}
                alt="Captura"
                className="w-full h-auto max-h-[520px] object-contain bg-black"
              />
              <div className="flex gap-3 p-4 bg-white dark:bg-gray-900 border-t-2 border-black dark:border-gray-700">
                <Button
                  type="button"
                  onClick={handleRetake}
                  variant="outline"
                  className="flex-1 border-2 border-black dark:border-gray-600 font-bold"
                  disabled={processing}
                >
                  <RotateCcw className="h-4 w-4 mr-2" />
                  Repetir
                </Button>
                <Button
                  type="button"
                  onClick={handleConfirm}
                  className="flex-1 bg-gold text-black hover:bg-yellow-400 font-black border-2 border-black"
                  disabled={processing}
                >
                  {processing ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Procesando...
                    </>
                  ) : (
                    'Usar foto'
                  )}
                </Button>
              </div>
            </div>
          ) : (
            // Live WebView camera view
            <div>
              <div className="relative">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-auto max-h-[520px] object-contain bg-black"
                />
                {/* Subtle card framing corner guides */}
                <div
                  className="pointer-events-none absolute inset-6 sm:inset-10"
                  aria-hidden="true"
                >
                  <div className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-gold/80 rounded-tl" />
                  <div className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-gold/80 rounded-tr" />
                  <div className="absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-gold/80 rounded-bl" />
                  <div className="absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-gold/80 rounded-br" />
                </div>
              </div>
              <canvas ref={canvasRef} className="hidden" />
              <div className="flex gap-3 p-4 bg-white dark:bg-gray-900 border-t-2 border-black dark:border-gray-700">
                <Button
                  type="button"
                  onClick={onClose}
                  variant="outline"
                  className="flex-1 border-2 border-black dark:border-gray-600 font-bold"
                >
                  <X className="h-4 w-4 mr-2" />
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={handleCapture}
                  className="flex-1 bg-gold text-black hover:bg-yellow-400 font-black border-2 border-black"
                >
                  <Camera className="h-4 w-4 mr-2" />
                  Capturar
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
