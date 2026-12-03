'use client';

import { useMemo, useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Upload,
  FileSpreadsheet,
  AlertTriangle,
  Lock,
  Check,
  Sparkles,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { ItemFieldDefinition } from '@/types/v1.6.0';
import type { WizardPageData, WizardSlotData } from './TemplateCreationWizard';

export interface TemplateBulkImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingPages: WizardPageData[];
  itemSchema?: ItemFieldDefinition[];
  isEditMode?: boolean;
  copiesCount?: number;
  onApply: (
    nextPages: WizardPageData[],
    stats: { pagesCount: number; slotsCount: number; mode: 'append' | 'replace' }
  ) => void;
}

type ImportMode = 'append' | 'replace';

type CanonicalColumn =
  | 'page'
  | 'type'
  | 'slot_number'
  | 'slot_variant'
  | 'global_number'
  | 'label'
  | 'is_special';

interface ParsedPreviewRow {
  rowIndex: number;
  pageTitle: string;
  pageType: 'team' | 'special';
  pageTypeExplicit: boolean;
  slotNumber?: number;
  slotNumberExplicit: boolean;
  slotVariant: string | null;
  slotVariantInvalid: boolean;
  globalNumber: number | null;
  globalNumberExplicit: boolean;
  label: string | null;
  isSpecial: boolean;
  isSpecialExplicit: boolean;
  data: Record<string, string | number | boolean>;
}

interface ParsedImportResult {
  rows: ParsedPreviewRow[];
  groupedPages: Array<{
    title: string;
    type: 'team' | 'special';
    typeExplicit: boolean;
    slots: ParsedPreviewRow[];
  }>;
  warnings: string[];
  hasBlockingErrors: boolean;
  parseError: string | null;
  matchedSchemaFields: string[];
}

let bulkKeyCounter = 0;
function nextBulkKey(prefix: string): string {
  bulkKeyCounter += 1;
  return `bulk-${prefix}-${Date.now()}-${bulkKeyCounter}`;
}

function normalizeHeaderKey(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_');
}

const CANONICAL_HEADER_MAP: Record<string, CanonicalColumn> = {
  pagina: 'page',
  page: 'page',
  page_title: 'page',
  equipo: 'page',
  team: 'page',
  seccion: 'page',
  section: 'page',
  hoja: 'page',

  tipo: 'type',
  type: 'type',
  page_type: 'type',
  tipo_pagina: 'type',

  numero: 'slot_number',
  number: 'slot_number',
  num: 'slot_number',
  '#': 'slot_number',
  slot_number: 'slot_number',
  slot: 'slot_number',
  n: 'slot_number',
  no: 'slot_number',
  nro: 'slot_number',
  numero_cromo: 'slot_number',
  n_cromo: 'slot_number',

  variante: 'slot_variant',
  variant: 'slot_variant',
  slot_variant: 'slot_variant',
  var: 'slot_variant',
  letra: 'slot_variant',

  global: 'global_number',
  global_number: 'global_number',
  global_num: 'global_number',
  numero_global: 'global_number',
  n_global: 'global_number',
  checklist: 'global_number',

  nombre: 'label',
  label: 'label',
  name: 'label',
  titulo: 'label',
  title: 'label',
  cromo: 'label',
  jugador: 'label',
  player: 'label',
  carta: 'label',
  card: 'label',

  especial: 'is_special',
  special: 'is_special',
  is_special: 'is_special',
  brillante: 'is_special',
  foil: 'is_special',
  holo: 'is_special',
};

