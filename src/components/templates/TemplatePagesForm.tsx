'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Plus,
  Trash2,
  ChevronDown,
  ChevronRight,
  Upload,
  Wand2,
  Sparkles,
} from 'lucide-react';
import { ItemFieldDefinition } from '@/types/v1.6.0';
import { DynamicFieldsEditor } from './DynamicFieldsEditor';
import { TemplateBulkImportModal } from './TemplateBulkImportModal';
import { useTranslations } from 'next-intl';
import type { WizardPageData, WizardSlotData } from './TemplateCreationWizard';

interface TemplatePagesFormProps {
  data: {
    pages: WizardPageData[];
  };
  onChange: (data: { pages: WizardPageData[] }) => void;
  itemSchema?: ItemFieldDefinition[];
  isEditMode?: boolean;
  copiesCount?: number;
}

let clientKeySeq = 0;
function nextClientKey(prefix: string): string {
  clientKeySeq += 1;
  return `${prefix}-${clientKeySeq}`;
}

function getPageKey(page: WizardPageData, fallbackIndex: number): string {
  if (page.id != null) return `page-id-${page.id}`;
  if (page._clientKey) return page._clientKey;
  return `page-idx-${fallbackIndex}`;
}

function getSlotKey(slot: WizardSlotData, fallbackIndex: number): string {
  if (slot.id != null) return `slot-id-${slot.id}`;
  if (slot._clientKey) return slot._clientKey;
  return `slot-idx-${fallbackIndex}`;
}

function getNextSlotNumber(slots: WizardSlotData[]): number {
  let maxNum = 0;
  for (let i = 0; i < slots.length; i += 1) {
    const n = slots[i].slot_number ?? i + 1;
    if (n > maxNum) maxNum = n;
  }
  return maxNum + 1;
}

function isUntouchedPlaceholderPage(slots: WizardSlotData[]): boolean {
  if (slots.length !== 1) return false;
  const s = slots[0];
  return (
    s.id === undefined &&
    (!s.label || s.label.trim() === '') &&
    (s.global_number === undefined || s.global_number === null) &&
    (!s.slot_variant || s.slot_variant.trim() === '') &&
    !s.is_special &&
    Object.keys(s.data || {}).length === 0
  );
}

function isLabelAliasKey(key: string): boolean {
  const norm = key
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  return norm === 'nombre' || norm === 'name';
}

interface SlotRowProps {
  pageIndex: number;
  slotIndex: number;
  slot: WizardSlotData;
  itemSchema?: ItemFieldDefinition[];
  schemaFieldNames: Set<string>;
  labels: {
    slotNumber: string;
    slotVariant: string;
    globalNumber: string;
    slotLabel: string;
    isSpecial: string;
  };
  onUpdateSlot: (pageIndex: number, slotIndex: number, nextSlot: WizardSlotData) => void;
  onDeleteSlot: (pageIndex: number, slotIndex: number) => void;
}

