'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TemplateBasicInfoForm } from './TemplateBasicInfoForm';
import { ItemSchemaBuilder } from './ItemSchemaBuilder';
import { TemplatePagesForm } from './TemplatePagesForm';
import { TemplateReviewForm } from './TemplateReviewForm';
import { ChevronLeft, ChevronRight, Check, CheckCircle } from 'lucide-react';
import {
  getTemplateBasicInfoSchema,
  type TemplateBasicInfoData,
} from '@/lib/validations/template.schemas';
import { ItemFieldDefinition } from '@/types/v1.6.0';
import {
  isTemplateCategory,
  readPreferredWorldFromStorage,
  type TemplateCategory,
} from '@/types/templates';
import { useTranslations } from 'next-intl';
import { useProfileCompletion } from '@/components/providers/ProfileCompletionProvider';

export interface WizardSlotData {
  id?: number;
  _clientKey?: string;
  slot_number?: number;
  slot_variant?: string | null;
  global_number?: number | null;
  label?: string | null;
  is_special?: boolean;
  data: Record<string, string | number | boolean>;
}

export interface WizardPageData {
  id?: number;
  _clientKey?: string;
  title: string;
  type: 'team' | 'special';
  slots: WizardSlotData[];
}

export interface TemplateData {
  title: string;
  description: string;
  image_url: string;
  is_public: boolean;
  category: TemplateCategory;
  terms_accepted?: boolean;
  item_schema?: ItemFieldDefinition[];
  pages: WizardPageData[];
}

interface TemplateCreationWizardProps {
  onSubmit: (data: TemplateData) => Promise<void>;
  isSubmitting: boolean;
  initialData?: TemplateData;
  title?: string;
  isEditMode?: boolean;
  copiesCount?: number;
}

