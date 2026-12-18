import { isCardWorld } from '@/types/templates';

export type CollectionItemType = 'stickers' | 'cards';
export type CollectionContainerType = 'album' | 'collection';

export interface OfficialSeoStep {
  number: 1 | 2 | 3 | 4;
  icon: 'checklist' | 'mark' | 'collectors' | 'trade';
  title: string;
  description: string;
}

export interface OfficialCollectionSeo {
  displayName: string;
  editorial: string | null;
  itemType: CollectionItemType;
  containerType: CollectionContainerType;
  metaTitle: string;
  metaDescription: string;
  h1: string;
  intro: string;
  stepsHeading: string;
  steps: [OfficialSeoStep, OfficialSeoStep, OfficialSeoStep, OfficialSeoStep];
  ctaText: string;
  ctaButton: string;
}

export interface OfficialCollectionTemplateInput {
  slug?: string | null;
  title: string;
  description?: string | null;
  category?: string | null;
  is_featured?: boolean | null;
}

export type OfficialSeoTranslator = (
  key: string,
  values?: Record<string, string>
) => string;

const META_TITLE_FULL_MAX_LENGTH = 68;
const META_TITLE_SHORT_MAX_LENGTH = 72;
const META_DESCRIPTION_MAX_LENGTH = 165;

/**
 * Explicit SEO display-name overrides for official collections whose DB title
 * uses legacy casing or alternate word order.
 */
const DISPLAY_NAME_OVERRIDES: Readonly<Record<string, string>> = {
  'liga-2026-27-este': 'Liga Este 2026-27',
  'liga-este-2026-27': 'Liga Este 2026-27',
  'laliga-2025-26': 'LaLiga 2025-26',
  'adrenalyn-xl-25-26-63': 'Adrenalyn XL 25-26',
  'megacracks-2025-26': 'Megacracks 2025-26',
};

/**
 * Explicit item-type overrides for official collections whose titles lack
 * explicit card/sticker keywords or whose descriptions mix bonus cards with stickers.
 */
const ITEM_TYPE_OVERRIDES: Readonly<Record<string, CollectionItemType>> = {
  'panini-harry-potter-always': 'cards',
  'panini-hello-kitty-and-friends-fun-together': 'cards',
  'panini-one-piece-the-great-age-of-pirates': 'cards',
  'topps-nba-flagship-basketball-2025-26': 'cards',
  'panini-stranger-things-one-last-strange-adventure': 'stickers',
};

/**
 * Explicit container-type overrides for non-album sticker collections.
 */
const CONTAINER_TYPE_OVERRIDES: Readonly<
  Record<string, CollectionContainerType>
> = {
  'panini-chicles-laliga-2026-27': 'collection',
};

/**
 * Known publishers for official collections that omit publisher from their title.
 */
const EDITORIAL_EXACT_OVERRIDES: Readonly<Record<string, string>> = {
  'liga-2026-27-este': 'Panini',
  'liga-este-2026-27': 'Panini',
  'laliga-2025-26': 'Panini',
};

const EDITORIAL_SLUG_PREFIXES: ReadonlyArray<{
  prefix: string;
  editorial: string;
}> = [
  { prefix: 'adrenalyn-xl-', editorial: 'Panini' },
  { prefix: 'megacracks-', editorial: 'Panini' },
  { prefix: 'skifidol-', editorial: 'Panini' },
  { prefix: 'superthings-', editorial: 'Magic Box' },
];

const CARD_TITLE_REGEX =
  /\b(adrenalyn|megacracks|match\s+attax|turbo\s+attax|trading\s+cards?|card\s+game|tcg|flagship\s+basketball|harry\s+potter\s+always|collectible\s+cards?)\b/i;

const STICKER_TITLE_REGEX =
  /\b(stickers?|cromos?|álbum\s+de\s+cromos|album\s+de\s+cromos|chicles)\b/i;