const SlotRow = React.memo(function SlotRow({
  pageIndex,
  slotIndex,
  slot,
  itemSchema,
  schemaFieldNames,
  labels,
  onUpdateSlot,
  onDeleteSlot,
}: SlotRowProps) {
  const slotIdPrefix = `slot-${pageIndex}-${slot.id ?? slot._clientKey ?? slotIndex}`;
  const variantValue = slot.slot_variant ?? '';
  const variantInvalid =
    variantValue.trim() !== '' && !/^[A-Z]$/.test(variantValue.trim());

  // Collect extra metadata keys in slot.data that aren't in itemSchema (e.g. `code` on Mundial ID 73)
  const extraDataEntries = useMemo(() => {
    const entries = Object.entries(slot.data || {});
    return entries.filter(([key, val]) => {
      if (schemaFieldNames.has(key)) return false;
      return val !== '' && val !== null && val !== undefined;
    });
  }, [slot.data, schemaFieldNames]);

  return (
    <div className="rounded-lg p-3 border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/70 space-y-3">
      {/* First-class slot fields (always editable even when itemSchema is empty) */}
      <div className="flex flex-wrap items-end gap-2.5">
        {/* Slot # */}
        <div className="w-[74px] space-y-1">
          <Label
            htmlFor={`${slotIdPrefix}-num`}
            className="text-xs text-gray-600 dark:text-gray-400"
          >
            {labels.slotNumber}
          </Label>
          <Input
            id={`${slotIdPrefix}-num`}
            type="number"
            min={1}
            inputMode="numeric"
            value={slot.slot_number ?? slotIndex + 1}
            onChange={e => {
              const raw = e.target.value;
              const parsed = raw === '' ? undefined : parseInt(raw, 10);
              onUpdateSlot(pageIndex, slotIndex, {
                ...slot,
                slot_number: parsed !== undefined && !Number.isNaN(parsed) ? parsed : undefined,
              });
            }}
            className="h-9 px-2 text-sm bg-gray-50 dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
          />
        </div>

        {/* Variant (A-Z) */}
        <div className="w-[68px] space-y-1">
          <Label
            htmlFor={`${slotIdPrefix}-var`}
            className="text-xs text-gray-600 dark:text-gray-400"
          >
            {labels.slotVariant}
          </Label>
          <Input
            id={`${slotIdPrefix}-var`}
            type="text"
            maxLength={1}
            placeholder="A-Z"
            value={variantValue}
            onChange={e => {
              const upper = e.target.value.trim().toUpperCase().slice(0, 1);
              onUpdateSlot(pageIndex, slotIndex, {
                ...slot,
                slot_variant: upper === '' ? null : upper,
              });
            }}
            className={`h-9 px-2 text-sm text-center uppercase bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white ${
              variantInvalid
                ? 'border-red-500 focus-visible:ring-red-500'
                : 'border-gray-200 dark:border-gray-700'
            }`}
          />
        </div>

        {/* Global # */}
        <div className="w-[90px] space-y-1">
          <Label
            htmlFor={`${slotIdPrefix}-global`}
            className="text-xs text-gray-600 dark:text-gray-400"
          >
            {labels.globalNumber}
          </Label>
          <Input
            id={`${slotIdPrefix}-global`}
            type="number"
            min={0}
            inputMode="numeric"
            placeholder="—"
            value={slot.global_number ?? ''}
            onChange={e => {
              const raw = e.target.value;
              if (raw === '') {
                onUpdateSlot(pageIndex, slotIndex, {
                  ...slot,
                  global_number: null,
                });
              } else {
                const parsed = parseInt(raw, 10);
                onUpdateSlot(pageIndex, slotIndex, {
                  ...slot,
                  global_number: !Number.isNaN(parsed) ? parsed : null,
                });
              }
            }}
            className="h-9 px-2 text-sm bg-gray-50 dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
          />
        </div>

        {/* Name / Label */}
        <div className="flex-1 min-w-[160px] space-y-1">
          <Label
            htmlFor={`${slotIdPrefix}-label`}
            className="text-xs text-gray-600 dark:text-gray-400"
          >
            {labels.slotLabel}
          </Label>
          <Input
            id={`${slotIdPrefix}-label`}
            type="text"
            value={slot.label ?? ''}
            onChange={e => {
              const nextLabel = e.target.value;
              const currentData = slot.data || {};
              const existingAliasKeys = Object.keys(currentData).filter(
                isLabelAliasKey
              );
              // Only update an already-existing Nombre/Name key in slot.data; never inject new keys
              if (existingAliasKeys.length > 0) {
                const nextData = { ...currentData };
                for (const key of existingAliasKeys) {
                  nextData[key] = nextLabel;
                }
                onUpdateSlot(pageIndex, slotIndex, {
                  ...slot,
                  label: nextLabel,
                  data: nextData,
                });
              } else {
                onUpdateSlot(pageIndex, slotIndex, {
                  ...slot,
                  label: nextLabel,
                });
              }
            }}
            className="h-9 text-sm bg-gray-50 dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
          />
        </div>

        {/* Special Checkbox */}
        <div className="flex items-center gap-2 h-9 px-2 rounded-md border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
          <Checkbox
            id={`${slotIdPrefix}-special`}
            checked={Boolean(slot.is_special)}
            onCheckedChange={checked =>
              onUpdateSlot(pageIndex, slotIndex, {
                ...slot,
                is_special: checked === true,
              })
            }
          />
          <Label
            htmlFor={`${slotIdPrefix}-special`}
            className="text-xs font-medium text-gray-800 dark:text-gray-200 cursor-pointer flex items-center gap-1"
          >
            <Sparkles className="h-3.5 w-3.5 text-gold" />
            {labels.isSpecial}
          </Label>
        </div>

        {/* Delete Slot */}
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => onDeleteSlot(pageIndex, slotIndex)}
          className="h-9 w-9 shrink-0 text-red-500 border-red-300 dark:border-red-800 hover:bg-red-500 hover:text-white"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      {/* Extra preserved slot.data keys not in itemSchema (e.g. `code` on Mundial ID 73) */}
      {extraDataEntries.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {extraDataEntries.map(([key, val]) => (
            <span
              key={key}
              className="inline-flex items-center rounded bg-gray-100 dark:bg-gray-900 px-2 py-0.5 text-[11px] text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-700 font-mono"
            >
              {key}: {String(val)}
            </span>
          ))}
        </div>
      )}

      {/* Custom item_schema Dynamic Fields (preserves all extra keys in slot.data) */}
      {itemSchema && itemSchema.length > 0 && (
        <div className="pt-2 border-t border-gray-100 dark:border-gray-700/60">
          <DynamicFieldsEditor
            schema={itemSchema}
            data={slot.data || {}}
            onChange={newData => {
              const prevData = slot.data || {};
              const mergedData = { ...prevData, ...newData };
              let nextLabel = slot.label;

              // If user edits a Nombre/Name field in DynamicFieldsEditor, keep slot.label in sync
              // whenever slot.label was empty or matched the previous value
              for (const key of Object.keys(newData)) {
                if (isLabelAliasKey(key) && newData[key] !== prevData[key]) {
                  const prevVal =
                    typeof prevData[key] === 'string' ? String(prevData[key]) : '';
                  const nextVal =
                    typeof newData[key] === 'string' ? String(newData[key]) : '';
                  if (!slot.label || slot.label === prevVal) {
                    nextLabel = nextVal;
                  }
                }
              }

              onUpdateSlot(pageIndex, slotIndex, {
                ...slot,
                label: nextLabel,
                data: mergedData,
              });
            }}
            idPrefix={slotIdPrefix}
          />
        </div>
      )}
    </div>
  );
});

