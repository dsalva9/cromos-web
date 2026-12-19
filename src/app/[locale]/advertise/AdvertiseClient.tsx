'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import {
  Megaphone,
  Check,
  ArrowRight,
  Mail,
  Building2,
  MessageSquare,
  Users,
  LayoutTemplate,
  ShoppingBag,
  Maximize2,
  BarChart3,
  Target,
  ShieldCheck,
  Sparkles,
  ChevronRight,
  Eye,
  MousePointerClick,
  TrendingUp,
  Store,
  Smartphone,
  X,
} from 'lucide-react';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/lib/toast';
import {
  WORLD_CATALOG_META,
  WORLD_ORDER,
} from '@/components/worlds/worldCatalog';
import type { TemplateCategory } from '@/types/v1.6.0';

type SupportedLocale = 'es' | 'en' | 'pt';
type LocalizedCopy = { es: string; en: string; pt: string };

interface WorldPreviewPreset {
  id: TemplateCategory;
  emoji: string;
  accentBg: string;
  accentText: string;
  accentBorder: string;
  shopName: LocalizedCopy;
  shopSubtitle: LocalizedCopy;
  shopCta: LocalizedCopy;
  idealFor: LocalizedCopy;
  collections: LocalizedCopy;
}

const WORLD_PREVIEW_PRESETS: Record<TemplateCategory, WorldPreviewPreset> = {
  football: {
    id: 'football',
    emoji: '⚽',
    accentBg: 'bg-emerald-500/15',
    accentText: 'text-emerald-400',
    accentBorder: 'border-emerald-500/30',
    shopName: {
      es: 'Kiosco Gol Sur · Cajas y Sobres LaLiga',
      en: 'Gol Sur Shop · LaLiga Boxes & Packs',
      pt: 'Quiosque Gol Sul · Caixas e Saquetas',
    },
    shopSubtitle: {
      es: 'Envío 24h en España · Sobres, latas y álbumes oficiales',
      en: '24h Spain shipping · Packs, tins & official albums',
      pt: 'Envio 24h · Saquetas, latas e álbuns oficiais',
    },
    shopCta: {
      es: 'Ver catálogo',
      en: 'View catalog',
      pt: 'Ver catálogo',
    },
    idealFor: {
      es: 'Kioscos, papelerías y tiendas de cromos deportivos',
      en: 'Newsstands, stationery & football sticker shops',
      pt: 'Quiosques, papelarias e lojas de cromos',
    },
    collections: {
      es: 'LaLiga, Megacracks, Adrenalyn XL, Mundial 2026',
      en: 'LaLiga, Megacracks, Adrenalyn XL, World Cup 2026',
      pt: 'LaLiga, Megacracks, Adrenalyn XL, Mundial 2026',
    },
  },
  pokemon: {
    id: 'pokemon',
    emoji: '⚡',
    accentBg: 'bg-amber-500/15',
    accentText: 'text-amber-400',
    accentBorder: 'border-amber-500/30',
    shopName: {
      es: 'PokéHobby España · ETB, Fundas y Singles',
      en: 'PokéHobby Spain · ETBs, Sleeves & Singles',
      pt: 'PokéHobby · ETBs, Sleeves e Singles',
    },
    shopSubtitle: {
      es: 'Preventas JCC Pokémon, fundas Ultra Pro y toploaders',
      en: 'Pokémon TCG preorders, sleeves & toploaders',
      pt: 'Pré-vendas JCC Pokémon, sleeves e toploaders',
    },
    shopCta: {
      es: 'Ir a la tienda',
      en: 'Visit store',
      pt: 'Visitar loja',
    },
    idealFor: {
      es: 'Tiendas TCG, hobby shops y accesorios de protección',
      en: 'TCG stores, hobby shops & card-protection brands',
      pt: 'Lojas TCG, hobby shops e acessórios de proteção',
    },
    collections: {
      es: '151, Evoluciones Prismáticas, 30.º Aniversario y JCC',
      en: '151, Prismatic Evolutions, 30th Anniversary & TCG',
      pt: '151, Evoluções Prismáticas, 30.º Aniversário e JCC',
    },
  },
  tcg: {
    id: 'tcg',
    emoji: '🃏',
    accentBg: 'bg-violet-500/15',
    accentText: 'text-violet-400',
    accentBorder: 'border-violet-500/30',
    shopName: {
      es: 'Deck & Guild Store · One Piece y Magic',
      en: 'Deck & Guild Store · One Piece & Magic',
      pt: 'Deck & Guild Store · One Piece e Magic',
    },
    shopSubtitle: {
      es: 'Cajas selladas, torneos locales y singles verificados',
      en: 'Sealed boxes, local tournaments & verified singles',
      pt: 'Caixas seladas, torneios locais e singles verificados',
    },
    shopCta: {
      es: 'Ver preventas',
      en: 'See preorders',
      pt: 'Ver pré-vendas',
    },
    idealFor: {
      es: 'Tiendas especializadas TCG, clubes y organizadores',
      en: 'Specialist TCG shops, clubs & tournament organizers',
      pt: 'Lojas especializadas TCG e clubes',
    },
    collections: {
      es: 'One Piece Card Game, Magic: The Gathering, Lorcana',
      en: 'One Piece Card Game, Magic: The Gathering, Lorcana',
      pt: 'One Piece Card Game, Magic: The Gathering, Lorcana',
    },
  },
  kiosco: {
    id: 'kiosco',
    emoji: '🏪',
    accentBg: 'bg-teal-500/15',
    accentText: 'text-teal-400',
    accentBorder: 'border-teal-500/30',
    shopName: {
      es: 'Librería & Kiosco Central · Colecciones Pop',
      en: 'Central Newsstand · Pop Culture Collections',
      pt: 'Livraria & Quiosque Central · Coleções Pop',
    },
    shopSubtitle: {
      es: 'Dragon Ball, Minecraft y SuperThings en stock hoy',
      en: 'Dragon Ball, Minecraft & SuperThings in stock today',
      pt: 'Dragon Ball, Minecraft e SuperThings em stock',
    },
    shopCta: {
      es: 'Ver novedades',
      en: 'See arrivals',
      pt: 'Ver novidades',
    },
    idealFor: {
      es: 'Kioscos, jugueterías, librerías y distribuidores',
      en: 'Newsstands, toy stores, bookstores & distributors',
      pt: 'Quiosques, lojas de brinquedos e livrarias',
    },
    collections: {
      es: 'Minecraft, Dragon Ball, SuperThings, cine y series',
      en: 'Minecraft, Dragon Ball, SuperThings, movies & TV',
      pt: 'Minecraft, Dragon Ball, SuperThings, cinema e séries',
    },
  },
  sports: {
    id: 'sports',
    emoji: '🏀',
    accentBg: 'bg-blue-500/15',
    accentText: 'text-blue-400',
    accentBorder: 'border-blue-500/30',
    shopName: {
      es: 'ProCards Iberia · NBA, F1 y EuroLeague',
      en: 'ProCards Iberia · NBA, F1 & EuroLeague',
      pt: 'ProCards Iberia · NBA, F1 e EuroLeague',
    },
    shopSubtitle: {
      es: 'Blasters, hobby boxes y fundas magnéticas UV',
      en: 'Blasters, hobby boxes & UV magnetic cases',
      pt: 'Blasters, hobby boxes e protetores magnéticos',
    },
    shopCta: {
      es: 'Explorar stock',
      en: 'Browse stock',
      pt: 'Explorar stock',
    },
    idealFor: {
      es: 'Tiendas de sports cards, breakers y grading partners',
      en: 'Sports card shops, breakers & grading partners',
      pt: 'Lojas de sports cards, breakers e grading',
    },
    collections: {
      es: 'NBA, Fórmula 1, EuroLeague, tenis y motor',
      en: 'NBA, Formula 1, EuroLeague, tennis & motorsport',
      pt: 'NBA, Fórmula 1, EuroLeague, ténis e motor',
    },
  },
};