export function TemplateCreationWizard({
  onSubmit,
  isSubmitting,
  initialData,
  title,
  isEditMode,
  copiesCount = 0,
}: TemplateCreationWizardProps) {
  const t = useTranslations('templates.wizard');
  const tValidations = useTranslations('validations');
  const { isAdmin, loading: profileLoading, initialFetchDone } = useProfileCompletion();

  const effectiveEditMode = isEditMode ?? Boolean(initialData);
  const defaultTitle = title || t('title');
  const [currentStep, setCurrentStep] = useState(0);
  const [visibilityTouched, setVisibilityTouched] = useState(false);
  const [attempted, setAttempted] = useState<{
    basic: boolean;
    schema: boolean;
    pages: boolean;
  }>({
    basic: false,
    schema: false,
    pages: false,
  });

  const [templateData, setTemplateData] = useState<TemplateData>(() => {
    if (initialData) return initialData;
    const storedWorld = readPreferredWorldFromStorage();
    const defaultCategory: TemplateCategory =
      storedWorld && storedWorld !== 'all' && isTemplateCategory(storedWorld)
        ? storedWorld
        : 'football';
    return {
      title: '',
      description: '',
      image_url: '',
      is_public: !profileLoading && initialFetchDone ? isAdmin : false,
      category: defaultCategory,
      terms_accepted: false,
      item_schema: [],
      pages: [],
    };
  });

  // Sync default is_public once profile loading finishes for NEW templates
  // (non-admins default to false, admins default to true) unless manually toggled.
  useEffect(() => {
    if (!initialData && !profileLoading && initialFetchDone && !visibilityTouched) {
      setTemplateData(prev =>
        prev.is_public === isAdmin ? prev : { ...prev, is_public: isAdmin }
      );
    }
  }, [initialData, profileLoading, initialFetchDone, isAdmin, visibilityTouched]);

  const steps = [
    { title: t('steps.basic.title'), description: t('steps.basic.desc') },
    { title: t('steps.schema.title'), description: t('steps.schema.desc') },
    { title: t('steps.pages.title'), description: t('steps.pages.desc') },
    { title: t('steps.review.title'), description: t('steps.review.desc') },
  ];

  const updateTemplateData = useCallback((stepData: Partial<TemplateData>) => {
    if ('is_public' in stepData) {
      setVisibilityTouched(true);
    }
    setTemplateData(prev => ({ ...prev, ...stepData }));
  }, []);

  const basicInfoSchema = useMemo(
    () =>
      getTemplateBasicInfoSchema(tValidations as (key: string) => string, {
        isEditMode: effectiveEditMode,
      }),
    [tValidations, effectiveEditMode]
  );

  const basicInfoErrors = useMemo(() => {
    const result = basicInfoSchema.safeParse({
      title: templateData.title,
      description: templateData.description,
      image_url: templateData.image_url,
      is_public: templateData.is_public,
    });
    if (result.success) {
      return {} as Partial<Record<keyof TemplateBasicInfoData, string>>;
    }
    const errors: Partial<Record<keyof TemplateBasicInfoData, string>> = {};
    for (const issue of result.error.issues) {
      const path = issue.path?.[0] as keyof TemplateBasicInfoData | undefined;
      if (path) errors[path] = issue.message;
    }
    return errors;
  }, [
    templateData.title,
    templateData.description,
    templateData.image_url,
    templateData.is_public,
    basicInfoSchema,
  ]);

  // Fast O(N) structural, uniqueness & schema validation so 1,075-slot albums stay responsive
  const pagesValidation = useMemo(() => {
    const pages = templateData.pages;
    if (!pages || pages.length === 0) {
      return { valid: false, detail: tValidations('pagesMin') };
    }
    if (pages.length > 200) {
      return { valid: false, detail: tValidations('pagesMax') };
    }

    const labelAliases = new Set(['nombre', 'name', 'titulo', 'title', 'label']);
    const numberAliases = new Set(['numero', 'number', 'num', 'n', 'nro']);
    const normalizeField = (name: string) =>
      name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

    const requiredFields =
      templateData.item_schema && templateData.item_schema.length > 0
        ? templateData.item_schema
            .filter(f => f.required)
            .map(f => ({ name: f.name, norm: normalizeField(f.name) }))
        : [];

    const seenGlobalNumbers = new Set<number>();

    for (const page of pages) {
      const trimmedTitle = page.title.trim();
      if (trimmedTitle.length < 1) {
        return { valid: false, detail: tValidations('pageTitleRequired') };
      }
      if (page.title.length > 100) {
        return { valid: false, detail: tValidations('pageTitleMax') };
      }
      if (page.type !== 'team' && page.type !== 'special') {
        return { valid: false, detail: tValidations('pageTypeInvalid') };
      }
      if (!page.slots || page.slots.length < 1) {
        return { valid: false, detail: tValidations('slotsMin') };
      }
      if (page.slots.length > 1000) {
        return { valid: false, detail: tValidations('slotsMax') };
      }

      const seenPageSlotKeys = new Set<string>();

      for (let slotIdx = 0; slotIdx < page.slots.length; slotIdx += 1) {
        const slot = page.slots[slotIdx];
        if (
          slot.slot_number !== undefined &&
          (!Number.isInteger(slot.slot_number) || slot.slot_number < 1)
        ) {
          return { valid: false, detail: tValidations('slotInvalid') };
        }
        const rawVariant =
          slot.slot_variant !== undefined && slot.slot_variant !== null
            ? slot.slot_variant.trim()
            : '';
        if (rawVariant !== '' && !/^[A-Z]$/.test(rawVariant)) {
          return { valid: false, detail: tValidations('slotVariantFormat') };
        }
        if (
          slot.global_number !== undefined &&
          slot.global_number !== null &&
          (!Number.isInteger(slot.global_number) || slot.global_number < 0)
        ) {
          return { valid: false, detail: tValidations('slotInvalid') };
        }

        // Reject duplicate (slot_number, slot_variant) within the same page
        const effectiveSlotNum = slot.slot_number ?? slotIdx + 1;
        const pageSlotKey = `${effectiveSlotNum}::${rawVariant.toUpperCase()}`;
        if (seenPageSlotKeys.has(pageSlotKey)) {
          return {
            valid: false,
            detail: `${trimmedTitle}: #${effectiveSlotNum}${rawVariant.toUpperCase()} (${tValidations('slotInvalid')})`,
          };
        }
        seenPageSlotKeys.add(pageSlotKey);

        // Reject duplicate global_number across all pages
        if (slot.global_number !== undefined && slot.global_number !== null) {
          if (seenGlobalNumbers.has(slot.global_number)) {
            return {
              valid: false,
              detail: `Global #${slot.global_number} (${tValidations('slotInvalid')})`,
            };
          }
          seenGlobalNumbers.add(slot.global_number);
        }

        if (requiredFields.length > 0) {
          const slotData = slot.data || {};
          for (const field of requiredFields) {
            const value = slotData[field.name];
            const isEmpty =
              value === undefined ||
              value === null ||
              value === '' ||
              (typeof value === 'number' && Number.isNaN(value));

            if (isEmpty) {
              // Allow first-class label/slot_number to satisfy Nombre/Número schema aliases
              if (
                labelAliases.has(field.norm) &&
                typeof slot.label === 'string' &&
                slot.label.trim() !== ''
              ) {
                continue;
              }
              if (numberAliases.has(field.norm) && effectiveSlotNum > 0) {
                continue;
              }
              return { valid: false, detail: undefined };
            }
          }
        }
      }
    }

    return { valid: true, detail: undefined };
  }, [templateData.pages, templateData.item_schema, tValidations]);

  const pagesStepValid = pagesValidation.valid;

  const canGoNext = () => {
    switch (currentStep) {
      case 0:
        return Object.keys(basicInfoErrors).length === 0;
      case 1:
        // Item schema step - can always proceed (schema is optional)
        return true;
      case 2:
        return pagesStepValid;
      case 3:
        // If template is public, terms must be accepted
        if (templateData.is_public) {
          return templateData.terms_accepted === true;
        }
        return true;
      default:
        return false;
    }
  };

  const handleNext = () => {
    if (currentStep === 0) setAttempted(prev => ({ ...prev, basic: true }));
    if (currentStep === 1) setAttempted(prev => ({ ...prev, schema: true }));
    if (currentStep === 2) setAttempted(prev => ({ ...prev, pages: true }));
    if (!canGoNext()) return;
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handlePrevious = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleStepClick = (targetStep: number) => {
    if (targetStep === currentStep) return;
    if (targetStep < currentStep) {
      setCurrentStep(targetStep);
      return;
    }
    if (!effectiveEditMode) return;
    if (Object.keys(basicInfoErrors).length > 0) {
      setAttempted(prev => ({ ...prev, basic: true }));
      return;
    }
    if (targetStep === 3 && !pagesStepValid) {
      setAttempted(prev => ({ ...prev, pages: true }));
      return;
    }
    setCurrentStep(targetStep);
  };

  const handleSubmit = async () => {
    setAttempted({ basic: true, schema: true, pages: true });
    if (Object.keys(basicInfoErrors).length > 0 || !pagesStepValid) return;
    await onSubmit(templateData);
  };

  return (
    <div className="max-w-4xl mx-auto">
      {/* Progress Stepper */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          {steps.map((step, index) => {
            const clickable = effectiveEditMode || index < currentStep;
            return (
              <div key={index} className="flex items-center flex-1">
                <button
                  type="button"
                  onClick={() => handleStepClick(index)}
                  disabled={!clickable && index !== currentStep}
                  className={`flex flex-col items-center flex-1 bg-transparent border-0 p-0 ${
                    clickable ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  {/* Step Circle */}
                  <div
                    className={`flex items-center justify-center rounded-full transition-all duration-300 ${
                      index < currentStep
                        ? 'w-12 h-12 bg-green-400'
                        : index === currentStep
                          ? 'w-14 h-14 bg-yellow-400 animate-pulse shadow-lg shadow-yellow-400/50'
                          : 'w-10 h-10 bg-slate-600'
                    }`}
                  >
                    {index < currentStep ? (
                      <CheckCircle className="h-6 w-6 text-white" />
                    ) : (
                      <span
                        className={`font-bold ${
                          index === currentStep
                            ? 'text-lg text-black'
                            : 'text-sm text-white'
                        }`}
                      >
                        {index + 1}
                      </span>
                    )}
                  </div>

                  {/* Step Label - Hidden on mobile, visible on desktop */}
                  <div className="mt-2 text-center hidden md:block">
                    <p
                      className={`text-sm font-medium ${
                        index < currentStep
                          ? 'text-green-400'
                          : index === currentStep
                            ? 'text-yellow-400'
                            : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {step.title}
                    </p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                      {step.description}
                    </p>
                  </div>
                </button>

                {/* Connecting Line */}
                {index < steps.length - 1 && (
                  <div className="flex-1 h-1 mx-2 -mt-8 md:mt-0 relative">
                    <div className="absolute inset-0 bg-slate-600 rounded" />
                    {index < currentStep && (
                      <div className="absolute inset-0 bg-gradient-to-r from-green-400 to-yellow-400 rounded transition-all duration-500" />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Mobile step labels */}
        <div className="md:hidden text-center mt-4">
          <p className="text-base font-semibold text-yellow-400">
            {steps[currentStep].title}
          </p>
          <p className="text-sm text-slate-400 mt-1">
            {steps[currentStep].description}
          </p>
        </div>
      </div>

      {/* Step Content */}
      <Card className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white">
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>
              {defaultTitle} - {steps[currentStep].title}
            </span>
            <span className="text-sm font-normal text-gray-600 dark:text-gray-400">
              {t('stepProgress', { current: currentStep + 1, total: steps.length })}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {/* Validation summary */}
          {currentStep === 0 &&
            attempted.basic &&
            Object.keys(basicInfoErrors).length > 0 && (
              <div
                className="mb-4 rounded border border-red-500 bg-red-50 dark:bg-red-900/30 p-3 text-sm text-red-800 dark:text-red-200"
                role="alert"
              >
                <p className="font-semibold mb-1">{t('errors.basicTitle')}</p>
                <ul className="list-disc pl-5">
                  {Object.entries(basicInfoErrors).map(([field, msg]) => (
                    <li key={field}>{msg}</li>
                  ))}
                </ul>
              </div>
            )}
          {currentStep === 2 && attempted.pages && !pagesStepValid && (
            <div
              className="mb-4 rounded border border-red-500 bg-red-50 dark:bg-red-900/30 p-3 text-sm text-red-800 dark:text-red-200"
              role="alert"
            >
              <p className="font-semibold">{t('errors.pagesTitle')}</p>
              {pagesValidation.detail ? (
                <p className="mt-1">{pagesValidation.detail}</p>
              ) : (
                <>
                  <p>{t('errors.pagesRule1')}</p>
                  <p>{t('errors.pagesRule2')}</p>
                </>
              )}
            </div>
          )}
          {currentStep === 3 &&
            templateData.is_public &&
            !templateData.terms_accepted && (
              <div
                className="mb-4 rounded border border-red-500 dark:border-red-400 bg-red-50 dark:bg-red-900/30 p-3 text-sm text-red-800 dark:text-red-200"
                role="alert"
              >
                <p className="font-semibold">{t('errors.termsRequired')}</p>
              </div>
            )}

          {currentStep === 0 && (
            <TemplateBasicInfoForm
              data={templateData}
              onChange={updateTemplateData}
              errors={attempted.basic ? basicInfoErrors : undefined}
              isEditMode={effectiveEditMode}
              isAdmin={isAdmin}
            />
          )}
          {currentStep === 1 && (
            <ItemSchemaBuilder
              schema={templateData.item_schema || []}
              onChange={schema => updateTemplateData({ item_schema: schema })}
              pages={templateData.pages}
            />
          )}
          {currentStep === 2 && (
            <TemplatePagesForm
              data={templateData}
              onChange={updateTemplateData}
              itemSchema={templateData.item_schema}
              isEditMode={effectiveEditMode}
              copiesCount={copiesCount}
            />
          )}
          {currentStep === 3 && (
            <TemplateReviewForm
              data={templateData}
              onChange={updateTemplateData}
              isEditMode={effectiveEditMode}
              isAdmin={isAdmin}
            />
          )}

          {/* Navigation */}
          <div className="flex justify-between mt-8">
            <Button
              type="button"
              variant="outline"
              onClick={handlePrevious}
              disabled={currentStep === 0}
              className="text-gray-900 dark:text-white border-gray-200 dark:border-gray-700"
            >
              <ChevronLeft className="mr-2 h-4 w-4" />
              {t('buttons.previous')}
            </Button>

            {currentStep < steps.length - 1 ? (
              <Button
                type="button"
                onClick={handleNext}
                disabled={!canGoNext()}
                className="bg-gold text-black hover:bg-gold-light"
              >
                {t('buttons.next')}
                <ChevronRight className="ml-2 h-4 w-4" />
              </Button>
            ) : (
              <Button
                type="button"
                onClick={handleSubmit}
                disabled={isSubmitting || !canGoNext()}
                className="bg-gold text-black hover:bg-gold-light"
              >
                {isSubmitting ? t('buttons.creating') : t('buttons.submit')}
                <Check className="ml-2 h-4 w-4" />
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