const STICKER_DESCRIPTION_REGEX =
  /\b(\d+\s+cromos?|álbum\s+de\s+cromos|album\s+de\s+cromos|colección\s+de\s+cromos|coleccion\s+de\s+cromos|sticker\s+collection|\d+\s+stickers?)\b/i;

const CARD_DESCRIPTION_REGEX =
  /\b(adrenalyn|megacracks|match\s+attax|turbo\s+attax|trading\s+cards?|card\s+game|tcg|flagship\s+basketball|\d+\s+cartas?|colección\s+de\s+cartas|coleccion\s+de\s+cartas)\b/i;

function normalizeSlug(slug?: string | null): string {
  return (slug ?? '').trim().toLowerCase();
}

export function resolveOfficialDisplayName(
  slug: string | null | undefined,
  title: string
): string {
  const normalized = normalizeSlug(slug);
  if (normalized && normalized in DISPLAY_NAME_OVERRIDES) {
    return DISPLAY_NAME_OVERRIDES[normalized];
  }
  return title.trim();
}

export function resolveCollectionItemType(
  template: Pick<
    OfficialCollectionTemplateInput,
    'slug' | 'title' | 'description' | 'category'
  >
): CollectionItemType {
  const normalized = normalizeSlug(template.slug);
  if (normalized && normalized in ITEM_TYPE_OVERRIDES) {
    return ITEM_TYPE_OVERRIDES[normalized];
  }

  if (isCardWorld(template.category)) {
    return 'cards';
  }

  const title = template.title.trim();
  if (CARD_TITLE_REGEX.test(title)) {
    return 'cards';
  }
  if (STICKER_TITLE_REGEX.test(title)) {
    return 'stickers';
  }

  const description = (template.description ?? '').trim();
  if (description) {
    if (STICKER_DESCRIPTION_REGEX.test(description)) {
      return 'stickers';
    }
    if (CARD_DESCRIPTION_REGEX.test(description)) {
      return 'cards';
    }
  }

  return 'stickers';
}

export function resolveCollectionContainerType(
  template: Pick<OfficialCollectionTemplateInput, 'slug' | 'title'>,
  itemType: CollectionItemType
): CollectionContainerType {
  const normalized = normalizeSlug(template.slug);
  if (normalized && normalized in CONTAINER_TYPE_OVERRIDES) {
    return CONTAINER_TYPE_OVERRIDES[normalized];
  }

  if (itemType === 'cards') {
    return 'collection';
  }

  if (/\bchicles\b/i.test(template.title)) {
    return 'collection';
  }

  return 'album';
}

export function resolveOfficialEditorial(
  template: Pick<OfficialCollectionTemplateInput, 'slug' | 'title'>
): string | null {
  const normalized = normalizeSlug(template.slug);
  if (normalized && normalized in EDITORIAL_EXACT_OVERRIDES) {
    return EDITORIAL_EXACT_OVERRIDES[normalized];
  }

  for (const entry of EDITORIAL_SLUG_PREFIXES) {
    if (normalized.startsWith(entry.prefix)) {
      return entry.editorial;
    }
  }

  const title = template.title.trim();
  if (/\bpanini\b/i.test(title)) {
    return 'Panini';
  }
  if (/\btopps\b/i.test(title)) {
    return 'Topps';
  }
  if (/\bdiramix\b/i.test(title)) {
    return 'Diramix';
  }
  if (
    /\bliga[\s-]+(?:este|\d{4}-\d{2}[\s-]+este)\b/i.test(title) ||
    /^liga-(?:este-.*|.*-este)$/i.test(normalized) ||
    /\b(adrenalyn|megacracks|skifidol)\b/i.test(title)
  ) {
    return 'Panini';
  }
  if (/\bsuperthings\b/i.test(title)) {
    return 'Magic Box';
  }

  return null;
}

export function getTitleSeparator(displayName: string): ': ' | ' — ' {
  return displayName.includes(':') ||
    displayName.endsWith('!') ||
    displayName.endsWith('?')
    ? ' — '
    : ': ';
}