function detectDelimiter(text: string): string {
  const sampleLines = text
    .replace(/^\uFEFF/, '')
    .split(/\r\n|\n|\r/)
    .map(l => l.trim())
    .filter(Boolean)
    .slice(0, 5);

  if (sampleLines.length === 0) return ',';

  const countOutsideQuotes = (line: string, delim: string): number => {
    let inQuotes = false;
    let count = 0;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (!inQuotes && ch === delim) {
        count += 1;
      }
    }
    return count;
  };

  const candidates = ['\t', ';', ','];
  let bestDelim = ',';
  let bestScore = 0;

  for (const delim of candidates) {
    const headerCount = countOutsideQuotes(sampleLines[0], delim);
    if (headerCount === 0) continue;
    // Prefer tab if present cleanly, otherwise highest count on header line
    const score = delim === '\t' ? headerCount * 1.25 : headerCount;
    if (score > bestScore) {
      bestScore = score;
      bestDelim = delim;
    }
  }

  return bestDelim;
}

function parseDelimitedText(rawText: string, delimiter: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentCell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"' && currentCell.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell);
      currentCell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(currentCell);
      if (currentRow.some(cell => cell.trim() !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  // Final cell/row
  currentRow.push(currentCell);
  if (currentRow.some(cell => cell.trim() !== '')) {
    rows.push(currentRow);
  }

  return rows;
}

function parseBooleanFlag(val: string): boolean {
  const norm = val
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  return ['true', '1', 'si', 'yes', 'y', 's', 'x', 'especial', 'special'].includes(norm);
}

function parsePageType(val: string): 'team' | 'special' {
  const norm = val
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (norm === 'special' || norm === 'especial' || norm === 'especiales') {
    return 'special';
  }
  return 'team';
}

function parseBulkImportText(
  rawText: string,
  itemSchema: ItemFieldDefinition[] | undefined,
  existingPages: WizardPageData[],
  mode: ImportMode,
  parseErrorMsg: string,
  slotVariantErrorMsg: string
): ParsedImportResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      rows: [],
      groupedPages: [],
      warnings: [],
      hasBlockingErrors: false,
      parseError: null,
      matchedSchemaFields: [],
    };
  }

  const delimiter = detectDelimiter(trimmed);
  const matrix = parseDelimitedText(trimmed, delimiter);

  if (matrix.length < 2) {
    return {
      rows: [],
      groupedPages: [],
      warnings: [],
      hasBlockingErrors: true,
      parseError: parseErrorMsg,
      matchedSchemaFields: [],
    };
  }

  const headerRow = matrix[0];
  const schemaByNorm = new Map<string, ItemFieldDefinition>();
  for (const field of itemSchema || []) {
    schemaByNorm.set(normalizeHeaderKey(field.name), field);
  }

  const colMap: Array<{
    index: number;
    rawHeader: string;
    canonical?: CanonicalColumn;
    schemaField?: ItemFieldDefinition;
  }> = [];

  let recognizedCount = 0;
  const matchedSchemaFields: string[] = [];

  headerRow.forEach((rawCell, index) => {
    const rawHeader = rawCell.trim();
    const norm = normalizeHeaderKey(rawHeader);
    const canonical = CANONICAL_HEADER_MAP[norm];
    const schemaField = schemaByNorm.get(norm);

    if (canonical || schemaField) {
      recognizedCount += 1;
    }
    if (
      schemaField &&
      canonical !== 'label' &&
      canonical !== 'slot_number' &&
      !matchedSchemaFields.includes(schemaField.name)
    ) {
      matchedSchemaFields.push(schemaField.name);
    }

    colMap.push({ index, rawHeader, canonical, schemaField });
  });

  if (recognizedCount === 0) {
    return {
      rows: [],
      groupedPages: [],
      warnings: [],
      hasBlockingErrors: true,
      parseError: parseErrorMsg,
      matchedSchemaFields: [],
    };
  }

  const rows: ParsedPreviewRow[] = [];
  const warnings: string[] = [];
  let hasBlockingErrors = false;
  let lastPageTitle = 'Página 1';
  let invalidVariantCount = 0;
  let invalidNumberCount = 0;
  let invalidGlobalCount = 0;

  for (let r = 1; r < matrix.length; r += 1) {
    const cells = matrix[r];
    let pageTitle = '';
    let pageType: 'team' | 'special' = 'team';
    let pageTypeExplicit = false;
    let slotNumber: number | undefined;
    let slotNumberExplicit = false;
    let slotVariant: string | null = null;
    let slotVariantInvalid = false;
    let globalNumber: number | null = null;
    let globalNumberExplicit = false;
    let label: string | null = null;
    let isSpecial = false;
    let isSpecialExplicit = false;
    const data: Record<string, string | number | boolean> = {};

    for (const col of colMap) {
      const rawVal = (cells[col.index] ?? '').trim();

      if (col.canonical === 'page') {
        if (rawVal) {
          pageTitle = rawVal;
        }
      } else if (col.canonical === 'type') {
        if (rawVal) {
          pageType = parsePageType(rawVal);
          pageTypeExplicit = true;
        }
      } else if (col.canonical === 'slot_number') {
        if (rawVal) {
          // Support combined notation like "12A" if variant column wasn't set
          const combined = /^(\d+)\s*([A-Za-z])$/.exec(rawVal);
          if (combined) {
            const parsedNum = Number(combined[1]);
            if (Number.isInteger(parsedNum) && parsedNum > 0) {
              slotNumber = parsedNum;
              slotNumberExplicit = true;
              if (!slotVariant) {
                slotVariant = combined[2].toUpperCase();
              }
            } else {
              invalidNumberCount += 1;
            }
          } else {
            const parsedNum = Number(rawVal);
            if (Number.isInteger(parsedNum) && parsedNum > 0) {
              slotNumber = parsedNum;
              slotNumberExplicit = true;
            } else {
              invalidNumberCount += 1;
            }
          }
        }
      } else if (col.canonical === 'slot_variant') {
        if (rawVal) {
          const upper = rawVal.toUpperCase();
          if (/^[A-Z]$/.test(upper)) {
            slotVariant = upper;
          } else {
            slotVariant = upper;
            slotVariantInvalid = true;
            invalidVariantCount += 1;
            hasBlockingErrors = true;
          }
        }
      } else if (col.canonical === 'global_number') {
        if (rawVal) {
          const parsedGlobal = Number(rawVal);
          if (Number.isInteger(parsedGlobal) && parsedGlobal >= 0) {
            globalNumber = parsedGlobal;
            globalNumberExplicit = true;
          } else {
            invalidGlobalCount += 1;
          }
        }
      } else if (col.canonical === 'label') {
        if (rawVal) {
          label = rawVal;
        }
      } else if (col.canonical === 'is_special') {
        if (rawVal !== '') {
          isSpecial = parseBooleanFlag(rawVal);
          isSpecialExplicit = true;
        }
      }

      // Populate custom item_schema fields (skip label/slot_number aliases so slot.data isn't polluted)
      if (
        col.schemaField &&
        col.canonical !== 'label' &&
        col.canonical !== 'slot_number' &&
        rawVal !== ''
      ) {
        if (col.schemaField.type === 'number') {
          const num = Number(rawVal);
          if (!Number.isNaN(num)) {
            data[col.schemaField.name] = num;
          }
        } else if (col.schemaField.type === 'checkbox') {
          data[col.schemaField.name] = parseBooleanFlag(rawVal);
        } else {
          data[col.schemaField.name] = rawVal;
        }
      } else if (!col.canonical && !col.schemaField && col.rawHeader && rawVal !== '') {
        // Preserve extra metadata columns (e.g., `code` like "MEX 1")
        data[col.rawHeader] = rawVal;
      }
    }

    if (pageTitle) {
      lastPageTitle = pageTitle;
    } else {
      pageTitle = lastPageTitle;
    }

    rows.push({
      rowIndex: r + 1,
      pageTitle,
      pageType,
      pageTypeExplicit,
      slotNumber,
      slotNumberExplicit,
      slotVariant,
      slotVariantInvalid,
      globalNumber,
      globalNumberExplicit,
      label,
      isSpecial,
      isSpecialExplicit,
      data,
    });
  }

  if (rows.length === 0) {
    return {
      rows: [],
      groupedPages: [],
      warnings: [],
      hasBlockingErrors: true,
      parseError: parseErrorMsg,
      matchedSchemaFields,
    };
  }

  // Group rows into pages preserving insertion order
  const pageGroupsMap = new Map<
    string,
    {
      title: string;
      type: 'team' | 'special';
      typeExplicit: boolean;
      slots: ParsedPreviewRow[];
    }
  >();

  for (const row of rows) {
    const key = row.pageTitle.trim().toLowerCase();
    let group = pageGroupsMap.get(key);
    if (!group) {
      group = {
        title: row.pageTitle.trim(),
        type: row.pageType,
        typeExplicit: row.pageTypeExplicit,
        slots: [],
      };
      pageGroupsMap.set(key, group);
    } else if (row.pageTypeExplicit && !group.typeExplicit) {
      group.type = row.pageType;
      group.typeExplicit = true;
    }
    group.slots.push(row);
  }

  const groupedPages = Array.from(pageGroupsMap.values());

  // Detect intra-import duplicate explicit (page, slot_number, slot_variant)
  const seenImportSlotKeys = new Set<string>();
  let intraImportDupSlots = 0;
  for (const row of rows) {
    if (row.slotNumberExplicit && row.slotNumber !== undefined) {
      const key = `${row.pageTitle.trim().toLowerCase()}::${row.slotNumber}::${(row.slotVariant ?? '').toUpperCase()}`;
      if (seenImportSlotKeys.has(key)) {
        intraImportDupSlots += 1;
      } else {
        seenImportSlotKeys.add(key);
      }
    }
  }

  if (invalidVariantCount > 0) {
    warnings.push(`${slotVariantErrorMsg} (${invalidVariantCount})`);
  }
  if (invalidNumberCount > 0) {
    warnings.push(`#${invalidNumberCount} invalid slot numbers ignored`);
  }
  if (invalidGlobalCount > 0) {
    warnings.push(`#${invalidGlobalCount} invalid global numbers ignored`);
  }

  // Compute resulting pages and validate caps + uniqueness across projectedPages
  // (catches both intra-import duplicates and collisions with existingPages in append mode)
  const projectedPages = applyImportToPages(existingPages, groupedPages, mode);

  const seenProjectedGlobals = new Set<number>();
  let duplicateProjectedGlobals = 0;
  let duplicateProjectedPageSlots = 0;
  let firstDupSlotLabel = '';

  for (const page of projectedPages) {
    const seenPageSlotKeys = new Set<string>();
    for (let idx = 0; idx < page.slots.length; idx += 1) {
      const slot = page.slots[idx];
      const effNum = slot.slot_number ?? idx + 1;
      const normVar = (slot.slot_variant ?? '').trim().toUpperCase();
      const slotKey = `${effNum}::${normVar}`;
      if (seenPageSlotKeys.has(slotKey)) {
        duplicateProjectedPageSlots += 1;
        if (!firstDupSlotLabel) {
          firstDupSlotLabel = `${page.title} #${effNum}${normVar}`;
        }
      } else {
        seenPageSlotKeys.add(slotKey);
      }

      if (slot.global_number !== undefined && slot.global_number !== null) {
        if (seenProjectedGlobals.has(slot.global_number)) {
          duplicateProjectedGlobals += 1;
        } else {
          seenProjectedGlobals.add(slot.global_number);
        }
      }
    }
  }

  const totalDupSlots = Math.max(intraImportDupSlots, duplicateProjectedPageSlots);
  if (totalDupSlots > 0) {
    warnings.push(
      `Duplicate (slot_number, slot_variant) detected (${totalDupSlots}${firstDupSlotLabel ? `, e.g. ${firstDupSlotLabel}` : ''})`
    );
    hasBlockingErrors = true;
  }

  if (duplicateProjectedGlobals > 0) {
    warnings.push(
      `Duplicate global_number values detected (${duplicateProjectedGlobals})`
    );
    hasBlockingErrors = true;
  }

  if (projectedPages.length > 200) {
    warnings.push(`Max 200 pages exceeded (${projectedPages.length})`);
    hasBlockingErrors = true;
  }
  const oversizedPage = projectedPages.find(p => p.slots.length > 1000);
  if (oversizedPage) {
    warnings.push(
      `Max 1000 slots/page exceeded on "${oversizedPage.title}" (${oversizedPage.slots.length})`
    );
    hasBlockingErrors = true;
  }

  return {
    rows,
    groupedPages,
    warnings,
    hasBlockingErrors,
    parseError: null,
    matchedSchemaFields,
  };
}

