'use client';

import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import {
  Upload,
  Camera,
  Image as ImageIcon,
  Lock,
  Globe,
  AlertTriangle,
  Check,
  Trophy,
  Sparkles,
  Star,
  Medal,
  Layers,
} from 'lucide-react';
import type { ComponentType } from 'react';
import Image from 'next/image';
import type { TemplateBasicInfoData } from '@/lib/validations/template.schemas';
import {
  TEMPLATE_CATEGORIES,
  type TemplateCategory,
} from '@/types/templates';
import { CameraCaptureModal } from '@/components/marketplace/CameraCaptureModal';
import { processImageBeforeUpload, isQRCodeError } from '@/lib/images/processImageBeforeUpload';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';

const WORLD_ICONS: Record<
  TemplateCategory,
  ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
> = {
  football: Trophy,
  pokemon: Sparkles,
  kiosco: Star,
  sports: Medal,
  tcg: Layers,
};

interface TemplateBasicInfoFormProps {
  data: {
    title: string;
    description: string;
    image_url: string;
    is_public: boolean;
    category?: TemplateCategory;
  };
  onChange: (
    data: Partial<{
      title: string;
      description: string;
      image_url: string;
      is_public: boolean;
      category: TemplateCategory;
    }>
  ) => void;
  errors?: Partial<Record<keyof TemplateBasicInfoData, string>>;
  isEditMode?: boolean;
  isAdmin?: boolean;
}

