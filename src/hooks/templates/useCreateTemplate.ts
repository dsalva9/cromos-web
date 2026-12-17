import { useState } from 'react';
import { useSupabaseClient } from '@/components/providers/SupabaseProvider';
import { toast } from 'sonner';
import { logger } from '@/lib/logger';
import type { Json } from '@/types/database';
import {
  isTemplateCategory,
  type ItemFieldDefinition,
  type TemplateCategory,
} from '@/types/v1.6.0';

export interface TemplateSlotInput {
  id?: number;
  slot_number?: number;
  slot_variant?: string | null;
  global_number?: number | null;
  label?: string | null;
  is_special?: boolean;
  data: Record<string, string | number | boolean>;
}

export interface TemplatePageInput {
  id?: number;
  title: string;
  type: 'team' | 'special';
  slots: TemplateSlotInput[];
}

export interface TemplateCreateInput {
  title: string;
  description: string;
  image_url: string;
  is_public: boolean;
  category?: TemplateCategory;
  item_schema?: ItemFieldDefinition[];
  pages: TemplatePageInput[];
}

function getNumberOrNull(val: unknown, allowZero = true): number | null {
  if (typeof val === 'number' && Number.isInteger(val)) {
    if (allowZero ? val >= 0 : val > 0) return val;
    return null;
  }
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val.trim());
    if (Number.isInteger(parsed) && (allowZero ? parsed >= 0 : parsed > 0)) {
      return parsed;
    }
  }
  return null;
}

export function buildSaveTemplatePagesPayload(pages: TemplatePageInput[]): Json {
  return pages.map(page => {
    const payloadPage: Record<string, Json> = {
      title: page.title.trim(),
      type: page.type === 'special' ? 'special' : 'team',
      slots: (Array.isArray(page.slots) ? page.slots : []).map((slot, slotIdx) => {
        const slotData = slot.data || {};

        const rawVariant =
          slot.slot_variant !== undefined
            ? slot.slot_variant
            : typeof slotData.slot_variant === 'string'
              ? slotData.slot_variant
              : null;
        const normalizedVariant =
          typeof rawVariant === 'string' && rawVariant.trim() !== ''
            ? rawVariant.trim().toUpperCase()
            : null;

        const slotNumber =
          getNumberOrNull(slot.slot_number, false) ??
          getNumberOrNull(slotData.slot_number, false) ??
          slotIdx + 1;

        const globalNumber =
          slot.global_number !== undefined
            ? getNumberOrNull(slot.global_number, true)
            : getNumberOrNull(slotData.global_number, true);

        const rawLabel =
          slot.label !== undefined && slot.label !== null
            ? slot.label
            : typeof slotData.label === 'string'
              ? slotData.label
              : null;
        const normalizedLabel =
          typeof rawLabel === 'string' && rawLabel.trim() !== ''
            ? rawLabel.trim()
            : null;

        const isSpecial =
          slot.is_special !== undefined
            ? Boolean(slot.is_special)
            : Boolean(slotData.is_special);

        const payloadSlot: Record<string, Json> = {
          slot_number: slotNumber,
          slot_variant: normalizedVariant,
          global_number: globalNumber,
          label: normalizedLabel,
          is_special: isSpecial,
          data: slotData as unknown as Json,
        };

        if (typeof slot.id === 'number' && Number.isInteger(slot.id) && slot.id > 0) {
          payloadSlot.id = slot.id;
        }

        return payloadSlot;
      }),
    };

    if (typeof page.id === 'number' && Number.isInteger(page.id) && page.id > 0) {
      payloadPage.id = page.id;
    }

    return payloadPage;
  });
}

export function useCreateTemplate() {
  const supabase = useSupabaseClient();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createTemplate = async (templateData: TemplateCreateInput) => {
    setLoading(true);
    setError(null);

    try {
      // Validate required fields
      if (!templateData.title.trim()) {
        throw new Error('El título es obligatorio');
      }

      if (templateData.pages.length === 0) {
        throw new Error('Debe añadir al menos una página');
      }

      // Filter out empty pages
      const validPages = templateData.pages.filter(
        page => page.title.trim() !== '' && page.slots.length > 0
      );

      if (validPages.length === 0) {
        throw new Error('Debe añadir al menos una página con cromos válidos');
      }

      const trimmedTitle = templateData.title.trim();
      const trimmedDescription = templateData.description.trim();
      const trimmedImageUrl = templateData.image_url.trim();
      const effectiveCategory: TemplateCategory = isTemplateCategory(
        templateData.category
      )
        ? templateData.category
        : 'football';

      // Step 1: Create private template shell first so a failure in Step 2
      // never leaks an empty public template into /templates or /albumes
      const createRpcArgs = {
        p_title: trimmedTitle,
        p_description: trimmedDescription || undefined,
        p_image_url: trimmedImageUrl || undefined,
        p_is_public: false,
        p_category: effectiveCategory,
      };
      const { data: templateId, error: templateError } = await supabase.rpc(
        'create_template',
        createRpcArgs
      );

      if (templateError || typeof templateId !== 'number') {
        logger.error('Template creation error:', templateError);
        throw new Error(templateError?.message || 'Error al crear la colección');
      }

      // Step 2: Persist item_schema + all pages and first-class slot fields atomically
      const pagesPayload = buildSaveTemplatePagesPayload(validPages);

      const structureRpcArgs = {
        p_template_id: templateId,
        p_title: trimmedTitle,
        p_description: trimmedDescription,
        p_image_url: trimmedImageUrl,
        p_is_public: templateData.is_public,
        p_item_schema: (templateData.item_schema || []) as unknown as Json,
        p_pages: pagesPayload,
        p_category: effectiveCategory,
      };
      const { error: structureError } = await supabase.rpc(
        'save_template_structure',
        structureRpcArgs
      );

      if (structureError) {
        logger.error('Template structure save error:', structureError);
        throw new Error(
          structureError.message || 'Error al guardar la estructura de la colección'
        );
      }

      // Step 3: Publish template
      const { error: publishError } = await supabase.rpc('publish_template', {
        p_template_id: templateId,
        p_is_public: templateData.is_public,
      });

      if (publishError) {
        logger.error('Publish error:', publishError);
        throw new Error(
          publishError.message || 'Error al publicar la colección'
        );
      }

      // Step 4: Automatically copy the template to the user's collection
      const { error: copyError } = await supabase.rpc('copy_template', {
        p_template_id: templateId,
        p_custom_title: trimmedTitle,
      });

      if (copyError) {
        logger.error('Error auto-copying template:', copyError);
        // Don't fail template creation if auto-copy fails
      }

      toast.success('¡Colección creada con éxito!');

      return templateId;
    } catch (err) {
      const errorMessage =
        err instanceof Error
          ? err.message
          : 'Error desconocido al crear la colección';
      setError(errorMessage);
      toast.error(errorMessage);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  return {
    createTemplate,
    loading,
    error,
  };
}