function applyImportToPages(
  existingPages: WizardPageData[],
  groupedPages: ParsedImportResult['groupedPages'],
  mode: ImportMode
): WizardPageData[] {
  if (mode === 'replace') {
    return groupedPages.map(group => {
      let nextNum = 1;
      const slots: WizardSlotData[] = group.slots.map(row => {
        const assignedNum = row.slotNumber ?? nextNum;
        nextNum = Math.max(nextNum, assignedNum) + 1;
        return {
          _clientKey: nextBulkKey('slot'),
          slot_number: assignedNum,
          slot_variant: row.slotVariantInvalid ? null : row.slotVariant,
          global_number: row.globalNumber,
          label: row.label,
          is_special: row.isSpecial,
          data: { ...row.data },
        };
      });

      return {
        _clientKey: nextBulkKey('page'),
        title: group.title,
        type: group.type,
        slots,
      };
    });
  }

  // Append / Update (Non-destructive): preserve every existing page.id and slot.id!
  const resultPages: WizardPageData[] = existingPages.map(page => ({
    ...page,
    slots: page.slots.map(slot => ({
      ...slot,
      data: { ...(slot.data || {}) },
    })),
  }));

  const pageIndexByTitle = new Map<string, number>();
  resultPages.forEach((p, idx) => {
    pageIndexByTitle.set(p.title.trim().toLowerCase(), idx);
  });

  for (const group of groupedPages) {
    const normTitle = group.title.trim().toLowerCase();
    const existingIdx = pageIndexByTitle.get(normTitle);

    if (existingIdx !== undefined) {
      const targetPage = resultPages[existingIdx];
      const updatedSlots = [...targetPage.slots];

      // Index existing slots by (slot_number, slot_variant) for in-place non-destructive updates
      const slotIndexByKey = new Map<string, number>();
      let maxSlotNumber = 0;

      updatedSlots.forEach((slot, idx) => {
        const num = slot.slot_number ?? idx + 1;
        if (num > maxSlotNumber) maxSlotNumber = num;
        const variantKey = (slot.slot_variant ?? '').trim().toUpperCase();
        slotIndexByKey.set(`${num}::${variantKey}`, idx);
      });

      for (const row of group.slots) {
        const cleanVariant = row.slotVariantInvalid ? null : row.slotVariant;
        const variantKey = (cleanVariant ?? '').toUpperCase();

        if (row.slotNumberExplicit && row.slotNumber !== undefined) {
          const matchKey = `${row.slotNumber}::${variantKey}`;
          const existingSlotIdx = slotIndexByKey.get(matchKey);

          if (existingSlotIdx !== undefined) {
            // Update in-place preserving existing slot.id & untouched slot.data keys
            const existingSlot = updatedSlots[existingSlotIdx];
            updatedSlots[existingSlotIdx] = {
              ...existingSlot,
              slot_number: row.slotNumber,
              slot_variant: cleanVariant,
              global_number: row.globalNumberExplicit
                ? row.globalNumber
                : existingSlot.global_number ?? null,
              label: row.label !== null ? row.label : existingSlot.label ?? null,
              is_special: row.isSpecialExplicit
                ? row.isSpecial
                : Boolean(existingSlot.is_special),
              data: {
                ...(existingSlot.data || {}),
                ...row.data,
              },
            };
            continue;
          }

          maxSlotNumber = Math.max(maxSlotNumber, row.slotNumber);
          const newSlot: WizardSlotData = {
            _clientKey: nextBulkKey('slot'),
            slot_number: row.slotNumber,
            slot_variant: cleanVariant,
            global_number: row.globalNumber,
            label: row.label,
            is_special: row.isSpecial,
            data: { ...row.data },
          };
          slotIndexByKey.set(matchKey, updatedSlots.length);
          updatedSlots.push(newSlot);
        } else {
          maxSlotNumber += 1;
          const newSlot: WizardSlotData = {
            _clientKey: nextBulkKey('slot'),
            slot_number: maxSlotNumber,
            slot_variant: cleanVariant,
            global_number: row.globalNumber,
            label: row.label,
            is_special: row.isSpecial,
            data: { ...row.data },
          };
          updatedSlots.push(newSlot);
        }
      }

      resultPages[existingIdx] = {
        ...targetPage,
        type: group.typeExplicit ? group.type : targetPage.type,
        slots: updatedSlots,
      };
    } else {
      let nextNum = 1;
      const newSlots: WizardSlotData[] = group.slots.map(row => {
        const assignedNum = row.slotNumber ?? nextNum;
        nextNum = Math.max(nextNum, assignedNum) + 1;
        return {
          _clientKey: nextBulkKey('slot'),
          slot_number: assignedNum,
          slot_variant: row.slotVariantInvalid ? null : row.slotVariant,
          global_number: row.globalNumber,
          label: row.label,
          is_special: row.isSpecial,
          data: { ...row.data },
        };
      });

      const newPage: WizardPageData = {
        _clientKey: nextBulkKey('page'),
        title: group.title,
        type: group.type,
        slots: newSlots,
      };
      pageIndexByTitle.set(normTitle, resultPages.length);
      resultPages.push(newPage);
    }
  }

  return resultPages;
}