function shouldMentionEditorialInIntro(
  displayName: string,
  editorial: string | null
): editorial is string {
  if (!editorial) return false;
  return !displayName.toLowerCase().includes(editorial.toLowerCase());
}

/**
 * Builds localized SEO metadata and pre-login guide copy for official
 * (`is_featured === true`) collections. Returns `null` for community templates.
 */
export function buildOfficialCollectionSeo(
  template: OfficialCollectionTemplateInput,
  t: OfficialSeoTranslator
): OfficialCollectionSeo | null {
  if (template.is_featured !== true) {
    return null;
  }

  const displayName = resolveOfficialDisplayName(template.slug, template.title);
  const editorial = resolveOfficialEditorial(template);
  const itemType = resolveCollectionItemType(template);
  const containerType = resolveCollectionContainerType(template, itemType);
  const sep = getTitleSeparator(displayName);

  // Meta title with length-aware fallbacks to stay crisp in SERPs
  const fullMetaTitle = t(`metaTitle.full.${itemType}`, {
    name: displayName,
    sep,
  });
  let metaTitle: string;
  if (fullMetaTitle.length <= META_TITLE_FULL_MAX_LENGTH) {
    metaTitle = fullMetaTitle;
  } else {
    const shortMetaTitle = t(`metaTitle.short.${itemType}`, {
      name: displayName,
    });
    if (shortMetaTitle.length <= META_TITLE_SHORT_MAX_LENGTH) {
      metaTitle = shortMetaTitle;
    } else {
      metaTitle = t(`metaTitle.minimal.${itemType}`, {
        name: displayName,
      });
    }
  }

  // Meta description with 3 length-aware tiers (~155-165 chars)
  const fullMetaDescription = t(`metaDescription.full.${itemType}`, {
    name: displayName,
  });
  let metaDescription: string;
  if (fullMetaDescription.length <= META_DESCRIPTION_MAX_LENGTH) {
    metaDescription = fullMetaDescription;
  } else {
    const mediumMetaDescription = t(`metaDescription.medium.${itemType}`, {
      name: displayName,
    });
    if (mediumMetaDescription.length <= META_DESCRIPTION_MAX_LENGTH) {
      metaDescription = mediumMetaDescription;
    } else {
      metaDescription = t(`metaDescription.short.${itemType}`, {
        name: displayName,
        sep,
      });
    }
  }

  const h1 = t(`h1.${itemType}`, {
    name: displayName,
    sep,
  });

  const intro = shouldMentionEditorialInIntro(displayName, editorial)
    ? t(`intro.${containerType}.${itemType}.withEditorial`, {
        name: displayName,
        editorial,
      })
    : t(`intro.${containerType}.${itemType}.withoutEditorial`, {
        name: displayName,
      });

  const stepsHeading = t(`stepsHeading.${containerType}`);

  const steps: [
    OfficialSeoStep,
    OfficialSeoStep,
    OfficialSeoStep,
    OfficialSeoStep,
  ] = [
    {
      number: 1,
      icon: 'checklist',
      title: t('steps.step1.title'),
      description: t(`steps.step1.description.${containerType}.${itemType}`),
    },
    {
      number: 2,
      icon: 'mark',
      title: t(`steps.step2.title.${itemType}`),
      description: t(`steps.step2.description.${itemType}`),
    },
    {
      number: 3,
      icon: 'collectors',
      title: t('steps.step3.title'),
      description: t(`steps.step3.description.${itemType}`),
    },
    {
      number: 4,
      icon: 'trade',
      title: t('steps.step4.title'),
      description: t(`steps.step4.description.${containerType}.${itemType}`),
    },
  ];

  const ctaText = t(`ctaText.${itemType}`);
  const ctaButton = t('ctaButton');

  return {
    displayName,
    editorial,
    itemType,
    containerType,
    metaTitle,
    metaDescription,
    h1,
    intro,
    stepsHeading,
    steps,
    ctaText,
    ctaButton,
  };
}