interface QuickFillPopoverProps {
  existingSlotsCount: number;
  defaultFrom: number;
  onAppendSlots: (slots: WizardSlotData[]) => void;
}

function QuickFillPopover({
  existingSlotsCount,
  defaultFrom,
  onAppendSlots,
}: QuickFillPopoverProps) {
  const t = useTranslations('templates.wizard.pagesForm');
  const [open, setOpen] = useState(false);
  const [fromNum, setFromNum] = useState(String(defaultFrom));
  const [toNum, setToNum] = useState(String(defaultFrom + 19));
  const [pasteText, setPasteText] = useState('');

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setFromNum(String(defaultFrom));
      setToNum(String(defaultFrom + 19));
    }
    setOpen(nextOpen);
  };

  const remainingCapacity = Math.max(0, 1000 - existingSlotsCount);

  const handleApplyRange = () => {
    const start = parseInt(fromNum, 10);
    const end = parseInt(toNum, 10);
    if (Number.isNaN(start) || Number.isNaN(end) || start < 1 || end < start) {
      return;
    }
    const count = Math.min(end - start + 1, remainingCapacity);
    if (count <= 0) return;

    const generated: WizardSlotData[] = [];
    for (let i = 0; i < count; i += 1) {
      generated.push({
        _clientKey: nextClientKey('slot'),
        slot_number: start + i,
        slot_variant: null,
        global_number: null,
        label: '',
        is_special: false,
        data: {},
      });
    }

    onAppendSlots(generated);
    setOpen(false);
  };

  const handleApplyPaste = () => {
    const lines = pasteText
      .split(/\r\n|\n|\r/)
      .map(l => l.trim())
      .filter(Boolean)
      .slice(0, remainingCapacity);

    if (lines.length === 0) return;

    let nextNumber = defaultFrom;
    const generated: WizardSlotData[] = lines.map(line => {
      // Match patterns: "12 - Name", "12A - Name", "12;Name", "12\tName", "12, Name"
      const match = /^(\d+)([A-Za-z])?\s*(?:[-–—;,\t])\s*(.+)$/.exec(line);
      if (match) {
        const parsedNum = parseInt(match[1], 10);
        const variant = match[2] ? match[2].toUpperCase() : null;
        const label = match[3].trim();
        const slotNumber = parsedNum > 0 ? parsedNum : nextNumber;
        nextNumber = Math.max(nextNumber, slotNumber) + 1;
        return {
          _clientKey: nextClientKey('slot'),
          slot_number: slotNumber,
          slot_variant: variant,
          global_number: null,
          label,
          is_special: false,
          data: {},
        };
      }

      const slotNumber = nextNumber;
      nextNumber += 1;
      return {
        _clientKey: nextClientKey('slot'),
        slot_number: slotNumber,
        slot_variant: null,
        global_number: null,
        label: line,
        is_special: false,
        data: {},
      };
    });

    onAppendSlots(generated);
    setPasteText('');
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={remainingCapacity <= 0}
          className="text-gray-900 dark:text-white border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800"
        >
          <Wand2 className="mr-1.5 h-4 w-4 text-gold" />
          {t('quickFillBtn')}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-80 sm:w-96 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white shadow-xl"
      >
        <Tabs defaultValue="range" className="w-full">
          <TabsList className="w-full grid grid-cols-2 mb-3">
            <TabsTrigger value="range" className="text-xs">
              {t('quickFillRangeTab')}
            </TabsTrigger>
            <TabsTrigger value="paste" className="text-xs">
              {t('quickFillPasteTab')}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="range" className="space-y-3 mt-0">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">{t('quickFillFrom')}</Label>
                <Input
                  type="number"
                  min={1}
                  value={fromNum}
                  onChange={e => setFromNum(e.target.value)}
                  className="h-9 bg-gray-50 dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{t('quickFillTo')}</Label>
                <Input
                  type="number"
                  min={1}
                  value={toNum}
                  onChange={e => setToNum(e.target.value)}
                  className="h-9 bg-gray-50 dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                />
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={handleApplyRange}
              className="w-full bg-gold text-black hover:bg-gold-light font-semibold"
            >
              {t('quickFillApply')}
            </Button>
          </TabsContent>

          <TabsContent value="paste" className="space-y-3 mt-0">
            <Textarea
              value={pasteText}
              onChange={e => setPasteText(e.target.value)}
              placeholder={t('quickFillPastePlaceholder')}
              rows={5}
              className="text-xs font-mono bg-gray-50 dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
            />
            <Button
              type="button"
              size="sm"
              onClick={handleApplyPaste}
              disabled={!pasteText.trim()}
              className="w-full bg-gold text-black hover:bg-gold-light font-semibold"
            >
              {t('quickFillApply')}
            </Button>
          </TabsContent>
        </Tabs>
      </PopoverContent>
    </Popover>
  );
}

