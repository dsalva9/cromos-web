import { z } from 'zod';

const isValidSlotVariant = (val: string | null | undefined): boolean => {
  if (val === undefined || val === null) return true;
  const trimmed = val.trim();
  return trimmed === '' || /^[A-Z]$/.test(trimmed);
};

const isValidImageUrl = (val: string): boolean => {
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') || trimmed.startsWith('data:image/')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

export interface TemplateSlotData {
  id?: number;
  slot_number?: number;
  slot_variant?: string | null;
  global_number?: number | null;
  label?: string | null;
  is_special?: boolean;
  data: Record<string, string | number | boolean>;
}

export interface TemplatePageData {
  id?: number;
  title: string;
  type: 'team' | 'special';
  slots: TemplateSlotData[];
}

export interface TemplateFormData {
  title: string;
  description?: string;
  image_url: string;
  is_public: boolean;
  pages: TemplatePageData[];
}

export interface TemplateValidationOptions {
  isEditMode?: boolean;
}

export const getTemplateSlotSchema = (t: (key: string) => string) =>
  z.object({
    id: z.number().int().positive().optional(),
    slot_number: z.number().int().positive().optional(),
    slot_variant: z
      .string()
      .refine(v => isValidSlotVariant(v), {
        message: t('slotVariantFormat'),
      })
      .nullable()
      .optional(),
    global_number: z.number().int().min(0).nullable().optional(),
    label: z.string().max(500).nullable().optional(),
    is_special: z.boolean().optional(),
    data: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
  });

export const getTemplatePageSchema = (t: (key: string) => string) =>
  z.object({
    id: z.number().int().positive().optional(),
    title: z.string().min(1, t('pageTitleRequired')).max(100, t('pageTitleMax')),
    type: z.enum(['team', 'special'], { message: t('pageTypeInvalid') }),
    slots: z
      .array(getTemplateSlotSchema(t))
      .min(1, t('slotsMin'))
      .max(1000, t('slotsMax')),
  });

export const getTemplateSchema = (
  t: (key: string) => string,
  options?: TemplateValidationOptions
) => {
  const imageUrlSchema = options?.isEditMode
    ? z
        .string()
        .refine(v => v.trim() === '' || isValidImageUrl(v), {
          message: t('imageInvalid'),
        })
    : z
        .string()
        .min(1, t('imageRequired'))
        .refine(v => isValidImageUrl(v), {
          message: t('imageInvalid'),
        });

  return z.object({
    title: z.string().min(3, t('titleMin')).max(100, t('titleMax')),
    description: z.string().max(1000, t('descriptionMax')).optional().or(z.literal('')),
    image_url: imageUrlSchema,
    is_public: z.boolean().default(false),
    pages: z
      .array(getTemplatePageSchema(t))
      .min(1, t('pagesMin'))
      .max(200, t('pagesMax')),
  });
};

export type TemplateBasicInfoData = Pick<
  TemplateFormData,
  'title' | 'description' | 'image_url' | 'is_public'
>;

export const getTemplateBasicInfoSchema = (
  t: (key: string) => string,
  options?: TemplateValidationOptions
) =>
  getTemplateSchema(t, options).pick({
    title: true,
    description: true,
    image_url: true,
    is_public: true,
  });

export type TemplateProgressData = {
  slot_id: string;
  status: 'missing' | 'owned' | 'duplicate';
  count: number;
};

export const getTemplateProgressSchema = (t: (key: string) => string) =>
  z.object({
    slot_id: z.string().uuid(t('slotInvalid')),
    status: z.enum(['missing', 'owned', 'duplicate'], { message: t('invalidStatus') }),
    count: z.number().int(t('countInt')).min(0, t('countMin')).max(999, t('countMax')),
  });