const PLACEMENT_OPTIONS = [
  { id: 'banner', es: 'Banner Marketplace', en: 'Marketplace Banner', pt: 'Banner Marketplace' },
  { id: 'feed_cards', es: 'Tarjetas en Feed', en: 'In-Feed Cards', pt: 'Cartões no Feed' },
  { id: 'interstitial', es: 'Intersticial Destacado', en: 'Featured Interstitial', pt: 'Intersticial Destaque' },
  { id: 'email', es: 'Emails y Alertas', en: 'Collector Emails', pt: 'Emails e Alertas' },
] as const;

export function AdvertiseClient() {
  const t = useTranslations('advertise');
  const rawLocale = useLocale();
  const locale: SupportedLocale =
    rawLocale === 'en' || rawLocale === 'pt' ? rawLocale : 'es';

  const formatSectionRef = useRef<HTMLDivElement>(null);
  const worldsSectionRef = useRef<HTMLDivElement>(null);

  // Scroll to top on mount to prevent Next.js layout-shift scroll preservation bugs
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const tr = (key: string, fallback: LocalizedCopy): string =>
    t.has(key) ? t(key) : fallback[locale];

  // Interactive preview world state
  const [previewWorld, setPreviewWorld] = useState<TemplateCategory>('pokemon');

  // Modal state
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [selectedWorlds, setSelectedWorlds] = useState<string[]>([]);
  const [selectedPlacements, setSelectedPlacements] = useState<string[]>([]);
  const [sending, setSending] = useState(false);

  const openModalWithContext = (opts?: {
    world?: TemplateCategory;
    placement?: string;
  }) => {
    if (opts?.world) {
      setSelectedWorlds((prev) =>
        prev.includes(opts.world!) ? prev : [...prev, opts.world!]
      );
    }
    if (opts?.placement) {
      setSelectedPlacements((prev) =>
        prev.includes(opts.placement!) ? prev : [...prev, opts.placement!]
      );
    }
    setIsOpen(true);
  };

  const toggleWorldSelection = (worldId: string) => {
    setSelectedWorlds((prev) =>
      prev.includes(worldId)
        ? prev.filter((item) => item !== worldId)
        : [...prev, worldId]
    );
  };

  const togglePlacementSelection = (placementId: string) => {
    setSelectedPlacements((prev) =>
      prev.includes(placementId)
        ? prev.filter((item) => item !== placementId)
        : [...prev, placementId]
    );
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) {
      toast(t('modal.errorRequired'), 'error');
      return;
    }

    // Prepend structured targeting choices to the email body cleanly (no API schema changes)
    const contextParts: string[] = [];
    if (selectedWorlds.length > 0) {
      const worldLabels = selectedWorlds.map(
        (w) =>
          WORLD_CATALOG_META[w as TemplateCategory]?.defaultTitle ?? w
      );
      contextParts.push(`Mundos de interés: ${worldLabels.join(', ')}`);
    }
    if (selectedPlacements.length > 0) {
      const placementLabels = selectedPlacements.map(
        (p) => PLACEMENT_OPTIONS.find((opt) => opt.id === p)?.es ?? p
      );
      contextParts.push(`Formatos: ${placementLabels.join(', ')}`);
    }

    const finalMessage =
      contextParts.length > 0
        ? `[${contextParts.join(' · ')}]\n\n${message.trim()}`
        : message.trim();

    setSending(true);
    try {
      const response = await fetch('/api/advertise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          company: company.trim(),
          email: email.trim(),
          message: finalMessage,
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || t('modal.errorGeneric'));
      }

      toast(t('modal.success'), 'success');
      setName('');
      setCompany('');
      setEmail('');
      setMessage('');
      setSelectedWorlds([]);
      setSelectedPlacements([]);
      setIsOpen(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t('modal.errorGeneric');
      toast(msg, 'error');
    } finally {
      setSending(false);
    }
  }

  function scrollToFormats() {
    formatSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
  }

  const activePreset = WORLD_PREVIEW_PRESETS[previewWorld];
  const activeWorldMeta = WORLD_CATALOG_META[previewWorld];

  // Safely interpolate world name whether locale JSON uses `{world}` or legacy `${activeWorldMeta.defaultTitle}`
  const inquireThisWorldLabel = (() => {
    const fallback: LocalizedCopy = {
      es: `Consultar disponibilidad en ${activeWorldMeta.defaultTitle}`,
      en: `Check availability in ${activeWorldMeta.defaultTitle}`,
      pt: `Ver disponibilidade em ${activeWorldMeta.defaultTitle}`,
    };
    if (!t.has('sponsorship.inquireThisWorld')) {
      return fallback[locale];
    }
    try {
      const raw = t.raw('sponsorship.inquireThisWorld');
      if (typeof raw === 'string') {
        return raw
          .replace(/\$\{activeWorldMeta\.defaultTitle\}/g, activeWorldMeta.defaultTitle)
          .replace(/\{world\}/g, activeWorldMeta.defaultTitle);
      }
    } catch {
      // Fallback below
    }
    return fallback[locale];
  })();

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100 transition-colors">
      {/* 1. Hero Section — World-Targeted Sponsorships */}
      <section className="relative overflow-x-hidden bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white py-14 sm:py-18 lg:py-22 border-b border-indigo-900/60">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-amber-500/10 via-indigo-900/20 to-transparent pointer-events-none" />
        <div className="container mx-auto px-4 max-w-6xl relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-6 space-y-6">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-black bg-gold text-black uppercase tracking-wider">
                <Megaphone className="w-3.5 h-3.5" />
                {tr('sponsorship.heroBadge', {
                  es: 'PATROCINIOS POR MUNDO · ESPAÑA',
                  en: 'WORLD-TARGETED SPONSORSHIPS · SPAIN',
                  pt: 'PATROCÍNIOS POR MUNDO · ESPANHA',
                })}
              </span>

              <h1 className="text-[1.85rem] sm:text-4xl lg:text-[2.75rem] font-black tracking-tight leading-[1.1] uppercase">
                {tr('sponsorship.heroTitle', {
                  es: 'Tu tienda delante del coleccionista exacto que compra hoy',
                  en: 'Put your shop in front of active collectors ready to buy',
                  pt: 'A tua loja perante o colecionador certo no momento certo',
                })}
              </h1>

              <p className="text-base sm:text-lg text-indigo-100/90 font-medium leading-relaxed max-w-xl">
                {tr('sponsorship.heroSubtitle', {
                  es: 'Segmenta tu patrocinio por Mundo — Fútbol, Pokémon, Otros TCG, Kiosco o Deportes — en Web y App Android, con informes reales de impresiones, clics y CTR cada mes.',
                  en: 'Target your sponsorship by Collector World — Football, Pokémon, TCG, Kiosco or Sports — across Web & Android with verified monthly impressions, clicks & CTR reports.',
                  pt: 'Segmenta o teu patrocínio por Mundo — Futebol, Pokémon, TCG, Quiosque ou Desportos — na Web e App Android, com métricas reais de impressões, cliques e CTR.',
                })}
              </p>

              {/* 3 Trust Pillars (evergreen, honest, no stale numbers) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div className="bg-white/5 backdrop-blur-md rounded-xl p-3.5 border border-white/10">
                  <div className="flex items-center gap-2 text-gold font-black text-sm">
                    <Target className="w-4 h-4 shrink-0" />
                    <span>
                      {tr('sponsorship.pillar1Title', {
                        es: '5 Mundos',
                        en: '5 Worlds',
                        pt: '5 Mundos',
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-indigo-200/85 mt-1 leading-snug">
                    {tr('sponsorship.pillar1Desc', {
                      es: 'Fútbol, Pokémon, TCG, Kiosco y Deportes sin pagar tráfico irrelevante.',
                      en: 'Football, Pokémon, TCG, Kiosco & Sports with zero wasted reach.',
                      pt: 'Futebol, Pokémon, TCG, Quiosque e Desportos sem desperdício.',
                    })}
                  </p>
                </div>

                <div className="bg-white/5 backdrop-blur-md rounded-xl p-3.5 border border-white/10">
                  <div className="flex items-center gap-2 text-gold font-black text-sm">
                    <Smartphone className="w-4 h-4 shrink-0" />
                    <span>
                      {tr('sponsorship.pillar2Title', {
                        es: 'Web + Android',
                        en: 'Web + Android',
                        pt: 'Web + Android',
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-indigo-200/85 mt-1 leading-snug">
                    {tr('sponsorship.pillar2Desc', {
                      es: 'Banners, tarjetas nativas en el feed, intersticiales y emails.',
                      en: 'Banners, native feed cards, interstitials & collector emails.',
                      pt: 'Banners, cartões nativos no feed, intersticiais e emails.',
                    })}
                  </p>
                </div>

                <div className="bg-white/5 backdrop-blur-md rounded-xl p-3.5 border border-white/10">
                  <div className="flex items-center gap-2 text-gold font-black text-sm">
                    <BarChart3 className="w-4 h-4 shrink-0" />
                    <span>
                      {tr('sponsorship.pillar3Title', {
                        es: 'ROI Medible',
                        en: 'Measurable ROI',
                        pt: 'ROI Mensurável',
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-indigo-200/85 mt-1 leading-snug">
                    {tr('sponsorship.pillar3Desc', {
                      es: 'Impresiones reales en pantalla, clics directos y CTR transparente.',
                      en: 'Verified viewport impressions, direct clicks & transparent CTR.',
                      pt: 'Impressões verificadas, cliques diretos e CTR transparente.',
                    })}
                  </p>
                </div>
              </div>

              {/* Hero CTAs */}
              <div className="flex flex-col sm:flex-row gap-3.5 pt-2">
                <button
                  type="button"
                  onClick={() => openModalWithContext({ world: previewWorld })}
                  className="inline-flex items-center justify-center gap-2 bg-gold text-black font-black px-7 py-4 rounded-xl border-2 border-black shadow-[4px_4px_0px_0px_rgba(255,255,255,0.95)] hover:shadow-[6px_6px_0px_0px_rgba(255,255,255,0.95)] hover:-translate-y-0.5 transition-all text-base select-none cursor-pointer"
                >
                  {tr('sponsorship.ctaPrimary', {
                    es: 'Reservar mi Mundo',
                    en: 'Reserve your World',
                    pt: 'Reservar o meu Mundo',
                  })}
                  <ArrowRight className="w-5 h-5 stroke-[3]" />
                </button>

                <button
                  type="button"
                  onClick={scrollToFormats}
                  className="inline-flex items-center justify-center gap-2 bg-white/5 backdrop-blur-sm hover:bg-white/10 text-white font-bold px-6 py-4 rounded-xl border-2 border-white/20 hover:border-white/40 transition-all text-base select-none cursor-pointer"
                >
                  {tr('sponsorship.ctaFormats', {
                    es: 'Ver formatos disponibles',
                    en: 'See ad formats',
                    pt: 'Ver formatos disponíveis',
                  })}
                </button>
              </div>
            </div>

            {/* Right Interactive Live Placement Demo */}
            <div className="lg:col-span-6 relative">
              <div className="absolute -inset-2 bg-indigo-500/15 blur-3xl rounded-3xl pointer-events-none" />

              <div className="relative bg-slate-900/95 border border-white/15 rounded-2xl shadow-2xl overflow-hidden">
                {/* Interactive World Switcher Header */}
                <div className="px-4 py-3 bg-slate-950/90 border-b border-white/10 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-gold" />
                      {tr('sponsorship.previewHeader', {
                        es: 'Simulador en vivo · Elige un Mundo',
                        en: 'Live preview · Pick a World',
                        pt: 'Pré-visualização · Escolhe um Mundo',
                      })}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">
                      cambiocromos.com/{locale}/marketplace
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {WORLD_ORDER.map((worldId) => {
                      const preset = WORLD_PREVIEW_PRESETS[worldId];
                      const meta = WORLD_CATALOG_META[worldId];
                      const selected = previewWorld === worldId;
                      return (
                        <button
                          key={worldId}
                          type="button"
                          onClick={() => setPreviewWorld(worldId)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            selected
                              ? 'bg-gold text-black shadow-sm'
                              : 'bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10'
                          }`}
                        >
                          <span>{preset.emoji}</span>
                          <span>{meta.defaultTitle}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Mockup Body: Native Banner + Native Feed Card (no fake stars!) */}
                <div className="p-4 sm:p-5 space-y-4">
                  {/* Mocked Marketplace Hero Banner */}
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      {tr('sponsorship.previewBannerLabel', {
                        es: '1. Banner superior en Marketplace y Publicación',
                        en: '1. Marketplace & Listing Header Banner',
                        pt: '1. Banner superior no Marketplace',
                      })}
                    </div>
                    <div className="flex items-center gap-3 bg-gradient-to-r from-amber-50 to-orange-50 text-gray-900 border border-amber-300/80 rounded-xl p-2.5 sm:p-3 shadow-sm">
                      <div className="w-11 h-12 rounded-lg bg-white border border-amber-200/70 flex items-center justify-center shrink-0 overflow-hidden p-1">
                        <img
                          src={activeWorldMeta.fallbackCovers[0]}
                          alt={activeWorldMeta.defaultTitle}
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded text-[8px] font-black bg-amber-200/80 text-amber-900 uppercase">
                            {tr('sponsorship.sponsoredPill', {
                              es: 'Patrocinado',
                              en: 'Sponsored',
                              pt: 'Patrocinado',
                            })}
                          </span>
                          <span className="text-[10px] font-bold text-amber-800/80">
                            {activePreset.emoji} {activeWorldMeta.defaultTitle}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm font-black text-amber-950 truncate mt-0.5">
                          {activePreset.shopName[locale]}
                        </p>
                        <p className="text-[10px] text-amber-900/75 truncate">
                          {activePreset.shopSubtitle[locale]}
                        </p>
                      </div>
                      <span className="shrink-0 inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-lg bg-amber-500 text-white text-[10px] font-black uppercase">
                        {activePreset.shopCta[locale]}
                        <ChevronRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>

                  {/* Mocked Feed Row: Real Listing + Sponsored Card */}
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      {tr('sponsorship.previewFeedLabel', {
                        es: '2. Tarjeta nativa en Posición 1 y 20 del feed (incluso al filtrar colección)',
                        en: '2. Native In-Feed Card at Position 1 & 20 (even inside filtered albums)',
                        pt: '2. Cartão nativo na Posição 1 e 20 do feed',
                      })}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      {/* Sponsored Card Preview (Clean Local Shop Style — No Fake Amazon Stars!) */}
                      <div className="bg-white text-gray-900 rounded-xl border border-indigo-200 overflow-hidden shadow-md flex flex-col">
                        <div className="relative h-24 bg-gradient-to-br from-indigo-50 to-amber-50/40 flex items-center justify-center p-2 border-b border-gray-100">
                          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase bg-[#E8E6F8] text-[#533FC6]">
                            🛡️ {tr('sponsorship.recommendedPill', {
                              es: 'Recomendado',
                              en: 'Recommended',
                              pt: 'Recomendado',
                            })}
                          </span>
                          <img
                            src={activeWorldMeta.fallbackCovers[1]}
                            alt={activePreset.shopName[locale]}
                            className="max-h-full max-w-full object-contain"
                          />
                        </div>
                        <div className="p-2.5 flex-1 flex flex-col gap-1">
                          <span className="inline-flex w-fit px-1.5 py-0.5 rounded text-[8px] font-black uppercase bg-amber-100 text-amber-800">
                            {tr('sponsorship.partnerShop', {
                              es: 'Tienda colaboradora',
                              en: 'Partner shop',
                              pt: 'Loja parceira',
                            })}
                          </span>
                          <p className="text-[11px] font-bold text-gray-900 line-clamp-1">
                            {activePreset.shopName[locale]}
                          </p>
                          <div className="mt-auto pt-1.5">
                            <div className="w-full py-1.5 px-2 rounded-lg bg-[#533FC6] text-white text-[9px] font-black uppercase flex items-center justify-between">
                              <span className="truncate">{activePreset.shopCta[locale]}</span>
                              <ChevronRight className="w-3 h-3 shrink-0" />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Adjacent Collector Listing + Live Measurement Panel */}
                      <div className="flex flex-col gap-2.5">
                        <div className="bg-slate-800/80 border border-white/10 rounded-xl p-3 flex-1 flex flex-col justify-between">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase text-indigo-300">
                              {tr('sponsorship.reportPreviewTitle', {
                                es: 'Informe mensual incluido',
                                en: 'Monthly report included',
                                pt: 'Relatório mensal incluído',
                              })}
                            </span>
                            <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                          </div>
                          <div className="space-y-1.5 mt-2">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-slate-400 flex items-center gap-1">
                                <Eye className="w-3 h-3 text-blue-400" />
                                {tr('sponsorship.metricImpressions', {
                                  es: 'Impresiones visibles',
                                  en: 'Visible impressions',
                                  pt: 'Impressões visíveis',
                                })}
                              </span>
                              <span className="font-bold text-emerald-400">✓ 30d + Total</span>
                            </div>
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-slate-400 flex items-center gap-1">
                                <MousePointerClick className="w-3 h-3 text-emerald-400" />
                                {tr('sponsorship.metricClicks', {
                                  es: 'Clics a tu tienda',
                                  en: 'Clicks to your store',
                                  pt: 'Cliques na tua loja',
                                })}
                              </span>
                              <span className="font-bold text-emerald-400">✓ Verificados</span>
                            </div>
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-slate-400 flex items-center gap-1">
                                <BarChart3 className="w-3 h-3 text-amber-400" />
                                {tr('sponsorship.metricCtr', {
                                  es: 'CTR real por slot',
                                  en: 'Real CTR per slot',
                                  pt: 'CTR real por espaço',
                                })}
                              </span>
                              <span className="font-bold text-amber-400">✓ En vivo</span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => openModalWithContext({ world: previewWorld })}
                          className="w-full py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <span>{inquireThisWorldLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Target by World — 5 Collector Worlds */}
      <section
        ref={worldsSectionRef}
        className="py-16 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 transition-colors"
      >
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="max-w-3xl mb-10">
            <span className="text-xs font-black tracking-widest text-indigo-600 dark:text-indigo-400 uppercase block mb-2">
              {tr('sponsorship.worldsBadge', {
                es: 'SEGMENTACIÓN POR MUNDO',
                en: 'WORLD-LEVEL TARGETING',
                pt: 'SEGMENTAÇÃO POR MUNDO',
              })}
            </span>
            <h2 className="text-2xl sm:text-3xl font-black uppercase text-gray-900 dark:text-white leading-tight">
              {tr('sponsorship.worldsTitle', {
                es: 'Anúnciate solo donde está tu cliente ideal',
                en: 'Sponsor only the worlds your customers collect',
                pt: 'Anuncia apenas nos mundos onde estão os teus clientes',
              })}
            </h2>
            <p className="text-gray-600 dark:text-gray-300 font-medium mt-3 leading-relaxed">
              {tr('sponsorship.worldsSubtitle', {
                es: 'Cada coleccionista elige su Mundo y filtra sus álbumes activos. Tu tienda aparece justo cuando buscan sobres, cartas, cajas o fundas de su colección.',
                en: 'Every collector chooses their World and filters active albums. Your store shows up right when they look for packs, singles, sealed boxes or sleeves.',
                pt: 'Cada colecionador escolhe o seu Mundo e filtra os seus álbuns ativos. A tua loja aparece quando procuram saquetas, cartas, caixas ou protetores.',
              })}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {WORLD_ORDER.map((worldId) => {
              const meta = WORLD_CATALOG_META[worldId];
              const preset = WORLD_PREVIEW_PRESETS[worldId];
              return (
                <div
                  key={worldId}
                  className="group rounded-2xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/60 overflow-hidden hover:border-indigo-400 dark:hover:border-gold/70 hover:shadow-lg transition-all flex flex-col"
                >
                  {/* Visual Strip with Real Album Covers */}
                  <div
                    className={`h-28 bg-gradient-to-br ${meta.stageClass} px-4 py-3 flex items-center justify-between gap-3 border-b border-gray-200/70 dark:border-gray-700/70`}
                  >
                    <div>
                      <span className="text-2xl leading-none block mb-1">
                        {preset.emoji}
                      </span>
                      <h3 className="text-lg font-black uppercase text-gray-900 dark:text-white leading-tight">
                        {meta.defaultTitle}
                      </h3>
                    </div>
                    <div className="flex items-center -space-x-3 shrink-0">
                      {meta.fallbackCovers.slice(0, 3).map((cover, idx) => (
                        <div
                          key={cover}
                          className="w-12 h-16 rounded-md bg-white border border-gray-200 shadow-sm overflow-hidden p-0.5 transition-transform duration-300 group-hover:scale-105"
                          style={{
                            transform:
                              idx === 0
                                ? 'rotate(-5deg)'
                                : idx === 2
                                  ? 'rotate(5deg)'
                                  : undefined,
                            zIndex: idx === 1 ? 10 : 1,
                          }}
                        >
                          <img
                            src={cover}
                            alt={meta.defaultTitle}
                            className="w-full h-full object-contain"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Card Details */}
                  <div className="p-4 flex-1 flex flex-col gap-2.5">
                    <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                      {preset.collections[locale]}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 flex items-start gap-1.5">
                      <Store className="w-3.5 h-3.5 text-indigo-500 dark:text-gold shrink-0 mt-0.5" />
                      <span>{preset.idealFor[locale]}</span>
                    </p>

                    <div className="mt-auto pt-3 border-t border-gray-200/70 dark:border-gray-800 flex items-center justify-between">
                      <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                        {tr('sponsorship.exclusiveSlot', {
                          es: '1 patrocinador por espacio',
                          en: '1 sponsor per slot',
                          pt: '1 patrocinador por espaço',
                        })}
                      </span>
                      <button
                        type="button"
                        onClick={() => openModalWithContext({ world: worldId })}
                        className="inline-flex items-center gap-1 text-xs font-black text-indigo-600 dark:text-gold hover:underline cursor-pointer"
                      >
                        {tr('sponsorship.askWorld', {
                          es: 'Solicitar',
                          en: 'Inquire',
                          pt: 'Pedir info',
                        })}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Multi-World Global Card */}
            <div className="rounded-2xl border-2 border-dashed border-indigo-300 dark:border-gold/50 bg-indigo-50/50 dark:bg-indigo-950/20 p-5 flex flex-col justify-between">
              <div className="space-y-2.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-indigo-600 text-white">
                  🌍 {tr('sponsorship.allWorldsBadge', {
                    es: 'Cobertura global',
                    en: 'Global coverage',
                    pt: 'Cobertura global',
                  })}
                </span>
                <h3 className="text-lg font-black uppercase text-gray-900 dark:text-white">
                  {tr('sponsorship.allWorldsTitle', {
                    es: '¿Vendes varias categorías o accesorios?',
                    en: 'Sell multiple categories or accessories?',
                    pt: 'Vendes várias categorias ou acessórios?',
                  })}
                </h3>
                <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                  {tr('sponsorship.allWorldsDesc', {
                    es: 'Combina varios Mundos (p. ej. Pokémon + Otros TCG) o reserva presencia global para tiendas multitemáticas, fundas, archivadores y envíos a toda España.',
                    en: 'Combine multiple Worlds (e.g. Pokémon + TCG) or book global presence for multi-category shops, sleeves, binders & nationwide delivery.',
                    pt: 'Combina vários Mundos ou reserva presença global para lojas multitemáticas, protetores e envios nacionais.',
                  })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openModalWithContext()}
                className="mt-4 w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {tr('sponsorship.allWorldsCta', {
                  es: 'Diseñar pack a medida',
                  en: 'Build a custom pack',
                  pt: 'Criar pack à medida',
                })}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Native Sponsorship Formats (Replacing outdated Floating Footer Banner) */}
      <section
        ref={formatSectionRef}
        className="py-16 bg-gray-50 dark:bg-gray-900/60 border-b border-gray-200 dark:border-gray-800 transition-colors"
      >
        <div className="container mx-auto px-4 max-w-6xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div className="max-w-2xl">
              <span className="text-xs font-black tracking-widest text-indigo-600 dark:text-indigo-400 uppercase block mb-2">
                {tr('sponsorship.formatsBadge', {
                  es: 'FORMATOS NATIVOS Y NO INTRUSIVOS',
                  en: 'NATIVE, NON-INTRUSIVE FORMATS',
                  pt: 'FORMATOS NATIVOS E NÃO INTRUSIVOS',
                })}
              </span>
              <h2 className="text-2xl sm:text-3xl font-black uppercase text-gray-900 dark:text-white leading-tight">
                {tr('sponsorship.formatsTitle', {
                  es: '4 espacios reales integrados en el día a día del coleccionista',
                  en: '4 native placements integrated into daily collector activity',
                  pt: '4 espaços nativos integrados no dia a dia do colecionador',
                })}
              </h2>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 max-w-sm">
              {tr('sponsorship.formatsNote', {
                es: 'Sin banners molestos ni estrellas falsas: creatividades adaptadas a tu marca con enlace directo a tu tienda online o WhatsApp.',
                en: 'No intrusive pop-ups or fake ratings: clean brand creatives linking straight to your online shop or catalog.',
                pt: 'Sem banners incómodos nem estrelas falsas: criativos adaptados à tua loja com link direto.',
              })}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Format 1: Header Banner */}
            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6 shadow-sm flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-600 dark:text-gold flex items-center justify-center">
                    <LayoutTemplate className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                    {tr('sponsorship.format1Tag', {
                      es: 'Máxima visibilidad',
                      en: 'Top visibility',
                      pt: 'Máxima visibilidade',
                    })}
                  </span>
                </div>
                <h3 className="text-xl font-black text-gray-900 dark:text-white">
                  {tr('sponsorship.format1Title', {
                    es: 'Banner en Marketplace y Publicación',
                    en: 'Marketplace & Publish Header Banner',
                    pt: 'Banner no Marketplace e Publicação',
                  })}
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                  {tr('sponsorship.format1Desc', {
                    es: 'Franja destacada en la parte superior del Marketplace (web + app) y al publicar anuncios. Ideal para tiendas que quieren presencia constante en su Mundo.',
                    en: 'High-visibility header strip at the top of the Marketplace and listing creation flow. Ideal for shops seeking steady awareness in their World.',
                    pt: 'Faixa em destaque no topo do Marketplace e ao publicar anúncios. Ideal para presença constante no teu Mundo.',
                  })}
                </p>
                <ul className="space-y-1.5 text-xs text-gray-600 dark:text-gray-300 pt-1">
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>
                      {tr('sponsorship.format1Bullet1', {
                        es: 'Segmentado por Mundo con exclusividad en el espacio',
                        en: 'World-targeted with exclusive slot ownership',
                        pt: 'Segmentado por Mundo com exclusividade no espaço',
                      })}
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>
                      {tr('sponsorship.format1Bullet2', {
                        es: 'Medición real de impresiones en pantalla y clics',
                        en: 'Verified viewport impression & click tracking',
                        pt: 'Medição real de impressões e cliques',
                      })}
                    </span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => openModalWithContext({ placement: 'banner' })}
                className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-indigo-600 dark:text-gold hover:underline cursor-pointer pt-2"
              >
                {tr('sponsorship.askFormat', {
                  es: 'Consultar tarifa de este formato',
                  en: 'Ask pricing for this format',
                  pt: 'Pedir tarifa deste formato',
                })}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Format 2: In-Feed Sponsored Cards */}
            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6 shadow-sm flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                    {tr('sponsorship.format2Tag', {
                      es: 'Mayor CTR',
                      en: 'Highest CTR',
                      pt: 'Maior CTR',
                    })}
                  </span>
                </div>
                <h3 className="text-xl font-black text-gray-900 dark:text-white">
                  {tr('sponsorship.format2Title', {
                    es: 'Tarjetas Patrocinadas en el Feed (Pos. 1 y 20)',
                    en: 'In-Feed Sponsored Cards (Pos. 1 & 20)',
                    pt: 'Cartões Patrocinados no Feed (Pos. 1 e 20)',
                  })}
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                  {tr('sponsorship.format2Desc', {
                    es: 'Integrada de forma nativa junto a los anuncios del Marketplace — permanece visible incluso cuando el coleccionista filtra por un álbum concreto de tu Mundo.',
                    en: 'Natively integrated inside the Marketplace grid — stays visible even when collectors filter a specific album in your World.',
                    pt: 'Integrada nativamente na grelha do Marketplace — mantém-se visível mesmo ao filtrar um álbum específico.',
                  })}
                </p>
                <ul className="space-y-1.5 text-xs text-gray-600 dark:text-gray-300 pt-1">
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>
                      {tr('sponsorship.format2Bullet1', {
                        es: 'Imagen de producto o logo + botón CTA personalizado',
                        en: 'Product photo or shop logo + custom CTA button',
                        pt: 'Foto de produto ou logo + botão CTA personalizado',
                      })}
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>
                      {tr('sponsorship.format2Bullet2', {
                        es: 'Visible en usuarios registrados y en el explorador público',
                        en: 'Visible to signed-in collectors and public marketplace visitors',
                        pt: 'Visível para utilizadores registados e visitantes públicos',
                      })}
                    </span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => openModalWithContext({ placement: 'feed_cards' })}
                className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-indigo-600 dark:text-gold hover:underline cursor-pointer pt-2"
              >
                {tr('sponsorship.askFormat', {
                  es: 'Consultar tarifa de este formato',
                  en: 'Ask pricing for this format',
                  pt: 'Pedir tarifa deste formato',
                })}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Format 3: Full-Screen Interstitial */}
            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6 shadow-sm flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                    <Maximize2 className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
                    {tr('sponsorship.format3Tag', {
                      es: 'Lanzamientos',
                      en: 'Launches',
                      pt: 'Lançamentos',
                    })}
                  </span>
                </div>
                <h3 className="text-xl font-black text-gray-900 dark:text-white">
                  {tr('sponsorship.format3Title', {
                    es: 'Intersticial Destacado por Mundo',
                    en: 'World-Targeted Spotlight Interstitial',
                    pt: 'Intersticial em Destaque por Mundo',
                  })}
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                  {tr('sponsorship.format3Desc', {
                    es: 'Cartel a pantalla completa al iniciar sesión o navegar en web, con frecuencia controlada para no saturar. Perfecto para preventas, lanzamientos de cajas o promociones puntuales.',
                    en: 'Full-screen showcase on login and web navigation with respectful frequency caps. Ideal for box preorders, new set launches or seasonal promos.',
                    pt: 'Cartaz em ecrã inteiro com frequência controlada. Perfeito para pré-vendas, lançamentos e promoções.',
                  })}
                </p>
                <ul className="space-y-1.5 text-xs text-gray-600 dark:text-gray-300 pt-1">
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>
                      {tr('sponsorship.format3Bullet1', {
                        es: 'Creatividad limpia adaptada a móvil y escritorio',
                        en: 'Clean creative tailored for mobile & desktop',
                        pt: 'Criatividade adaptada a telemóvel e desktop',
                      })}
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>
                      {tr('sponsorship.format3Bullet2', {
                        es: 'Seguimiento completo de impresiones, clics y cierres',
                        en: 'Full tracking of impressions, clicks & dismissals',
                        pt: 'Seguimento completo de impressões e cliques',
                      })}
                    </span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => openModalWithContext({ placement: 'interstitial' })}
                className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-indigo-600 dark:text-gold hover:underline cursor-pointer pt-2"
              >
                {tr('sponsorship.askFormat', {
                  es: 'Consultar tarifa de este formato',
                  en: 'Ask pricing for this format',
                  pt: 'Pedir tarifa deste formato',
                })}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Format 4: Collector Emails & Alerts */}
            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6 shadow-sm flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-11 h-11 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <Mail className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                    {tr('sponsorship.format4Tag', {
                      es: 'Alta apertura',
                      en: 'High open rate',
                      pt: 'Alta abertura',
                    })}
                  </span>
                </div>
                <h3 className="text-xl font-black text-gray-900 dark:text-white">
                  {tr('sponsorship.format4Title', {
                    es: 'Emails de Alertas y Resúmenes',
                    en: 'Collector Alerts & Digest Emails',
                    pt: 'Emails de Alertas e Resumos',
                  })}
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                  {tr('sponsorship.format4Desc', {
                    es: 'Módulo patrocinado dentro de los correos transaccionales y alertas de cromos buscados — llegando directo a la bandeja de entrada de usuarios con intención real.',
                    en: 'Dedicated sponsor block inside collector alert and digest emails — landing right in the inbox of users actively hunting cards.',
                    pt: 'Bloco patrocinado nos emails de alertas e resumos — diretamente na caixa de entrada de colecionadores ativos.',
                  })}
                </p>
                <ul className="space-y-1.5 text-xs text-gray-600 dark:text-gray-300 pt-1">
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>
                      {tr('sponsorship.format4Bullet1', {
                        es: 'Compatible con códigos descuento exclusivos para CambioCromos',
                        en: 'Great for exclusive CambioCromos discount codes',
                        pt: 'Ideal para códigos de desconto exclusivos',
                      })}
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>
                      {tr('sponsorship.format4Bullet2', {
                        es: 'Complemento ideal junto a Banner + Tarjeta de Feed',
                        en: 'Ideal add-on alongside Banner + In-Feed Card',
                        pt: 'Complemento ideal junto ao Banner + Cartão de Feed',
                      })}
                    </span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => openModalWithContext({ placement: 'email' })}
                className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-indigo-600 dark:text-gold hover:underline cursor-pointer pt-2"
              >
                {tr('sponsorship.askFormat', {
                  es: 'Consultar tarifa de este formato',
                  en: 'Ask pricing for this format',
                  pt: 'Pedir tarifa deste formato',
                })}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Transparency, Trust & Media Section */}
      <section className="py-16 bg-white dark:bg-gray-800 transition-colors">
        <div className="container mx-auto px-4 max-w-6xl space-y-14">
          {/* 3 Transparency Guarantees */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-2xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 p-6 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="text-base font-black uppercase text-gray-900 dark:text-white">
                {tr('sponsorship.trust1Title', {
                  es: '100% audiencia coleccionista',
                  en: '100% collector audience',
                  pt: '100% audiência colecionadora',
                })}
              </h3>
              <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                {tr('sponsorship.trust1Desc', {
                  es: 'Sin bots ni tráfico genérico: cada visita es un usuario gestionando su álbum, buscando un cromo o cerrando un intercambio en España.',
                  en: 'Zero generic traffic: every session is a collector managing an album, hunting missing cards or completing a trade.',
                  pt: 'Sem tráfego genérico: cada visita é um colecionador a gerir o seu álbum ou a fechar uma troca.',
                })}
              </p>
            </div>

            <div className="rounded-2xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 p-6 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <BarChart3 className="w-5 h-5" />
              </div>
              <h3 className="text-base font-black uppercase text-gray-900 dark:text-white">
                {tr('sponsorship.trust2Title', {
                  es: 'Métricas verificables cada mes',
                  en: 'Verifiable monthly metrics',
                  pt: 'Métricas verificáveis todos os meses',
                })}
              </h3>
              <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                {tr('sponsorship.trust2Desc', {
                  es: 'Registramos impresiones visibles y clics reales en cada espacio para que midas tu retorno desde el primer mes con total claridad.',
                  en: 'We track visible impressions and real clicks on every placement so you measure ROI clearly from month one.',
                  pt: 'Registamos impressões visíveis e cliques reais em cada espaço para medires o retorno com clareza.',
                })}
              </p>
            </div>

            <div className="rounded-2xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 p-6 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-gold flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="text-base font-black uppercase text-gray-900 dark:text-white">
                {tr('sponsorship.trust3Title', {
                  es: 'Sin permanencia y puesta en marcha ágil',
                  en: 'No lock-in & fast onboarding',
                  pt: 'Sem fidelização e arranque rápido',
                })}
              </h3>
              <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                {tr('sponsorship.trust3Desc', {
                  es: 'Nos envías tu logo, oferta y enlace (o cupón) y dejamos tu campaña lista en menos de 24h, con factura y trato directo con los fundadores.',
                  en: 'Send us your logo, offer and link (or coupon code) and we launch within 24 hours — with proper invoicing and direct founder support.',
                  pt: 'Envia o teu logo, oferta e link e lançamos a campanha em menos de 24h, com fatura e contacto direto.',
                })}
              </p>
            </div>
          </div>

          {/* Media Press Strip (real verified appearances) */}
          <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 p-6 sm:p-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-5 space-y-2">
                <span className="text-xs font-black tracking-widest text-indigo-600 dark:text-indigo-400 uppercase block">
                  {t('media.sectionBadge')}
                </span>
                <h3 className="text-2xl font-black uppercase text-gray-900 dark:text-white leading-tight">
                  {t('media.title')}
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                  {t('media.description')}
                </p>
              </div>

              <div className="lg:col-span-7 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-center">
                  <a
                    href="https://okdiario.com/baleares/brillante-idea-tres-mallorquines-que-coleccionistas-intercambien-cromos-futbol-terminen-album-17009604"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-12 bg-white dark:bg-gray-800 rounded-xl flex items-center justify-center font-black text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 text-xs tracking-tighter hover:border-indigo-400 transition-colors"
                  >
                    okdiario
                  </a>
                  <a
                    href="https://www.cope.es/emisoras/illes-balears/baleares/mallorca/noticias/tres-amigos-reinventan-intercambio-cromos-web-creada-mallorca-20260525_3370884.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-12 bg-white dark:bg-gray-800 rounded-xl flex items-center justify-center font-extrabold text-blue-600 dark:text-blue-400 border border-gray-200 dark:border-gray-700 text-xs italic tracking-wider hover:border-indigo-400 transition-colors"
                  >
                    COPE
                  </a>
                  <a
                    href="https://www.ultimahora.es/noticias/sociedad/2026/06/03/2641593/tres-mallorquines-crean-aplicacion-referencia-para-cambiar-cromos.html"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-12 bg-red-600 text-white rounded-xl flex items-center justify-center font-serif font-black border border-red-700 text-[10px] tracking-tight leading-none text-center px-1.5 hover:bg-red-700 transition-colors"
                  >
                    Última Hora
                  </a>
                  <div className="h-12 bg-white dark:bg-gray-800 rounded-xl flex items-center justify-center font-serif font-black text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 text-[10px] tracking-tighter leading-none text-center px-1.5 select-none">
                    Diario de Mallorca
                  </div>
                  <div className="col-span-2 sm:col-span-1 h-12 bg-white dark:bg-gray-800 rounded-xl flex items-center justify-center font-black text-pink-500 border border-gray-200 dark:border-gray-700 text-[10px] tracking-tighter select-none">
                    iB3 RADIO
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Bottom Conversion CTA Banner */}
      <section className="py-14 bg-gray-50 dark:bg-gray-900 transition-colors">
        <div className="container mx-auto px-4 max-w-4xl">
          <div className="bg-gradient-to-r from-slate-900 via-indigo-900 to-indigo-800 text-white rounded-2xl p-8 md:p-11 shadow-xl border border-indigo-700/60 flex flex-col md:flex-row items-center justify-between gap-7 relative overflow-hidden">
            <div className="absolute -right-10 -bottom-10 w-48 h-48 bg-gold/10 rounded-full blur-2xl pointer-events-none" />

            <div className="flex items-start sm:items-center gap-5 relative z-10">
              <div className="p-3.5 rounded-2xl bg-white/10 border border-white/15 hidden sm:flex items-center justify-center shrink-0">
                <Megaphone className="w-7 h-7 text-gold" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-xl sm:text-2xl font-black uppercase tracking-tight">
                  {tr('sponsorship.bottomCtaTitle', {
                    es: '¿Tienes una tienda de cartas, kiosco o marca de coleccionismo?',
                    en: 'Run a card shop, newsstand or collector brand?',
                    pt: 'Tens uma loja de cartas, quiosque ou marca de colecionismo?',
                  })}
                </h3>
                <p className="text-indigo-100/90 font-medium text-sm sm:text-base max-w-xl">
                  {tr('sponsorship.bottomCtaSubtitle', {
                    es: 'Escríbenos qué Mundo te interesa y te enviaremos disponibilidad actual y tarifas mensuales sin compromiso.',
                    en: 'Tell us which World fits your shop and we will send current slot availability and monthly rates with zero obligation.',
                    pt: 'Diz-nos qual Mundo te interessa e enviaremos disponibilidade e tarifas mensais sem compromisso.',
                  })}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openModalWithContext()}
              className="inline-flex items-center justify-center gap-2 bg-gold text-black font-black px-6 py-4 rounded-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-0.5 transition-all text-base border-2 border-black flex-shrink-0 cursor-pointer w-full md:w-auto relative z-10"
            >
              {t('cta.info')}
              <ArrowRight className="w-5 h-5 stroke-[3]" />
            </button>
          </div>
        </div>
      </section>

      {/* 6. Sponsorship Inquiry Modal */}
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent
          showCloseButton={false}
          className="w-[calc(100vw-1.5rem)] max-w-lg bg-white dark:bg-gray-800 border-4 border-black text-gray-900 dark:text-white rounded-2xl shadow-2xl p-0 overflow-hidden max-h-[88dvh] flex flex-col"
        >
          <DialogHeader className="relative bg-indigo-600 text-white p-4 sm:p-5 pb-3.5 border-b-4 border-black shrink-0 text-left">
            <DialogClose
              aria-label={tr('sponsorship.modalCancel', {
                es: 'Cerrar',
                en: 'Close',
                pt: 'Fechar',
              })}
              className="absolute top-3.5 right-3.5 inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/15 hover:bg-white/30 text-white border border-white/35 shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-gold cursor-pointer"
            >
              <X className="w-4 h-4 stroke-[2.75]" />
            </DialogClose>
            <DialogTitle className="text-lg sm:text-xl font-black uppercase text-white flex items-center gap-2 pr-10">
              <MessageSquare className="w-5 h-5 stroke-[2.5] shrink-0" />
              <span>{t('modal.title')}</span>
            </DialogTitle>
            <DialogDescription className="text-indigo-100 font-medium text-xs sm:text-sm mt-1 leading-snug pr-8">
              {t('modal.description')}{' '}
              <a
                href="mailto:info@cambiocromos.com"
                className="font-bold underline text-gold hover:text-yellow-300"
              >
                info@cambiocromos.com
              </a>
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSubmit}
            className="p-4 sm:p-5 space-y-3 overflow-y-auto flex-1 min-h-0"
          >
            {/* Optional Quick World Picker */}
            <div>
              <label className="text-xs font-black text-gray-700 dark:text-gray-300 mb-1 block uppercase tracking-wider">
                {tr('sponsorship.modalWorldsLabel', {
                  es: 'Mundos de interés (opcional)',
                  en: 'Target Worlds (optional)',
                  pt: 'Mundos de interesse (opcional)',
                })}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {WORLD_ORDER.map((worldId) => {
                  const meta = WORLD_CATALOG_META[worldId];
                  const preset = WORLD_PREVIEW_PRESETS[worldId];
                  const active = selectedWorlds.includes(worldId);
                  return (
                    <button
                      key={worldId}
                      type="button"
                      disabled={sending}
                      onClick={() => toggleWorldSelection(worldId)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-gray-50 dark:bg-gray-900 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:border-indigo-400'
                      }`}
                    >
                      {preset.emoji} {meta.defaultTitle}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Quick Formats Picker */}
            <div>
              <label className="text-xs font-black text-gray-700 dark:text-gray-300 mb-1 block uppercase tracking-wider">
                {tr('sponsorship.modalFormatsLabel', {
                  es: 'Formatos de interés (opcional)',
                  en: 'Preferred formats (optional)',
                  pt: 'Formatos de interesse (opcional)',
                })}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {PLACEMENT_OPTIONS.map((opt) => {
                  const active = selectedPlacements.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={sending}
                      onClick={() => togglePlacementSelection(opt.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-gold text-black border-black'
                          : 'bg-gray-50 dark:bg-gray-900 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:border-indigo-400'
                      }`}
                    >
                      {opt[locale]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Name + Company side-by-side on desktop to fit cleanly within 900px viewport */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-black text-gray-700 dark:text-gray-300 mb-1 block uppercase tracking-wider">
                  {t('modal.labelName')} *
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-400 dark:text-gray-500 pointer-events-none">
                    <Users className="w-4 h-4" />
                  </span>
                  <Input
                    required
                    type="text"
                    disabled={sending}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="pl-9 bg-gray-50 dark:bg-gray-900 border-2 border-black focus-visible:ring-indigo-500 text-gray-900 dark:text-white font-semibold rounded-xl h-10 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-black text-gray-700 dark:text-gray-300 mb-1 block uppercase tracking-wider">
                  {t('modal.labelCompany')}
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-400 dark:text-gray-500 pointer-events-none">
                    <Building2 className="w-4 h-4" />
                  </span>
                  <Input
                    type="text"
                    disabled={sending}
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className="pl-9 bg-gray-50 dark:bg-gray-900 border-2 border-black focus-visible:ring-indigo-500 text-gray-900 dark:text-white font-semibold rounded-xl h-10 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Email input */}
            <div>
              <label className="text-xs font-black text-gray-700 dark:text-gray-300 mb-1 block uppercase tracking-wider">
                {t('modal.labelEmail')} *
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-400 dark:text-gray-500 pointer-events-none">
                  <Mail className="w-4 h-4" />
                </span>
                <Input
                  required
                  type="email"
                  disabled={sending}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-9 bg-gray-50 dark:bg-gray-900 border-2 border-black focus-visible:ring-indigo-500 text-gray-900 dark:text-white font-semibold rounded-xl h-10 text-sm"
                />
              </div>
            </div>

            {/* Message input */}
            <div>
              <label className="text-xs font-black text-gray-700 dark:text-gray-300 mb-1 block uppercase tracking-wider">
                {t('modal.labelMessage')} *
              </label>
              <Textarea
                required
                disabled={sending}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t('modal.placeholderMessage')}
                rows={3}
                className="bg-gray-50 dark:bg-gray-900 border-2 border-black focus-visible:ring-indigo-500 text-gray-900 dark:text-white font-semibold rounded-xl p-2.5 text-sm resize-none"
              />
            </div>

            {/* Footer Buttons */}
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2.5 border-t border-gray-200 dark:border-gray-700">
              <Button
                type="button"
                variant="secondary"
                disabled={sending}
                onClick={() => setIsOpen(false)}
                className="px-4 py-2 h-10 rounded-xl border-2 border-black font-extrabold text-black dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors text-sm"
              >
                {tr('sponsorship.modalCancel', {
                  es: 'Cancelar',
                  en: 'Cancel',
                  pt: 'Cancelar',
                })}
              </Button>
              <Button
                type="submit"
                disabled={
                  sending || !name.trim() || !email.trim() || !message.trim()
                }
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-black px-5 py-2 h-10 rounded-xl border-2 border-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-0.5 transition-all text-sm"
              >
                {sending ? t('modal.sending') : t('modal.submit')}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