export function TemplateBasicInfoForm({
  data,
  onChange,
  errors,
  isEditMode = false,
}: TemplateBasicInfoFormProps) {
  const t = useTranslations('templates.wizard.basicForm');
  const tCategories = useTranslations('templates.categories');
  const selectedCategory: TemplateCategory = data.category ?? 'football';
  const [imagePreview, setImagePreview] = useState<string | null>(
    data.image_url || null
  );
  const [cameraOpen, setCameraOpen] = useState(false);
  const [supportsCamera] = useState(() =>
    typeof navigator !== 'undefined' &&
    'mediaDevices' in navigator &&
    'getUserMedia' in navigator.mediaDevices
  );

  useEffect(() => {
    setImagePreview(data.image_url || null);
  }, [data.image_url]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      // Compress and convert to WebP before setting as preview
      const result = await processImageBeforeUpload(file, {
        maxSizeMB: 2,
        maxWidthOrHeight: 1600,
        convertToWebP: true,
        quality: 0.85,
      });

      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = reader.result as string;
        setImagePreview(dataUrl);
        onChange({ image_url: dataUrl });
      };
      reader.readAsDataURL(result.blob);
    } catch (error) {
      if (isQRCodeError(error)) {
        toast.error(
          error instanceof Error
            ? error.message
            : 'Subida bloqueada: No se permiten códigos QR en las imágenes.'
        );
      } else {
        toast.error(t('imageError'));
      }
    }
  };

  const handleCameraCapture = (blob: Blob) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      setImagePreview(result);
      onChange({ image_url: result });
    };
    reader.readAsDataURL(blob);
  };

  const handleRemoveImage = () => {
    setImagePreview(null);
    onChange({ image_url: '' });
  };

  return (
    <>
      <div className="space-y-6">
        {/* Title */}
        <div className="space-y-2">
          <Label htmlFor="title">{t('titleLabel')}</Label>
          <Input
            id="title"
            aria-invalid={!!errors?.title}
            aria-describedby={errors?.title ? 'template-title-error' : undefined}
            value={data.title}
            onChange={e => onChange({ title: e.target.value })}
            placeholder={t('titlePlaceholder')}
            className={`bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white ${
              errors?.title ? 'border-red-500' : 'border-gray-200 dark:border-gray-700'
            }`}
            required
          />
          {errors?.title && (
            <p id="template-title-error" className="text-sm text-red-500">
              {errors.title}
            </p>
          )}
        </div>

        {/* World / Category Picker */}
        <div className="space-y-2.5">
          <div>
            <Label className="text-gray-900 dark:text-white text-sm font-semibold">
              {t('categoryLabel')}
            </Label>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              {t('categoryHelp')}
            </p>
          </div>
          <div
            role="radiogroup"
            aria-label={t('categoryLabel')}
            className="grid grid-cols-2 sm:grid-cols-3 gap-2"
          >
            {TEMPLATE_CATEGORIES.map((category) => {
              const Icon = WORLD_ICONS[category];
              const isSelected = selectedCategory === category;

              return (
                <button
                  key={category}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => onChange({ category })}
                  className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs sm:text-sm transition-all cursor-pointer border-2 ${
                    isSelected
                      ? 'border-black bg-[#FFC000] text-black font-bold shadow-xs'
                      : 'border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-200 font-medium hover:border-gray-400 dark:hover:border-gray-500'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isSelected
                        ? 'text-black stroke-[2.5]'
                        : 'text-gray-500 dark:text-gray-400'
                    }`}
                    aria-hidden={true}
                  />
                  <span className="truncate">{tCategories(category)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Description */}
        <div className="space-y-2">
          <Label htmlFor="description">{t('descLabel')}</Label>
          <Textarea
            id="description"
            aria-invalid={!!errors?.description}
            aria-describedby={
              errors?.description ? 'template-description-error' : undefined
            }
            value={data.description}
            onChange={e => onChange({ description: e.target.value })}
            placeholder={t('descPlaceholder')}
            rows={4}
            className={`bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white resize-none ${
              errors?.description ? 'border-red-500' : 'border-gray-200 dark:border-gray-700'
            }`}
          />
          {errors?.description && (
            <p id="template-description-error" className="text-sm text-red-500">
              {errors.description}
            </p>
          )}
        </div>

        {/* Image */}
        <div className="space-y-2">
          <Label>
            {t('imageLabel')} {!isEditMode && <span className="text-red-500">*</span>}
          </Label>
          {imagePreview ? (
            <div className="relative min-h-[250px] max-h-[500px] w-full bg-gray-50 dark:bg-gray-900 rounded-md overflow-hidden flex items-center justify-center">
              <Image
                src={imagePreview}
                alt="Template preview"
                fill
                sizes="(max-width: 768px) 100vw, 600px"
                className="object-contain rounded-md"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRemoveImage}
                className="absolute top-2 right-2 bg-red-500 border-red-500 text-white hover:bg-red-600"
              >
                {t('imageRemove')}
              </Button>
            </div>
          ) : (
            <div className="border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-md p-6">
              <div className="flex flex-col items-center justify-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-gray-50 dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 flex items-center justify-center">
                  <ImageIcon className="h-8 w-8 text-gray-600 dark:text-gray-400" />
                </div>
                <div className="text-center">
                  <p className="text-gray-900 dark:text-white font-bold mb-2">{t('imageAdd')}</p>
                  <p className="text-gray-600 dark:text-gray-400 text-sm mb-4">
                    {t('imageHelp')}
                  </p>
                  <div className="flex gap-2 justify-center">
                    <div className="relative">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                      <Button
                        type="button"
                        className="bg-gold text-black hover:bg-gold-light font-bold"
                      >
                        <Upload className="h-4 w-4 mr-2" />
                        {t('imageChoose')}
                      </Button>
                    </div>
                    {supportsCamera && (
                      <Button
                        type="button"
                        onClick={() => setCameraOpen(true)}
                        variant="outline"
                        className="border-2 border-gold text-gold hover:bg-gold hover:text-black"
                      >
                        <Camera className="h-4 w-4 mr-2" />
                        {t('imageCamera')}
                      </Button>
                    )}
                  </div>
                  <p className="text-gray-500 dark:text-gray-400 text-xs mt-2">
                    {t('imageFormat')}
                  </p>
                </div>
              </div>
            </div>
          )}
          {errors?.image_url && (
            <p className="text-sm text-red-500">{errors.image_url}</p>
          )}
        </div>

        {/* Visibility */}
        <div className="space-y-3">
          <Label className="text-gray-900 dark:text-white text-base font-semibold">
            {t('visibilityTitle')}
          </Label>

          <div
            role="radiogroup"
            aria-label={t('visibilityTitle')}
            className="grid grid-cols-1 md:grid-cols-2 gap-3"
          >
            {/* Private / Personal Album (Recommended) */}
            <button
              type="button"
              role="radio"
              aria-checked={!data.is_public}
              onClick={() => onChange({ is_public: false })}
              className={`text-left rounded-lg p-4 transition-all border-2 ${
                !data.is_public
                  ? 'border-gold bg-amber-50/70 dark:bg-amber-950/25 shadow-sm'
                  : 'border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 hover:border-gray-300 dark:hover:border-gray-600'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div
                    className={`p-2 rounded-md ${
                      !data.is_public
                        ? 'bg-gold text-black'
                        : 'bg-gray-200 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                    }`}
                  >
                    <Lock className="h-4 w-4" />
                  </div>
                  <span className="font-semibold text-sm text-gray-900 dark:text-white">
                    {t('privateRecommendedTitle')}
                  </span>
                </div>
                {!data.is_public && (
                  <span className="shrink-0 rounded-full bg-gold text-black p-1">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-400 mt-2 leading-relaxed">
                {t('privateRecommendedDesc')}
              </p>
            </button>

            {/* Public Community Template */}
            <button
              type="button"
              role="radio"
              aria-checked={data.is_public}
              onClick={() => onChange({ is_public: true })}
              className={`text-left rounded-lg p-4 transition-all border-2 ${
                data.is_public
                  ? 'border-gold bg-amber-50/70 dark:bg-amber-950/25 shadow-sm'
                  : 'border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 hover:border-gray-300 dark:hover:border-gray-600'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div
                    className={`p-2 rounded-md ${
                      data.is_public
                        ? 'bg-gold text-black'
                        : 'bg-gray-200 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                    }`}
                  >
                    <Globe className="h-4 w-4" />
                  </div>
                  <span className="font-semibold text-sm text-gray-900 dark:text-white">
                    {t('publicCommunityTitle')}
                  </span>
                </div>
                {data.is_public && (
                  <span className="shrink-0 rounded-full bg-gold text-black p-1">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-400 mt-2 leading-relaxed">
                {t('publicCommunityDesc')}
              </p>
            </button>
          </div>

          {data.is_public && (
            <div
              role="note"
              className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-sm text-amber-900 dark:text-amber-200 flex items-start gap-2.5"
            >
              <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{t('publicMatchWarning')}</p>
            </div>
          )}
        </div>
      </div>

      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={handleCameraCapture}
      />
    </>
  );
}
