'use client';

import {
  useState,
  useRef,
  useEffect,
  useCallback,
  DragEvent,
  ChangeEvent,
  MouseEvent as ReactMouseEvent,
} from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useAdminAffiliates } from '@/hooks/admin/useAdminAffiliates';
import { logger } from '@/lib/logger';
import {
  AFFILIATE_WORLDS,
  AFFILIATE_WORLD_META,
  DEFAULT_IMAGE_CONFIG,
  type AffiliateLink,
  type AffiliateWorld,
  type ImageConfig,
  type ImageViewConfig,
} from '@/types/affiliates';
import { hasVisibleRating } from '@/lib/marketplace/affiliates';
import { toast } from 'sonner';
import {
  Star,
  Upload,
  Loader2,
  Image as ImageIcon,
  Smartphone,
  Monitor,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Globe,
} from 'lucide-react';

interface AffiliateEditModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  affiliate: AffiliateLink | null;
  placement: 'banner' | 'card_1' | 'card_2' | 'email' | 'interstitial';
  defaultWorld?: AffiliateWorld;
  onSaved: () => void;
}

export function AffiliateEditModal({
  open,
  onOpenChange,
  affiliate,
  placement,
  defaultWorld = 'all',
  onSaved,
}: AffiliateEditModalProps) {
  const { uploadImage, upsertAffiliate } = useAdminAffiliates();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Form State
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [ctaText, setCtaText] = useState('');
  const [world, setWorld] = useState<AffiliateWorld>(defaultWorld);
  const [showRating, setShowRating] = useState(false);
  const [rating, setRating] = useState(4.8);
  const [url, setUrl] = useState('');
  const [active, setActive] = useState(true);
  const [imageUrl, setImageUrl] = useState('');
  const [imageConfig, setImageConfig] = useState<ImageConfig>(DEFAULT_IMAGE_CONFIG);

  const defaultCtaPlaceholder =
    placement === 'card_1' || placement === 'card_2'
      ? 'Visitar tienda'
      : placement === 'banner'
        ? 'Ver oferta'
        : placement === 'interstitial'
          ? 'Ver oferta'
          : 'Ver oferta';

  // UI State
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Drag state for image positioning
  const [draggingView, setDraggingView] = useState<'mobile' | 'desktop' | null>(null);
  const dragStartRef = useRef<{
    x: number;
    y: number;
    startX: number;
    startY: number;
  } | null>(null);

  useEffect(() => {
    if (open) {
      if (affiliate) {
        const existingHasRating = hasVisibleRating(affiliate.rating);
        setTitle(affiliate.title || '');
        setSubtitle(affiliate.subtitle || '');
        setCtaText(affiliate.cta_text || '');
        setWorld((affiliate.world || 'all') as AffiliateWorld);
        setShowRating(existingHasRating);
        setRating(existingHasRating ? affiliate.rating! : 4.8);
        setUrl(affiliate.destination_url || '');
        setActive(affiliate.is_active ?? true);
        setImageUrl(affiliate.image_url || '');
        setImageConfig({
          mobile: {
            scale: affiliate.image_config?.mobile?.scale ?? 1,
            x: affiliate.image_config?.mobile?.x ?? 0,
            y: affiliate.image_config?.mobile?.y ?? 0,
          },
          desktop: {
            scale: affiliate.image_config?.desktop?.scale ?? 1,
            x: affiliate.image_config?.desktop?.x ?? 0,
            y: affiliate.image_config?.desktop?.y ?? 0,
          },
        });
      } else {
        setTitle('');
        setSubtitle('');
        setCtaText('');
        setWorld(defaultWorld);
        setShowRating(false);
        setRating(4.8);
        setUrl('');
        setActive(placement !== 'email');
        setImageUrl('');
        setImageConfig(DEFAULT_IMAGE_CONFIG);
      }
    }
  }, [open, affiliate, placement, defaultWorld]);

  // ─── Image config helpers ────────────────────────────
  const updateViewConfig = useCallback(
    (view: 'mobile' | 'desktop', partial: Partial<ImageViewConfig>) => {
      setImageConfig((prev) => ({
        ...prev,
        [view]: { ...prev[view], ...partial },
      }));
    },
    []
  );

  const resetViewConfig = useCallback((view: 'mobile' | 'desktop') => {
    setImageConfig((prev) => ({
      ...prev,
      [view]: { scale: 1, x: 0, y: 0 },
    }));
  }, []);

  // ─── Drag handlers for image positioning ────────────
  const handleImageDragStart = useCallback(
    (e: ReactMouseEvent, view: 'mobile' | 'desktop') => {
      e.preventDefault();
      e.stopPropagation();
      setDraggingView(view);
      const config = imageConfig[view] || { scale: 1, x: 0, y: 0 };
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        startX: config.x,
        startY: config.y,
      };
    },
    [imageConfig]
  );

  useEffect(() => {
    if (!draggingView) return;

    const handleMouseMove = (e: globalThis.MouseEvent) => {
      if (!dragStartRef.current || !draggingView) return;
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      updateViewConfig(draggingView, {
        x: dragStartRef.current.startX + dx,
        y: dragStartRef.current.startY + dy,
      });
    };

    const handleMouseUp = () => {
      setDraggingView(null);
      dragStartRef.current = null;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [draggingView, updateViewConfig]);

  // ─── File upload handlers ────────────────────────────
  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  const handleFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await handleFileUpload(e.target.files[0]);
    }
  };

  const handleFileUpload = async (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      toast.error('El tamaño de la imagen no debe exceder 2MB');
      return;
    }
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      toast.error('Por favor sube una imagen jpg, png o webp');
      return;
    }
    try {
      setIsUploading(true);
      const uploadedUrl = await uploadImage(file);
      if (uploadedUrl) {
        setImageUrl(uploadedUrl);
        setImageConfig(DEFAULT_IMAGE_CONFIG);
        toast.success('Imagen subida con éxito');
      }
    } catch (error) {
      logger.error('Error uploading affiliate image:', error);
      toast.error('Error al subir la imagen');
    } finally {
      setIsUploading(false);
    }
  };

  const validateForm = () => {
    if (!title.trim()) return 'El título es requerido';
    if (!url.trim()) return 'El enlace de destino es requerido';
    if (!url.trim().startsWith('https://'))
      return 'El enlace debe comenzar con https://';
    if (!imageUrl) return 'La imagen es requerida';
    if (showRating && (Number.isNaN(rating) || rating <= 0 || rating > 5)) {
      return 'La valoración debe estar entre 0.1 y 5';
    }
    return null;
  };

  const handleSave = async () => {
    const error = validateForm();
    if (error) {
      toast.error(error);
      return;
    }
    try {
      setIsSaving(true);
      await upsertAffiliate({
        ...(affiliate?.id ? { id: affiliate.id } : {}),
        placement,
        world,
        image_url: imageUrl,
        title: title.trim(),
        subtitle: subtitle.trim(),
        rating: showRating ? Number(rating.toFixed(1)) : null,
        destination_url: url.trim(),
        is_active: active,
        image_config: imageConfig,
        cta_text: ctaText.trim() || null,
      });
      toast.success('Patrocinador guardado');
      onSaved();
      onOpenChange(false);
    } catch (error) {
      logger.error('Error saving affiliate link:', error);
      toast.error('Error al guardar el patrocinador');
    } finally {
      setIsSaving(false);
    }
  };

  // ─── Star rendering ────────────────────────────
  const renderStars = (currentRating: number) => {
    const stars = [];
    const fullStars = Math.floor(currentRating);
    for (let i = 0; i < 5; i++) {
      stars.push(
        <Star
          key={i}
          className={`w-3 h-3 ${i < fullStars ? 'text-amber-400 fill-amber-400' : 'text-gray-300'}`}
        />
      );
    }
    return <div className="flex gap-0.5">{stars}</div>;
  };

  // ─── Draggable image component ──────────────────────
  const DraggableImage = ({
    view,
    className,
    containerClassName,
  }: {
    view: 'mobile' | 'desktop';
    className?: string;
    containerClassName?: string;
  }) => {
    const config = imageConfig[view] || { scale: 1, x: 0, y: 0 };
    if (!imageUrl) return <ImageIcon className="w-8 h-8 text-gray-300" />;
    return (
      <div
        className={`overflow-hidden ${containerClassName || ''}`}
        style={{ cursor: draggingView === view ? 'grabbing' : 'grab' }}
        onMouseDown={(e) => handleImageDragStart(e, view)}
      >
        <img
          src={imageUrl}
          alt="preview"
          draggable={false}
          className={`select-none ${className || ''}`}
          style={{
            transform: `translate(${config.x}px, ${config.y}px) scale(${config.scale})`,
            transformOrigin: 'center center',
          }}
        />
      </div>
    );
  };

  // ─── Zoom slider for a view ─────────────────────────
  const ZoomSlider = ({
    view,
    label,
  }: {
    view: 'mobile' | 'desktop';
    label: string;
  }) => {
    const config = imageConfig[view] || { scale: 1, x: 0, y: 0 };
    return (
      <div className="flex items-center gap-2">
        <span className="text-[10px] text-gray-400 w-12 shrink-0">{label}</span>
        <ZoomOut className="w-3.5 h-3.5 text-gray-400 shrink-0" />
        <input
          type="range"
          min="0.5"
          max="2.5"
          step="0.05"
          value={config.scale}
          onChange={(e) =>
            updateViewConfig(view, { scale: parseFloat(e.target.value) })
          }
          className="flex-1 h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500"
          disabled={isUploading || isSaving}
        />
        <ZoomIn className="w-3.5 h-3.5 text-gray-400 shrink-0" />
        <span className="text-[10px] font-mono text-gray-500 w-8 text-right">
          {(config.scale * 100).toFixed(0)}%
        </span>
        <button
          type="button"
          onClick={() => resetViewConfig(view)}
          className="p-1 hover:bg-gray-100 rounded transition-colors"
          title="Resetear"
        >
          <RotateCcw className="w-3 h-3 text-gray-400" />
        </button>
      </div>
    );
  };

  // ─── MOBILE PREVIEW ────────────────────────────────
  const renderMobilePreview = () => {
    if (placement === 'banner') {
      return (
        <div className="bg-[#f8f9fa] rounded-xl overflow-hidden shadow-sm border border-gray-200">
          <div className="bg-amber-500/10 px-3 py-1 text-[10px] font-bold text-amber-600 uppercase flex items-center justify-between">
            <span>🛡️ Recomendado</span>
            <span>Patrocinado</span>
          </div>
          <div className="flex p-3 gap-3">
            <div className="flex-1 flex flex-col justify-center min-w-0">
              <h4 className="font-bold text-gray-900 text-xs leading-tight line-clamp-2">
                {title || 'Título principal'}
              </h4>
              {showRating ? (
                <div className="flex items-center gap-1 mt-1">
                  {renderStars(rating)}
                  <span className="text-[10px] text-gray-500 font-medium">
                    {rating.toFixed(1)}
                  </span>
                </div>
              ) : (
                <p className="text-[10px] text-gray-500 line-clamp-1 mt-1">
                  {subtitle || 'Subtítulo de la tienda'}
                </p>
              )}
              <div className="w-full h-7 mt-2 bg-[#533FC6] text-white text-[10px] rounded-lg flex items-center justify-center font-bold uppercase px-2 truncate">
                {ctaText.trim() || defaultCtaPlaceholder}
              </div>
            </div>
            <div className="w-20 h-20 bg-white rounded-lg p-1 flex-shrink-0 flex items-center justify-center">
              <DraggableImage
                view="mobile"
                className="max-w-full max-h-full object-contain"
                containerClassName="w-full h-full flex items-center justify-center"
              />
            </div>
          </div>
        </div>
      );
    }

    if (placement === 'card_1' || placement === 'card_2') {
      return (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="relative aspect-square w-full bg-white p-4 flex items-center justify-center">
            <div className="absolute top-2 left-2 bg-[#E8E6F8] text-[#533FC6] text-[9px] font-black uppercase px-2 py-0.5 rounded-full z-10">
              🛡️ Recomendado
            </div>
            <DraggableImage
              view="mobile"
              className="max-w-full max-h-full object-contain mix-blend-multiply"
              containerClassName="w-full h-full flex items-center justify-center"
            />
          </div>
          <div className="p-3 border-t border-gray-100">
            <span className="inline-block mb-1 text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700">
              {showRating ? 'N.º 1 más vendido' : 'Patrocinado'}
            </span>
            <h4 className="font-bold text-gray-900 text-xs leading-tight line-clamp-2 mb-0.5">
              {title || 'Título principal'}
            </h4>
            <p className="text-[10px] text-gray-500 line-clamp-1 mb-2">
              {subtitle || 'Subtítulo'}
            </p>
            {showRating ? (
              <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                <span className="text-[10px] font-extrabold text-amber-600 uppercase">
                  Ver precio
                </span>
                <div className="flex items-center gap-1">
                  {renderStars(rating)}
                  <span className="text-[10px] text-gray-500">
                    {rating.toFixed(1)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-[#533FC6] font-black text-[10px] uppercase">
                <span className="truncate">
                  {ctaText.trim() || defaultCtaPlaceholder}
                </span>
                <span>›</span>
              </div>
            )}
          </div>
        </div>
      );
    }

    if (placement === 'interstitial') {
      return (
        <div className="bg-black/90 rounded-2xl p-2.5 border border-gray-800 shadow-inner relative overflow-hidden">
          <div className="bg-white rounded-2xl overflow-hidden shadow-lg border border-gray-200 flex flex-col">
            <div className="relative h-36 bg-gradient-to-b from-purple-50 to-amber-50/30 p-3 pt-9 flex items-center justify-center border-b border-gray-100">
              <div className="absolute top-2 left-2 right-2 flex items-center justify-between z-10 pointer-events-none">
                <span className="px-2 py-0.5 rounded-full text-[8px] font-black uppercase bg-[#E8E6F8] text-[#533FC6]">
                  🛡️ Recomendado
                </span>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-gray-900 text-white">
                  5s · ✕
                </span>
              </div>
              <DraggableImage
                view="mobile"
                className="max-w-full max-h-full object-contain"
                containerClassName="w-full h-full flex items-center justify-center"
              />
            </div>
            <div className="p-3 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[8px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700">
                  ✨ {showRating ? 'Destacado' : 'Patrocinado'}
                </span>
                {showRating && (
                  <div className="flex items-center gap-1">
                    {renderStars(rating)}
                    <span className="text-[10px] font-bold text-gray-700">
                      {rating.toFixed(1)}
                    </span>
                  </div>
                )}
              </div>
              <h4 className="font-black text-gray-900 text-xs uppercase leading-tight line-clamp-2">
                {title || 'Título principal'}
              </h4>
              <p className="text-[10px] text-gray-500 line-clamp-1">
                {subtitle || 'Subtítulo'}
              </p>
              <div className="mt-1 w-full py-2 bg-[#533FC6] text-white text-[10px] font-black uppercase rounded-xl flex items-center justify-center gap-1">
                <span>⭐ {ctaText.trim() || defaultCtaPlaceholder}</span>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (placement === 'email') {
      return (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 text-center">
          <div className="w-20 h-20 mx-auto bg-white mb-3 flex items-center justify-center">
            <DraggableImage
              view="mobile"
              className="max-w-full max-h-full object-contain"
              containerClassName="w-full h-full flex items-center justify-center"
            />
          </div>
          <h4 className="font-bold text-gray-900 text-sm mb-1">
            {title || 'Título principal'}
          </h4>
          <p className="text-xs text-gray-500 mb-2">{subtitle || 'Subtítulo'}</p>
          {showRating && (
            <div className="flex justify-center mb-3">{renderStars(rating)}</div>
          )}
          <div className="w-full h-9 bg-purple-600 text-white text-sm font-semibold rounded-md flex items-center justify-center">
            {ctaText.trim() || defaultCtaPlaceholder}
          </div>
        </div>
      );
    }
    return null;
  };

  // ─── DESKTOP PREVIEW ────────────────────────────────
  const renderDesktopPreview = () => {
    if (placement === 'banner') {
      return (
        <div className="bg-white rounded-2xl border border-purple-100 p-4 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between w-full gap-4">
            <div className="flex-1 min-w-0 flex flex-col items-start gap-1">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[8px] font-black uppercase bg-[#E8E6F8] text-[#533FC6] border border-[#533FC6]/15">
                🛡️ Recomendado
              </span>
              <h2 className="text-sm font-black text-gray-900 uppercase leading-tight tracking-tight line-clamp-2">
                {title || 'Título principal'}
              </h2>
              {!showRating && subtitle && (
                <p className="text-[10px] text-gray-500 line-clamp-1">{subtitle}</p>
              )}
              <svg
                className="w-24 h-1 text-[#533FC6] opacity-80"
                viewBox="0 0 200 8"
                fill="none"
              >
                <path
                  d="M2 6C40 2 120 2 198 6"
                  stroke="currentColor"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <div className="relative w-16 h-14 flex items-center justify-center shrink-0">
              <DraggableImage
                view="desktop"
                className="max-w-full max-h-full object-contain"
                containerClassName="w-full h-full flex items-center justify-center"
              />
            </div>
            <div className="flex flex-col items-end gap-1 shrink-0">
              {showRating && (
                <div className="flex items-center gap-1">
                  <span className="text-[10px] font-black text-gray-700">
                    {rating.toFixed(1)}
                  </span>
                  {renderStars(rating)}
                </div>
              )}
              <div className="bg-[#533FC6] text-white font-black text-[8px] uppercase py-1.5 px-3 rounded-lg flex items-center gap-1">
                ⭐ {ctaText.trim() || defaultCtaPlaceholder} →
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (placement === 'card_1' || placement === 'card_2') {
      return (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex">
          <div className="w-28 bg-white p-3 flex items-center justify-center flex-shrink-0 relative">
            <div className="absolute top-1 left-1 bg-amber-500 text-white text-[8px] font-bold px-1.5 py-0.5 rounded-sm z-10">
              {showRating ? 'N.º 1' : 'Patrocinado'}
            </div>
            <DraggableImage
              view="desktop"
              className="max-w-full max-h-full object-contain mix-blend-multiply"
              containerClassName="w-full h-full flex items-center justify-center"
            />
          </div>
          <div className="flex-1 p-3 border-l border-gray-100 flex flex-col justify-center">
            {showRating && (
              <div className="flex items-center gap-1 mb-1">
                {renderStars(rating)}
                <span className="text-[10px] text-gray-500">
                  {rating.toFixed(1)}
                </span>
              </div>
            )}
            <h4 className="font-bold text-gray-900 text-xs leading-tight line-clamp-2 mb-0.5">
              {title || 'Título principal'}
            </h4>
            <p className="text-[10px] text-gray-500 line-clamp-1 mb-2">
              {subtitle || 'Subtítulo'}
            </p>
            <div className="w-full py-1.5 px-2.5 bg-[#533FC6] text-white text-[9px] font-black uppercase rounded-lg flex items-center justify-between gap-1">
              <span className="truncate">
                ⭐ {ctaText.trim() || defaultCtaPlaceholder}
              </span>
              <span>›</span>
            </div>
          </div>
        </div>
      );
    }

    if (placement === 'interstitial') {
      return (
        <div className="bg-black/85 rounded-2xl px-8 py-4 border border-gray-800 relative overflow-hidden flex items-center justify-center">
          <span className="absolute top-2 left-2.5 text-[9px] text-white/40 font-mono uppercase pointer-events-none">
            Zona muerta (clic → patrocinador)
          </span>
          <div className="w-[230px] bg-white rounded-2xl overflow-hidden shadow-2xl border border-white/20 flex flex-col z-10">
            <div className="relative h-32 bg-gradient-to-b from-purple-50 to-amber-50/30 p-3 pt-8 flex items-center justify-center border-b border-gray-100">
              <div className="absolute top-2 left-2 right-2 flex items-center justify-between z-10 pointer-events-none">
                <span className="px-1.5 py-0.5 rounded-full text-[7px] font-black uppercase bg-[#E8E6F8] text-[#533FC6]">
                  🛡️ Recomendado
                </span>
                <span className="px-1.5 py-0.5 rounded-full text-[8px] font-black bg-gray-900 text-white">
                  5s · ✕
                </span>
              </div>
              <DraggableImage
                view="desktop"
                className="max-w-full max-h-full object-contain"
                containerClassName="w-full h-full flex items-center justify-center"
              />
            </div>
            <div className="p-3 flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="text-[7px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700">
                  ✨ {showRating ? 'Destacado' : 'Patrocinado'}
                </span>
                {showRating && (
                  <div className="flex items-center gap-1">
                    {renderStars(rating)}
                    <span className="text-[9px] font-bold text-gray-700">
                      {rating.toFixed(1)}
                    </span>
                  </div>
                )}
              </div>
              <h4 className="font-black text-gray-900 text-xs uppercase leading-tight line-clamp-1">
                {title || 'Título principal'}
              </h4>
              <p className="text-[9px] text-gray-500 line-clamp-1">
                {subtitle || 'Subtítulo'}
              </p>
              <div className="mt-1 w-full py-1.5 bg-[#533FC6] text-white text-[9px] font-black uppercase rounded-lg flex items-center justify-center gap-1">
                <span>⭐ {ctaText.trim() || defaultCtaPlaceholder}</span>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (placement === 'email') {
      return (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 flex items-center gap-4">
          <div className="w-16 h-16 bg-white flex items-center justify-center flex-shrink-0">
            <DraggableImage
              view="desktop"
              className="max-w-full max-h-full object-contain"
              containerClassName="w-full h-full flex items-center justify-center"
            />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="font-bold text-gray-900 text-sm mb-0.5 truncate">
              {title || 'Título principal'}
            </h4>
            <p className="text-xs text-gray-500 mb-1 truncate">
              {subtitle || 'Subtítulo'}
            </p>
            {showRating && (
              <div className="flex items-center gap-1">
                {renderStars(rating)}
                <span className="text-[10px] text-gray-500">
                  ({rating.toFixed(1)})
                </span>
              </div>
            )}
          </div>
          <div className="shrink-0">
            <div className="h-8 px-4 bg-purple-600 text-white text-xs font-semibold rounded-md flex items-center justify-center whitespace-nowrap">
              {ctaText.trim() || defaultCtaPlaceholder}
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-white border-gray-200 text-gray-900 sm:max-w-[920px] p-0 max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader className="p-6 pb-3 border-b border-gray-100">
          <DialogTitle className="text-xl font-bold text-gray-900 flex flex-wrap items-center gap-2">
            <span>
              {affiliate ? 'Editar patrocinador / afiliado' : 'Nuevo patrocinador / afiliado'}
            </span>
            <span className="text-xs font-semibold text-gray-600 bg-gray-100 px-2.5 py-0.5 rounded-full uppercase">
              {placement}
            </span>
            <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-full">
              {AFFILIATE_WORLD_META[world].emoji} {AFFILIATE_WORLD_META[world].shortLabel}
            </span>
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-6 flex flex-col lg:flex-row gap-6">
          {/* ─── Form Side ─── */}
          <div className="flex-1 space-y-4">
            {/* Target World Selector */}
            <div>
              <Label className="text-sm font-medium mb-2 flex items-center gap-1.5 text-gray-700">
                <Globe className="w-4 h-4 text-indigo-600" />
                Mundo objetivo
              </Label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {AFFILIATE_WORLDS.map((w) => {
                  const meta = AFFILIATE_WORLD_META[w];
                  const selected = world === w;
                  return (
                    <button
                      key={w}
                      type="button"
                      disabled={isUploading || isSaving}
                      onClick={() => setWorld(w)}
                      className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-all text-left flex items-center gap-1.5 cursor-pointer ${
                        selected
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-white text-gray-700 border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/40'
                      }`}
                    >
                      <span>{meta.emoji}</span>
                      <span className="truncate">{meta.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-gray-400 mt-1.5">
                Los mundos específicos tienen prioridad cuando el usuario navega o filtra esa categoría; &ldquo;Todos&rdquo; actúa como fallback global.
              </p>
            </div>

            {/* Image Upload */}
            <div>
              <Label className="text-sm font-medium mb-2 block text-gray-700">
                Imagen del producto o logo de tienda
              </Label>
              <div
                className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors
                  ${isDragging ? 'border-amber-500 bg-amber-50' : 'border-gray-300 hover:border-amber-500'}
                  ${isUploading ? 'opacity-50 pointer-events-none' : ''}`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileSelect}
                />
                {imageUrl ? (
                  <div className="flex flex-col items-center justify-center">
                    <div className="w-24 h-24 relative mb-3 bg-gray-50 rounded-lg p-2 flex items-center justify-center border border-gray-100">
                      <img
                        src={imageUrl}
                        alt="Uploaded"
                        className="max-w-full max-h-full object-contain"
                      />
                    </div>
                    <span className="text-xs text-gray-400">
                      Clic o arrastrar para cambiar
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-4">
                    {isUploading ? (
                      <Loader2 className="w-8 h-8 text-amber-500 animate-spin mb-3" />
                    ) : (
                      <Upload className="w-8 h-8 text-gray-400 mb-3" />
                    )}
                    <span className="text-sm font-medium text-gray-600">
                      {isUploading ? 'Subiendo...' : 'Haz clic o arrastra una imagen'}
                    </span>
                    <span className="text-xs text-gray-400 mt-1">
                      JPG, PNG o WEBP (Max. 2MB)
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Zoom Controls (visible when image is uploaded) */}
            {imageUrl && (
              <div className="space-y-2 p-3 bg-gray-50 border border-gray-200 rounded-lg">
                <Label className="text-sm font-medium text-gray-700 block">
                  Zoom y posición de imagen
                </Label>
                <p className="text-[11px] text-gray-400 -mt-1 mb-2">
                  Arrastra la imagen en las vistas previas para centrarla
                </p>
                <ZoomSlider view="mobile" label="Móvil" />
                <ZoomSlider view="desktop" label="Escrit." />
              </div>
            )}

            {/* Title */}
            <div>
              <Label htmlFor="title" className="text-gray-700">
                Título principal
              </Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="bg-white border-gray-300 focus-visible:ring-amber-500 mt-1 text-gray-900"
                placeholder="Ej: Tienda PokéCard Madrid — Cajas 151 y Fundas"
                disabled={isUploading || isSaving}
              />
            </div>

            {/* Subtitle */}
            <div>
              <Label htmlFor="subtitle" className="text-gray-700">
                Subtítulo
              </Label>
              <Input
                id="subtitle"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="bg-white border-gray-300 focus-visible:ring-amber-500 mt-1 text-gray-900"
                placeholder="Ej: Envíos 24h a toda España · Código CROMOS10"
                disabled={isUploading || isSaving}
              />
            </div>

            {/* CTA Button Text */}
            <div>
              <Label htmlFor="ctaText" className="text-gray-700">
                Texto del botón (CTA)
              </Label>
              <Input
                id="ctaText"
                value={ctaText}
                onChange={(e) => setCtaText(e.target.value)}
                className="bg-white border-gray-300 focus-visible:ring-amber-500 mt-1 text-gray-900"
                placeholder={`Por defecto: ${defaultCtaPlaceholder}`}
                disabled={isUploading || isSaving}
              />
              <p className="text-[11px] text-gray-400 mt-1">
                Déjalo vacío para usar el texto por defecto (&ldquo;{defaultCtaPlaceholder}&rdquo;)
              </p>
            </div>

            {/* Optional Star Rating Toggle + Input */}
            <div className="p-3.5 bg-gray-50 border border-gray-200 rounded-lg space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <Label className="text-sm font-medium text-gray-700">
                    Mostrar estrellas de valoración (opcional)
                  </Label>
                  <p className="text-[11px] text-gray-400">
                    Desactívalo para tiendas locales o kioscos; actívalo solo para productos con valoración real (p. ej. Amazon).
                  </p>
                </div>
                <Switch
                  checked={showRating}
                  onCheckedChange={setShowRating}
                  disabled={isUploading || isSaving}
                />
              </div>

              {showRating && (
                <div className="flex items-center gap-4 pt-1">
                  <Input
                    id="rating"
                    type="number"
                    min="0.1"
                    max="5"
                    step="0.1"
                    value={rating}
                    onChange={(e) => setRating(parseFloat(e.target.value) || 0)}
                    className="bg-white border-gray-300 focus-visible:ring-amber-500 w-24 text-gray-900"
                    disabled={isUploading || isSaving}
                  />
                  <div className="flex items-center bg-white px-3 py-2 rounded-md border border-gray-200">
                    {renderStars(rating)}
                    <span className="ml-2 text-sm font-medium text-gray-700">
                      {rating.toFixed(1)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* URL */}
            <div>
              <Label htmlFor="url" className="text-gray-700">
                Enlace de destino (URL)
              </Label>
              <Input
                id="url"
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="bg-white border-gray-300 focus-visible:ring-amber-500 mt-1 text-gray-900"
                placeholder="https://tutienda.es/... o https://amzn.to/..."
                disabled={isUploading || isSaving}
              />
            </div>

            {/* Active Toggle (All placements) */}
            <div className="flex items-center justify-between p-3.5 bg-gray-50 border border-gray-200 rounded-lg">
              <div>
                <p className="font-medium text-sm text-gray-700">
                  Patrocinador activo
                </p>
                <p className="text-xs text-gray-400">
                  {placement === 'email'
                    ? 'Incluir en la rotación de emails de este mundo'
                    : `Activar para ${AFFILIATE_WORLD_META[world].shortLabel} (desactivará otro activo en el mismo slot + mundo)`}
                </p>
              </div>
              <Switch
                checked={active}
                onCheckedChange={setActive}
                disabled={isUploading || isSaving}
              />
            </div>
          </div>

          {/* ─── Preview Side ─── */}
          <div className="lg:w-[400px] flex-shrink-0 space-y-4">
            {/* Mobile Preview */}
            <div className="bg-gray-50 border border-gray-200 rounded-xl overflow-hidden">
              <div className="bg-white p-3 border-b border-gray-100 flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-gray-400" />
                <h3 className="text-sm font-medium text-gray-600">
                  Vista previa móvil
                </h3>
              </div>
              <div className="p-5 flex justify-center">
                <div className="w-[260px]">{renderMobilePreview()}</div>
              </div>
            </div>

            {/* Desktop Preview */}
            <div className="bg-gray-50 border border-gray-200 rounded-xl overflow-hidden">
              <div className="bg-white p-3 border-b border-gray-100 flex items-center gap-2">
                <Monitor className="w-4 h-4 text-gray-400" />
                <h3 className="text-sm font-medium text-gray-600">
                  Vista previa escritorio
                </h3>
              </div>
              <div className="p-5">{renderDesktopPreview()}</div>
            </div>
          </div>
        </div>

        <div className="p-6 border-t border-gray-200 bg-gray-50 flex justify-end gap-3">
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={isUploading || isSaving}
            className="hover:bg-gray-100 text-gray-600"
          >
            Cancelar
          </Button>
          <Button
            onClick={handleSave}
            disabled={isUploading || isSaving}
            className="bg-amber-500 hover:bg-amber-600 text-white font-bold"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Guardando...
              </>
            ) : (
              'Guardar patrocinador'
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
