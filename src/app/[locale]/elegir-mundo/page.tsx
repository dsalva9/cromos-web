import type { Metadata } from 'next';
import { Suspense } from 'react';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { siteConfig } from '@/config/site';
import { WorldPickerView } from '@/components/worlds/WorldPickerView';
import {
  buildDefaultWorldCatalogSummary,
  normalizeWorldCatalogSummary,
  type WorldCatalogSummaryMap,
} from '@/components/worlds/worldCatalog';

const WORLDS_METADATA: Record<string, { title: string; description: string }> = {
  es: {
    title: 'Elige tu mundo de colecciones',
    description:
      'Explora colecciones por mundos en CambioCromos: Fútbol, Pokémon, Kiosco y Pop, One Piece, otros TCG y deportes.',
  },
  en: {
    title: 'Choose your collecting world',
    description:
      'Explore collections by world on CambioCromos: Football, Pokémon, Kiosk & Pop, One Piece, other TCGs, and sports.',
  },
  pt: {
    title: 'Escolha o seu mundo de coleções',
    description:
      'Explore coleções por mundos na CambioCromos: Futebol, Pokémon, Banca e Pop, One Piece, outros TCGs e esportes.',
  },
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const meta = WORLDS_METADATA[locale] ?? WORLDS_METADATA.es;

  return {
    title: meta.title,
    description: meta.description,
    openGraph: {
      title: meta.title,
      description: meta.description,
      siteName: siteConfig.name,
      type: 'website',
    },
  };
}

async function fetchInitialWorldSummary(): Promise<WorldCatalogSummaryMap> {
  try {
    const supabase = await createServerSupabaseClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase.rpc as any)(
      'get_world_catalog_summary'
    );
    if (error || !data) {
      return buildDefaultWorldCatalogSummary();
    }
    return normalizeWorldCatalogSummary(data);
  } catch {
    return buildDefaultWorldCatalogSummary();
  }
}

export default async function ChooseWorldPage() {
  const initialSummary = await fetchInitialWorldSummary();

  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50 dark:bg-gray-900" />}>
      <WorldPickerView initialSummary={initialSummary} />
    </Suspense>
  );
}