export function TemplateBulkImportModal({
  open,
  onOpenChange,
  existingPages,
  itemSchema,
  isEditMode = false,
  copiesCount = 0,
  onApply,
}: TemplateBulkImportModalProps) {
  const t = useTranslations('templates.bulkImport');
  const tValidations = useTranslations('validations');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const replaceDisabled = isEditMode && copiesCount > 0;
  const [mode, setMode] = useState<ImportMode>('append');
  const [rawText, setRawText] = useState('');
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const effectiveMode: ImportMode = replaceDisabled ? 'append' : mode;

  const parsed = useMemo(
    () =>
      parseBulkImportText(
        rawText,
        itemSchema,
        existingPages,
        effectiveMode,
        t('parseError'),
        tValidations('slotVariantFormat')
      ),
    [rawText, itemSchema, existingPages, effectiveMode, t, tValidations]
  );

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setRawText(content);
      setSubmitAttempted(false);
    } catch {
      toast.error(t('parseError'));
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleClose = () => {
    onOpenChange(false);
  };

  const handleApply = () => {
    setSubmitAttempted(true);
    if (!rawText.trim()) {
      toast.error(t('emptyError'));
      return;
    }
    if (parsed.parseError || parsed.hasBlockingErrors || parsed.rows.length === 0) {
      toast.error(parsed.parseError || t('parseError'));
      return;
    }

    const nextPages = applyImportToPages(
      existingPages,
      parsed.groupedPages,
      effectiveMode
    );

    const stats = {
      pagesCount: parsed.groupedPages.length,
      slotsCount: parsed.rows.length,
      mode: effectiveMode,
    };

    onApply(nextPages, stats);
    toast.success(
      t('successToast', {
        pages: stats.pagesCount,
        slots: stats.slotsCount,
      })
    );
    setRawText('');
    setSubmitAttempted(false);
    onOpenChange(false);
  };

  const previewRows = parsed.rows.slice(0, 50);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl max-h-[90dvh] flex flex-col p-0 overflow-hidden bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700">
        <DialogHeader className="p-6 pb-3 border-b border-gray-200 dark:border-gray-700">
          <DialogTitle className="flex items-center gap-2 text-xl text-gray-900 dark:text-white">
            <FileSpreadsheet className="h-5 w-5 text-gold" />
            {t('title')}
          </DialogTitle>
          <DialogDescription className="text-gray-600 dark:text-gray-400">
            {t('description')}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Import Mode Selector */}
          <div className="space-y-2">
            <Label className="text-sm font-semibold text-gray-900 dark:text-white">
              {t('modeLabel')}
            </Label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Append / Non-destructive */}
              <button
                type="button"
                onClick={() => setMode('append')}
                className={`text-left rounded-lg p-3.5 border-2 transition-all ${
                  effectiveMode === 'append'
                    ? 'border-gold bg-amber-50/70 dark:bg-amber-950/25'
                    : 'border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 hover:border-gray-300 dark:hover:border-gray-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-gray-900 dark:text-white">
                    {t('modeAppend')}
                  </span>
                  {effectiveMode === 'append' && (
                    <span className="rounded-full bg-gold text-black p-0.5">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                  {t('modeAppendDesc')}
                </p>
              </button>

              {/* Replace All */}
              <button
                type="button"
                disabled={replaceDisabled}
                onClick={() => {
                  if (!replaceDisabled) setMode('replace');
                }}
                className={`text-left rounded-lg p-3.5 border-2 transition-all ${
                  replaceDisabled
                    ? 'border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-900/50 opacity-65 cursor-not-allowed'
                    : effectiveMode === 'replace'
                      ? 'border-red-500 bg-red-50/60 dark:bg-red-950/25'
                      : 'border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 hover:border-gray-300 dark:hover:border-gray-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-gray-900 dark:text-white flex items-center gap-1.5">
                    {replaceDisabled && <Lock className="h-3.5 w-3.5 text-amber-500" />}
                    {t('modeReplace')}
                  </span>
                  {!replaceDisabled && effectiveMode === 'replace' && (
                    <span className="rounded-full bg-red-500 text-white p-0.5">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                  {replaceDisabled ? t('modeReplaceDisabled') : t('modeReplaceDesc')}
                </p>
              </button>
            </div>
          </div>

          {/* File Upload + Paste Textarea */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="bulk-import-textarea" className="text-sm font-semibold text-gray-900 dark:text-white">
                {t('pasteLabel')}
              </Label>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="border-gray-300 dark:border-gray-600 text-gray-900 dark:text-white"
                >
                  <Upload className="h-4 w-4 mr-2" />
                  {t('uploadCsv')}
                </Button>
              </div>
            </div>

            <Textarea
              id="bulk-import-textarea"
              value={rawText}
              onChange={e => {
                setRawText(e.target.value);
                setSubmitAttempted(false);
              }}
              placeholder={t('pastePlaceholder')}
              rows={7}
              className="font-mono text-xs bg-gray-50 dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
            />
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
              {t('formatHelp')}
            </p>
          </div>

          {/* Errors / Warnings */}
          {submitAttempted && !rawText.trim() && (
            <div className="rounded-lg border border-red-400 bg-red-50 dark:bg-red-950/30 p-3 text-sm text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{t('emptyError')}</span>
            </div>
          )}

          {parsed.parseError && (
            <div className="rounded-lg border border-red-400 bg-red-50 dark:bg-red-950/30 p-3 text-sm text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{parsed.parseError}</span>
            </div>
          )}

          {parsed.warnings.length > 0 && (
            <div className="rounded-lg border border-amber-400 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-900 dark:text-amber-200 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>{t('previewTitle')}</span>
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {parsed.warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Live Preview Table */}
          {parsed.rows.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-gray-900 dark:text-white">
                  {t('previewTitle')}
                </h4>
                <Badge variant="default" className="text-xs">
                  {t('previewSummary', {
                    pages: parsed.groupedPages.length,
                    slots: parsed.rows.length,
                  })}
                </Badge>
              </div>

              <div className="rounded-lg border border-gray-200 dark:border-gray-700 overflow-x-auto max-h-64 overflow-y-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="sticky top-0 bg-gray-100 dark:bg-gray-900 text-gray-700 dark:text-gray-300 border-b border-gray-200 dark:border-gray-700">
                    <tr>
                      <th className="px-2.5 py-2 font-semibold">{t('colPage')}</th>
                      <th className="px-2.5 py-2 font-semibold">{t('colType')}</th>
                      <th className="px-2.5 py-2 font-semibold">{t('colNumber')}</th>
                      <th className="px-2.5 py-2 font-semibold">{t('colVariant')}</th>
                      <th className="px-2.5 py-2 font-semibold">{t('colGlobal')}</th>
                      <th className="px-2.5 py-2 font-semibold">{t('colLabel')}</th>
                      <th className="px-2.5 py-2 font-semibold">{t('colSpecial')}</th>
                      {parsed.matchedSchemaFields.map(fieldName => (
                        <th key={fieldName} className="px-2.5 py-2 font-semibold">
                          {fieldName}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                    {previewRows.map(row => (
                      <tr
                        key={row.rowIndex}
                        className={
                          row.slotVariantInvalid
                            ? 'bg-red-50 dark:bg-red-950/30'
                            : 'bg-white dark:bg-gray-800'
                        }
                      >
                        <td className="px-2.5 py-1.5 font-medium text-gray-900 dark:text-white whitespace-nowrap">
                          {row.pageTitle}
                        </td>
                        <td className="px-2.5 py-1.5 text-gray-600 dark:text-gray-400">
                          {row.pageType}
                        </td>
                        <td className="px-2.5 py-1.5 text-gray-900 dark:text-white">
                          {row.slotNumber ?? 'auto'}
                        </td>
                        <td
                          className={`px-2.5 py-1.5 font-mono ${
                            row.slotVariantInvalid
                              ? 'text-red-600 dark:text-red-400 font-bold'
                              : 'text-gray-900 dark:text-white'
                          }`}
                        >
                          {row.slotVariant ?? '—'}
                        </td>
                        <td className="px-2.5 py-1.5 text-gray-900 dark:text-white">
                          {row.globalNumber ?? '—'}
                        </td>
                        <td className="px-2.5 py-1.5 text-gray-900 dark:text-white max-w-[200px] truncate">
                          {row.label ?? '—'}
                        </td>
                        <td className="px-2.5 py-1.5">
                          {row.isSpecial ? (
                            <Sparkles className="h-3.5 w-3.5 text-gold" />
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                        {parsed.matchedSchemaFields.map(fieldName => (
                          <td
                            key={fieldName}
                            className="px-2.5 py-1.5 text-gray-700 dark:text-gray-300 max-w-[140px] truncate"
                          >
                            {row.data[fieldName] !== undefined
                              ? String(row.data[fieldName])
                              : '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {parsed.rows.length > 50 && (
                <p className="text-xs text-gray-500 dark:text-gray-400 text-right">
                  +{parsed.rows.length - 50} ...
                </p>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="p-6 pt-3 border-t border-gray-200 dark:border-gray-700 gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            className="border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
          >
            {t('cancelBtn')}
          </Button>
          <Button
            type="button"
            onClick={handleApply}
            disabled={
              !rawText.trim() ||
              parsed.rows.length === 0 ||
              Boolean(parsed.parseError) ||
              parsed.hasBlockingErrors
            }
            className="bg-gold text-black hover:bg-gold-light font-semibold"
          >
            <Upload className="h-4 w-4 mr-2" />
            {t('applyBtn')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