export function TemplatePagesForm({
  data,
  onChange,
  itemSchema,
  isEditMode = false,
  copiesCount = 0,
}: TemplatePagesFormProps) {
  const t = useTranslations('templates.wizard.pagesForm');
  const [newPageTitle, setNewPageTitle] = useState('');
  const [newPageType, setNewPageType] = useState<'team' | 'special'>('team');
  const [bulkImportOpen, setBulkImportOpen] = useState(false);

  // Collapse pages by default when total slots > 60 so 600–1,075 slot albums open instantly
  const [expandedPages, setExpandedPages] = useState<Record<string, boolean>>(() => {
    const initialTotalSlots = data.pages.reduce((sum, p) => sum + p.slots.length, 0);
    if (initialTotalSlots > 60) {
      return {};
    }
    const initialMap: Record<string, boolean> = {};
    data.pages.forEach((p, idx) => {
      initialMap[getPageKey(p, idx)] = true;
    });
    return initialMap;
  });

  const schemaFieldNames = useMemo(
    () => new Set((itemSchema || []).map(f => f.name)),
    [itemSchema]
  );

  const slotLabels = useMemo(
    () => ({
      slotNumber: t('slotNumber'),
      slotVariant: t('slotVariant'),
      globalNumber: t('globalNumber'),
      slotLabel: t('slotLabel'),
      isSpecial: t('isSpecial'),
    }),
    [t]
  );

  const togglePageExpanded = useCallback((pageKey: string) => {
    setExpandedPages(prev => ({
      ...prev,
      [pageKey]: !prev[pageKey],
    }));
  }, []);

  const addPage = () => {
    const trimmed = newPageTitle.trim();
    if (!trimmed) return;

    const pageClientKey = nextClientKey('page');
    const newPage: WizardPageData = {
      _clientKey: pageClientKey,
      title: trimmed,
      type: newPageType,
      slots: [
        {
          _clientKey: nextClientKey('slot'),
          slot_number: 1,
          slot_variant: null,
          global_number: null,
          label: '',
          is_special: false,
          data: {},
        },
      ],
    };

    onChange({
      pages: [...data.pages, newPage],
    });
    setExpandedPages(prev => ({ ...prev, [pageClientKey]: true }));
    setNewPageTitle('');
    setNewPageType('team');
  };

  const updatePage = useCallback(
    (index: number, nextPage: WizardPageData) => {
      onChange({
        pages: data.pages.map((p, i) => (i === index ? nextPage : p)),
      });
    },
    [data.pages, onChange]
  );

  const deletePage = useCallback(
    (index: number) => {
      onChange({
        pages: data.pages.filter((_, i) => i !== index),
      });
    },
    [data.pages, onChange]
  );

  const addSlot = useCallback(
    (pageIndex: number) => {
      onChange({
        pages: data.pages.map((page, idx) => {
          if (idx !== pageIndex) return page;
          const nextNum = getNextSlotNumber(page.slots);
          return {
            ...page,
            slots: [
              ...page.slots,
              {
                _clientKey: nextClientKey('slot'),
                slot_number: nextNum,
                slot_variant: null,
                global_number: null,
                label: '',
                is_special: false,
                data: {},
              },
            ],
          };
        }),
      });
    },
    [data.pages, onChange]
  );

  const appendSlotsToPage = useCallback(
    (pageIndex: number, newSlots: WizardSlotData[]) => {
      if (newSlots.length === 0) return;
      onChange({
        pages: data.pages.map((page, idx) => {
          if (idx !== pageIndex) return page;
          if (isUntouchedPlaceholderPage(page.slots)) {
            return { ...page, slots: newSlots };
          }
          return { ...page, slots: [...page.slots, ...newSlots] };
        }),
      });
    },
    [data.pages, onChange]
  );

  const updateSlot = useCallback(
    (pageIndex: number, slotIndex: number, nextSlot: WizardSlotData) => {
      onChange({
        pages: data.pages.map((page, pIdx) => {
          if (pIdx !== pageIndex) return page;
          return {
            ...page,
            slots: page.slots.map((s, sIdx) => (sIdx === slotIndex ? nextSlot : s)),
          };
        }),
      });
    },
    [data.pages, onChange]
  );

  const deleteSlot = useCallback(
    (pageIndex: number, slotIndex: number) => {
      onChange({
        pages: data.pages.map((page, pIdx) => {
          if (pIdx !== pageIndex) return page;
          return {
            ...page,
            slots: page.slots.filter((_, sIdx) => sIdx !== slotIndex),
          };
        }),
      });
    },
    [data.pages, onChange]
  );

  const handleBulkImportApply = useCallback(
    (nextPages: WizardPageData[]) => {
      onChange({ pages: nextPages });
      const total = nextPages.reduce((sum, p) => sum + p.slots.length, 0);
      if (total > 60) {
        // Keep large imported albums collapsed for instant responsiveness
        setExpandedPages({});
      } else {
        const nextExpanded: Record<string, boolean> = {};
        nextPages.forEach((p, idx) => {
          nextExpanded[getPageKey(p, idx)] = true;
        });
        setExpandedPages(nextExpanded);
      }
    },
    [onChange]
  );

  return (
    <div className="space-y-6">
      {/* Add New Page + Bulk Import Trigger */}
      <Card className="bg-gray-50 dark:bg-gray-900 border-gray-200 dark:border-gray-700">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <CardTitle className="text-gray-900 dark:text-white">
            {t('addNewPage')}
          </CardTitle>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setBulkImportOpen(true)}
            className="border-gold text-gray-900 dark:text-white hover:bg-gold hover:text-black font-semibold self-start sm:self-auto"
          >
            <Upload className="mr-2 h-4 w-4" />
            {t('bulkImportBtn')}
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="new-page-title" className="text-gray-900 dark:text-white">
                {t('pageTitle')}
              </Label>
              <Input
                id="new-page-title"
                value={newPageTitle}
                onChange={e => setNewPageTitle(e.target.value)}
                placeholder={t('pageTitlePlaceholder')}
                className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
              />
            </div>
            <div className="space-y-2">
              <Label>{t('pageType')}</Label>
              <RadioGroup
                value={newPageType}
                onValueChange={value =>
                  setNewPageType(value as 'team' | 'special')
                }
                className="flex items-center gap-6 pt-1"
              >
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="team" id="new-page-type-team" />
                  <Label htmlFor="new-page-type-team" className="text-gray-900 dark:text-white cursor-pointer">
                    {t('typeTeam')}
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="special" id="new-page-type-special" />
                  <Label htmlFor="new-page-type-special" className="text-gray-900 dark:text-white cursor-pointer">
                    {t('typeSpecial')}
                  </Label>
                </div>
              </RadioGroup>
            </div>
          </div>
          <Button
            type="button"
            onClick={addPage}
            disabled={!newPageTitle.trim()}
            className="bg-gold text-black hover:bg-gold-light font-semibold"
          >
            <Plus className="mr-2 h-4 w-4" />
            {t('addPageBtn')}
          </Button>
        </CardContent>
      </Card>

      {/* Existing Pages (Collapsible Accordions) */}
      <div className="space-y-3">
        {data.pages.map((page, pageIndex) => {
          const pageKey = getPageKey(page, pageIndex);
          const isExpanded = Boolean(expandedPages[pageKey]);

          return (
            <Card
              key={pageKey}
              className="bg-gray-50 dark:bg-gray-900 border-gray-200 dark:border-gray-700 overflow-hidden"
            >
              <CardHeader className="p-4 flex flex-row items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => togglePageExpanded(pageKey)}
                  aria-expanded={isExpanded}
                  aria-label={isExpanded ? t('collapsePage') : t('expandPage')}
                  className="flex items-center gap-2.5 flex-1 min-w-0 text-left bg-transparent border-0 p-0 cursor-pointer"
                >
                  <span className="text-gray-500 dark:text-gray-400 shrink-0">
                    {isExpanded ? (
                      <ChevronDown className="h-5 w-5" />
                    ) : (
                      <ChevronRight className="h-5 w-5" />
                    )}
                  </span>
                  <span className="text-xs font-mono text-gray-500 dark:text-gray-400 shrink-0">
                    #{pageIndex + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <CardTitle className="text-base text-gray-900 dark:text-white truncate">
                      {page.title || t('pageTitle')}
                    </CardTitle>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant="outline" className="text-[11px] font-medium">
                      {t('slotsBadge', { count: page.slots.length })}
                    </Badge>
                    <Badge
                      variant={page.type === 'team' ? 'default' : 'secondary'}
                      className="text-[11px] hidden sm:inline-flex"
                    >
                      {page.type === 'team' ? t('typeTeam') : t('typeSpecial')}
                    </Badge>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => togglePageExpanded(pageKey)}
                    className="text-xs text-gray-600 dark:text-gray-300 hidden md:inline-flex"
                  >
                    {isExpanded ? t('collapsePage') : t('expandPage')}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => deletePage(pageIndex)}
                    className="text-red-500 border-red-300 dark:border-red-800 hover:bg-red-500 hover:text-white"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>

              {isExpanded && (
                <CardContent className="p-4 pt-2 border-t border-gray-200 dark:border-gray-700 space-y-4">
                  {/* Page Title and Type */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label
                        htmlFor={`page-title-${pageKey}`}
                        className="text-gray-900 dark:text-white"
                      >
                        {t('pageTitle')}
                      </Label>
                      <Input
                        id={`page-title-${pageKey}`}
                        value={page.title}
                        onChange={e =>
                          updatePage(pageIndex, { ...page, title: e.target.value })
                        }
                        className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>{t('pageType')}</Label>
                      <RadioGroup
                        value={page.type}
                        onValueChange={value =>
                          updatePage(pageIndex, {
                            ...page,
                            type: value as 'team' | 'special',
                          })
                        }
                        className="flex items-center gap-6 pt-1"
                      >
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="team" id={`team-${pageKey}`} />
                          <Label
                            htmlFor={`team-${pageKey}`}
                            className="text-gray-900 dark:text-white cursor-pointer"
                          >
                            {t('typeTeam')}
                          </Label>
                        </div>
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="special" id={`special-${pageKey}`} />
                          <Label
                            htmlFor={`special-${pageKey}`}
                            className="text-gray-900 dark:text-white cursor-pointer"
                          >
                            {t('typeSpecial')}
                          </Label>
                        </div>
                      </RadioGroup>
                    </div>
                  </div>

                  {/* Slots Toolbar */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label className="text-gray-900 dark:text-white">
                        {t('pageStickers')} ({page.slots.length})
                      </Label>
                      <div className="flex flex-wrap items-center gap-2">
                        <QuickFillPopover
                          existingSlotsCount={
                            isUntouchedPlaceholderPage(page.slots)
                              ? 0
                              : page.slots.length
                          }
                          defaultFrom={
                            isUntouchedPlaceholderPage(page.slots)
                              ? 1
                              : getNextSlotNumber(page.slots)
                          }
                          onAppendSlots={newSlots =>
                            appendSlotsToPage(pageIndex, newSlots)
                          }
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => addSlot(pageIndex)}
                          className="text-gray-900 dark:text-white border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800"
                        >
                          <Plus className="mr-1.5 h-4 w-4" />
                          {t('addStickerBtn')}
                        </Button>
                      </div>
                    </div>

                    {/* Slots List */}
                    <div className="space-y-2.5">
                      {page.slots.map((slot, slotIndex) => (
                        <SlotRow
                          key={getSlotKey(slot, slotIndex)}
                          pageIndex={pageIndex}
                          slotIndex={slotIndex}
                          slot={slot}
                          itemSchema={itemSchema}
                          schemaFieldNames={schemaFieldNames}
                          labels={slotLabels}
                          onUpdateSlot={updateSlot}
                          onDeleteSlot={deleteSlot}
                        />
                      ))}
                    </div>

                    {page.slots.length > 0 && (
                      <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2">
                        <span className="text-xs text-gray-500 dark:text-gray-400 self-start sm:self-center">
                          {t('stickersCount', { count: page.slots.length })}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => addSlot(pageIndex)}
                          className="w-full sm:w-auto text-gray-900 dark:text-white border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800"
                        >
                          <Plus className="mr-2 h-4 w-4" />
                          {t('addStickerBtn')}
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              )}
            </Card>
          );
        })}
      </div>

      {/* Empty State */}
      {data.pages.length === 0 && (
        <div className="text-center py-8">
          <p className="text-gray-600 dark:text-gray-400">{t('noPages')}</p>
        </div>
      )}

      {/* Bulk Import Modal */}
      <TemplateBulkImportModal
        open={bulkImportOpen}
        onOpenChange={setBulkImportOpen}
        existingPages={data.pages}
        itemSchema={itemSchema}
        isEditMode={isEditMode}
        copiesCount={copiesCount}
        onApply={handleBulkImportApply}
      />
    </div>
  );
}
