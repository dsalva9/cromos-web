'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from '@/components/ui/link';
import { useAdminAffiliates } from '@/hooks/admin/useAdminAffiliates';
import { adminGetInterstitialOverview } from '@/lib/admin/selfPromotions';
import {
  AFFILIATE_WORLDS,
  AFFILIATE_WORLD_META,
  type AffiliateLink,
  type AffiliateLinkStats,
  type AffiliateWorld,
} from '@/types/affiliates';
import type { AdminInterstitialOverview } from '@/types/selfPromo';
import { hasVisibleRating, normalizeAffiliateWorld } from '@/lib/marketplace/affiliates';
import { ModernCard } from '@/components/ui/modern-card';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import {
  Megaphone,
  Image as ImageIcon,
  Star,
  ExternalLink,
  Pencil,
  Trash2,
  Plus,
  Loader2,
  Mail,
  ShoppingCart,
  LayoutTemplate,
  Maximize2,
  MousePointerClick,
  Eye,
  TrendingUp,
  Sparkles,
  Globe,
  BarChart3,
} from 'lucide-react';
import { AffiliateEditModal } from '@/components/admin/AffiliateEditModal';

type EditablePlacement = 'banner' | 'card_1' | 'card_2' | 'email' | 'interstitial';
type WorldFilterTab = '__overview__' | AffiliateWorld;

const EMPTY_STATS: AffiliateLinkStats = {
  affiliate_link_id: '',
  impressions_30d: 0,
  clicks_30d: 0,
  dismissals_30d: 0,
  impressions_total: 0,
  clicks_total: 0,
  dismissals_total: 0,
};

function formatCtr(clicks: number, impressions: number): string {
  if (!impressions || impressions <= 0) return '0.0%';
  return `${((clicks / impressions) * 100).toFixed(1)}%`;
}

function formatNumber(n: number): string {
  return n.toLocaleString('es-ES');
}

export function AffiliatesTab() {
  const {
    affiliates,
    statsById,
    loading,
    fetchAffiliates,
    upsertAffiliate,
    deleteAffiliate,
  } = useAdminAffiliates();
  const [selectedWorldTab, setSelectedWorldTab] =
    useState<WorldFilterTab>('__overview__');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAffiliate, setEditingAffiliate] = useState<AffiliateLink | null>(null);
  const [editingPlacement, setEditingPlacement] =
    useState<EditablePlacement>('banner');
  const [modalDefaultWorld, setModalDefaultWorld] = useState<AffiliateWorld>('all');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [interstitialOverview, setInterstitialOverview] =
    useState<AdminInterstitialOverview | null>(null);

  const fetchInterstitialOverview = useCallback(async () => {
    try {
      const overview = await adminGetInterstitialOverview();
      setInterstitialOverview(overview);
    } catch {
      // Non-fatal: keep affiliate management working even if overview fails
    }
  }, []);

  useEffect(() => {
    fetchAffiliates();
    fetchInterstitialOverview();
  }, [fetchAffiliates, fetchInterstitialOverview]);

  const isSelfPromoActive = interstitialOverview?.active_mode === 'self_promo';
  const activeSelfPromoCampaign =
    interstitialOverview?.campaigns.find((c) => c.is_active) ?? null;

  const getAffiliateWorld = useCallback(
    (a: AffiliateLink): AffiliateWorld => normalizeAffiliateWorld(a.world),
    []
  );

  // Active count per world for tab badges
  const activeCountByWorld = useMemo(() => {
    const counts: Record<AffiliateWorld, number> = {
      all: 0,
      football: 0,
      pokemon: 0,
      kiosco: 0,
      tcg: 0,
      sports: 0,
    };
    for (const a of affiliates) {
      if (a.is_active) {
        counts[getAffiliateWorld(a)] += 1;
      }
    }
    return counts;
  }, [affiliates, getAffiliateWorld]);

  const visibleAffiliates = useMemo(() => {
    const list =
      selectedWorldTab === '__overview__'
        ? affiliates
        : affiliates.filter((a) => getAffiliateWorld(a) === selectedWorldTab);

    return [...list].sort((a, b) => {
      if (a.is_active !== b.is_active) return a.is_active ? -1 : 1;
      const worldOrderA = AFFILIATE_WORLDS.indexOf(getAffiliateWorld(a));
      const worldOrderB = AFFILIATE_WORLDS.indexOf(getAffiliateWorld(b));
      if (worldOrderA !== worldOrderB) return worldOrderA - worldOrderB;
      return b.updated_at.localeCompare(a.updated_at);
    });
  }, [affiliates, selectedWorldTab, getAffiliateWorld]);

  const byPlacement = useMemo(() => {
    return {
      interstitial: visibleAffiliates.filter((a) => a.placement === 'interstitial'),
      banner: visibleAffiliates.filter((a) => a.placement === 'banner'),
      card_1: visibleAffiliates.filter((a) => a.placement === 'card_1'),
      card_2: visibleAffiliates.filter((a) => a.placement === 'card_2'),
      email: visibleAffiliates.filter((a) => a.placement === 'email'),
    };
  }, [visibleAffiliates]);

  // Aggregate ROI summary for currently filtered view
  const aggregateStats = useMemo(() => {
    let imp30 = 0;
    let clk30 = 0;
    let impTotal = 0;
    let clkTotal = 0;
    for (const a of visibleAffiliates) {
      const st = statsById[a.id];
      if (!st) continue;
      imp30 += st.impressions_30d;
      clk30 += st.clicks_30d;
      impTotal += st.impressions_total;
      clkTotal += st.clicks_total;
    }
    return { imp30, clk30, impTotal, clkTotal };
  }, [visibleAffiliates, statsById]);

  // Find active global ('all') fallback for a placement when inspecting a specific world
  const getGlobalFallbackForPlacement = useCallback(
    (placement: EditablePlacement): AffiliateLink | null => {
      if (selectedWorldTab === '__overview__' || selectedWorldTab === 'all') {
        return null;
      }
      return (
        affiliates.find(
          (a) =>
            a.placement === placement &&
            a.is_active &&
            getAffiliateWorld(a) === 'all'
        ) ?? null
      );
    },
    [affiliates, selectedWorldTab, getAffiliateWorld]
  );

  const handleEdit = (
    affiliate: AffiliateLink | null,
    placement: EditablePlacement
  ) => {
    setEditingAffiliate(affiliate);
    setEditingPlacement(placement);
    setModalDefaultWorld(
      affiliate
        ? getAffiliateWorld(affiliate)
        : selectedWorldTab === '__overview__'
          ? 'all'
          : selectedWorldTab
    );
    setModalOpen(true);
  };

  const handleToggleActive = async (affiliate: AffiliateLink, checked: boolean) => {
    const wasSelfPromoActive = isSelfPromoActive;
    try {
      setTogglingId(affiliate.id);
      await upsertAffiliate({
        id: affiliate.id,
        placement: affiliate.placement,
        world: getAffiliateWorld(affiliate),
        image_url: affiliate.image_url,
        title: affiliate.title,
        subtitle: affiliate.subtitle,
        rating: affiliate.rating,
        destination_url: affiliate.destination_url,
        is_active: checked,
        image_config: affiliate.image_config,
        cta_text: affiliate.cta_text,
      });
      await fetchInterstitialOverview();
      if (affiliate.placement === 'interstitial') {
        toast.success(
          checked
            ? wasSelfPromoActive
              ? 'Intersticial activado (Autopromoción pausada)'
              : 'Intersticial activado'
            : 'Intersticial desactivado'
        );
      } else {
        toast.success(
          checked ? 'Patrocinador activado' : 'Patrocinador pausado'
        );
      }
    } catch {
      toast.error('Error al actualizar el estado del patrocinador');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteAffiliate(id);
      await fetchInterstitialOverview();
      toast.success('Patrocinador eliminado');
      setDeleteConfirmId(null);
    } catch {
      toast.error('Error al eliminar el patrocinador');
    }
  };

  const renderStars = (rating: number | null | undefined) => {
    if (!hasVisibleRating(rating)) {
      return (
        <span className="text-[11px] text-zinc-500 italic">
          Sin valoración (tienda)
        </span>
      );
    }
    return (
      <div className="flex items-center space-x-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={`w-3.5 h-3.5 ${
              star <= Math.round(rating)
                ? 'fill-amber-400 text-amber-400'
                : 'text-gray-600'
            }`}
          />
        ))}
        <span className="text-xs text-zinc-400 ml-1.5">
          {Number(rating).toFixed(1)}
        </span>
      </div>
    );
  };

  const renderWorldBadge = (world: AffiliateWorld) => {
    const meta = AFFILIATE_WORLD_META[world];
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${meta.badgeClass}`}
      >
        <span>{meta.emoji}</span>
        <span>{meta.shortLabel}</span>
      </span>
    );
  };

  const renderStatsStrip = (affiliateId: string) => {
    const st = statsById[affiliateId] ?? EMPTY_STATS;
    return (
      <div className="mt-3 pt-2.5 border-t border-zinc-800/80 grid grid-cols-2 gap-2 text-[11px]">
        <div className="rounded-md bg-zinc-900/70 border border-zinc-800 px-2.5 py-1.5">
          <div className="text-[10px] font-semibold text-zinc-400 uppercase tracking-wider mb-1">
            Últimos 30d
          </div>
          <div className="flex items-center justify-between gap-2 text-zinc-200">
            <span title="Impresiones 30d">
              <Eye className="w-3 h-3 inline mr-1 text-blue-400" />
              <strong>{formatNumber(st.impressions_30d)}</strong>
            </span>
            <span title="Clics 30d">
              <MousePointerClick className="w-3 h-3 inline mr-1 text-emerald-400" />
              <strong>{formatNumber(st.clicks_30d)}</strong>
            </span>
            <span className="text-amber-400 font-bold" title="CTR 30d">
              {formatCtr(st.clicks_30d, st.impressions_30d)}
            </span>
          </div>
        </div>

        <div className="rounded-md bg-zinc-900/70 border border-zinc-800 px-2.5 py-1.5">
          <div className="text-[10px] font-semibold text-zinc-400 uppercase tracking-wider mb-1">
            Total
          </div>
          <div className="flex items-center justify-between gap-2 text-zinc-200">
            <span title="Impresiones totales">
              <Eye className="w-3 h-3 inline mr-1 text-blue-400" />
              <strong>{formatNumber(st.impressions_total)}</strong>
            </span>
            <span title="Clics totales">
              <MousePointerClick className="w-3 h-3 inline mr-1 text-emerald-400" />
              <strong>{formatNumber(st.clicks_total)}</strong>
            </span>
            <span className="text-amber-400 font-bold" title="CTR total">
              {formatCtr(st.clicks_total, st.impressions_total)}
            </span>
          </div>
        </div>
      </div>
    );
  };

  const renderSponsorCard = (
    affiliate: AffiliateLink,
    placement: EditablePlacement,
    label: string
  ) => {
    const world = getAffiliateWorld(affiliate);
    const isBusy = togglingId === affiliate.id;

    return (
      <div
        key={affiliate.id}
        className={`p-4 border rounded-lg transition-colors ${
          affiliate.is_active
            ? 'border-zinc-700 bg-[#1F2937]'
            : 'border-zinc-800/80 bg-[#1F2937]/50 opacity-80'
        }`}
      >
        <div className="flex items-start gap-3.5">
          <div className="flex-shrink-0 w-16 h-16 bg-zinc-800 rounded-md overflow-hidden flex items-center justify-center border border-zinc-700/60">
            {affiliate.image_url ? (
              <img
                src={affiliate.image_url}
                alt={affiliate.title}
                className="w-full h-full object-contain p-1 bg-white/95"
              />
            ) : (
              <ImageIcon className="w-6 h-6 text-zinc-500" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center flex-wrap gap-1.5 mb-1">
                  {renderWorldBadge(world)}
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold ${
                      affiliate.is_active
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-zinc-700 text-zinc-400'
                    }`}
                  >
                    {affiliate.is_active ? 'Activo' : 'Pausado'}
                  </span>
                </div>
                <h4 className="text-sm font-semibold text-white truncate">
                  {affiliate.title}
                </h4>
                {affiliate.subtitle && (
                  <p className="text-xs text-zinc-400 mt-0.5 line-clamp-1">
                    {affiliate.subtitle}
                  </p>
                )}
                {affiliate.cta_text && (
                  <p className="text-[11px] text-purple-400 mt-0.5 truncate">
                    CTA: {affiliate.cta_text}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <Switch
                  checked={affiliate.is_active}
                  onCheckedChange={(checked) => handleToggleActive(affiliate, checked)}
                  disabled={isBusy}
                  aria-label={`Activar o pausar ${affiliate.title}`}
                />
                <button
                  type="button"
                  onClick={() => handleEdit(affiliate, placement)}
                  className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-700 rounded-md transition-colors cursor-pointer"
                  title={`Editar ${label}`}
                >
                  <Pencil className="w-4 h-4" />
                </button>
                {deleteConfirmId === affiliate.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleDelete(affiliate.id)}
                      className="px-2 py-1 bg-red-500/20 text-red-300 hover:bg-red-500/30 rounded text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      Sí
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteConfirmId(null)}
                      className="px-2 py-1 bg-zinc-700 text-zinc-300 hover:bg-zinc-600 rounded text-[11px] transition-colors cursor-pointer"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmId(affiliate.id)}
                    className="p-1.5 text-zinc-400 hover:text-red-400 hover:bg-red-500/10 rounded-md transition-colors cursor-pointer"
                    title="Eliminar"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="mt-2 flex items-center justify-between gap-2">
              {renderStars(affiliate.rating)}
              <a
                href={affiliate.destination_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center text-xs text-blue-400 hover:text-blue-300 shrink-0"
              >
                <ExternalLink className="w-3 h-3 mr-1" />
                Abrir URL
              </a>
            </div>
          </div>
        </div>

        {/* Per-Sponsor Real ROI Metrics (30d + Total) */}
        {renderStatsStrip(affiliate.id)}
      </div>
    );
  };

  const renderPlacementSlot = (
    items: AffiliateLink[],
    placement: 'banner' | 'card_1' | 'card_2' | 'interstitial',
    label: string
  ) => {
    const hasActiveInSelectedWorld = items.some((a) => a.is_active);
    const fallbackGlobal =
      !hasActiveInSelectedWorld ? getGlobalFallbackForPlacement(placement) : null;

    if (items.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center p-6 border border-dashed border-zinc-700 rounded-lg bg-[#1F2937]/40 text-center">
          <ImageIcon className="w-8 h-8 text-zinc-500 mb-2.5" />
          <p className="text-sm text-zinc-300 font-medium">
            {selectedWorldTab === '__overview__'
              ? `No hay ${label} configurados`
              : `Sin ${label} propio para ${AFFILIATE_WORLD_META[selectedWorldTab].emoji} ${AFFILIATE_WORLD_META[selectedWorldTab].shortLabel}`}
          </p>
          {fallbackGlobal && (
            <p className="text-xs text-amber-300/90 mt-1 max-w-md">
              Actualmente usa el fallback global: <strong>{fallbackGlobal.title}</strong>
            </p>
          )}
          <button
            type="button"
            onClick={() => handleEdit(null, placement)}
            className="mt-4 flex items-center px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-white rounded-md transition-colors text-sm font-medium cursor-pointer"
          >
            <Plus className="w-4 h-4 mr-2" />
            Añadir {label}
          </button>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {fallbackGlobal && (
          <div className="text-xs text-amber-300/90 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
            Ningún {label} activo para este mundo — se está mostrando el fallback global:{' '}
            <strong>{fallbackGlobal.title}</strong>.
          </div>
        )}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
          {items.map((affiliate) =>
            renderSponsorCard(affiliate, placement, label)
          )}
        </div>
      </div>
    );
  };

  if (loading && affiliates.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-gold" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            Patrocinadores y Afiliados por Mundo
          </h2>
          <p className="text-zinc-400 mt-1 text-sm">
            Gestiona sponsors segmentados por Mundo (Fútbol, Pokémon, Kiosco, TCG, Deportes) con métricas reales de impresiones, clics y CTR.
          </p>
        </div>
      </div>

      {/* World Filter Tab Bar */}
      <div className="flex flex-wrap items-center gap-2 p-2 rounded-xl bg-zinc-900/90 border border-zinc-800">
        <button
          type="button"
          onClick={() => setSelectedWorldTab('__overview__')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            selectedWorldTab === '__overview__'
              ? 'bg-gold text-black shadow-sm'
              : 'text-zinc-300 hover:bg-zinc-800'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span>Todos los mundos</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] ${
              selectedWorldTab === '__overview__'
                ? 'bg-black/15 text-black'
                : 'bg-zinc-800 text-zinc-400'
            }`}
          >
            {affiliates.filter((a) => a.is_active).length}
          </span>
        </button>

        {AFFILIATE_WORLDS.map((w) => {
          const meta = AFFILIATE_WORLD_META[w];
          const isSelected = selectedWorldTab === w;
          const activeCount = activeCountByWorld[w];
          return (
            <button
              key={w}
              type="button"
              onClick={() => setSelectedWorldTab(w)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                isSelected
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              <span>{meta.emoji}</span>
              <span>{w === 'all' ? 'Global (Fallback)' : meta.shortLabel}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  isSelected
                    ? 'bg-white/20 text-white'
                    : activeCount > 0
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-zinc-800 text-zinc-500'
                }`}
              >
                {activeCount}
              </span>
            </button>
          );
        })}
      </div>

      {/* Aggregate ROI Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-[#1F2937] border border-zinc-800 flex items-center gap-3">
          <Eye className="w-5 h-5 text-blue-400 shrink-0" />
          <div>
            <div className="text-[11px] text-zinc-400">Impresiones (30d / Total)</div>
            <div className="text-sm font-bold text-white">
              {formatNumber(aggregateStats.imp30)}{' '}
              <span className="text-zinc-400 font-normal">
                / {formatNumber(aggregateStats.impTotal)}
              </span>
            </div>
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#1F2937] border border-zinc-800 flex items-center gap-3">
          <MousePointerClick className="w-5 h-5 text-emerald-400 shrink-0" />
          <div>
            <div className="text-[11px] text-zinc-400">Clics (30d / Total)</div>
            <div className="text-sm font-bold text-white">
              {formatNumber(aggregateStats.clk30)}{' '}
              <span className="text-zinc-400 font-normal">
                / {formatNumber(aggregateStats.clkTotal)}
              </span>
            </div>
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#1F2937] border border-zinc-800 flex items-center gap-3">
          <TrendingUp className="w-5 h-5 text-amber-400 shrink-0" />
          <div>
            <div className="text-[11px] text-zinc-400">CTR medio (30d / Total)</div>
            <div className="text-sm font-bold text-amber-400">
              {formatCtr(aggregateStats.clk30, aggregateStats.imp30)}{' '}
              <span className="text-zinc-400 font-normal">
                / {formatCtr(aggregateStats.clkTotal, aggregateStats.impTotal)}
              </span>
            </div>
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-[#1F2937] border border-zinc-800 flex items-center gap-3">
          <BarChart3 className="w-5 h-5 text-purple-400 shrink-0" />
          <div>
            <div className="text-[11px] text-zinc-400">Sponsors visibles</div>
            <div className="text-sm font-bold text-white">
              {visibleAffiliates.filter((a) => a.is_active).length} activos{' '}
              <span className="text-zinc-400 font-normal">
                / {visibleAffiliates.length} total
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Full-Screen Interstitial Section */}
      <ModernCard>
        <div className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
            <div className="flex items-center space-x-2.5">
              <Maximize2 className="w-5 h-5 text-gold shrink-0" />
              <div>
                <h3 className="text-lg font-medium text-white">
                  📺 Full-Screen Interstitial (Web &amp; Login)
                </h3>
                <p className="text-xs text-zinc-400">
                  1 intersticial activo por Mundo (con fallback a &ldquo;Global&rdquo;). Respetando exclusión mutua con Autopromoción.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleEdit(null, 'interstitial')}
              className="flex items-center px-3 py-1.5 bg-gold hover:bg-gold/90 text-[#1F2937] font-semibold rounded-md transition-colors text-xs sm:text-sm shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 mr-1" />
              Añadir Interstitial
            </button>
          </div>

          {isSelfPromoActive && (
            <div className="mb-4 p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Sparkles className="w-4 h-4 text-gold shrink-0 mt-0.5" />
                <p className="text-xs text-amber-200 leading-relaxed">
                  <strong className="text-gold">Modo Autopromoción activo:</strong>{' '}
                  {activeSelfPromoCampaign ? (
                    <>«{activeSelfPromoCampaign.name}». </>
                  ) : null}
                  Activar cualquier intersticial de patrocinador desactivará automáticamente la autopromoción.
                </p>
              </div>
              <Link
                href="/admin/promotions"
                className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-md bg-gold hover:bg-gold/90 text-black text-xs font-bold transition-colors shrink-0"
              >
                Ir a Promotions →
              </Link>
            </div>
          )}

          {renderPlacementSlot(byPlacement.interstitial, 'interstitial', 'Interstitial')}
        </div>
      </ModernCard>

      {/* Main Banner Section */}
      <ModernCard>
        <div className="p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div className="flex items-center space-x-2.5">
              <LayoutTemplate className="w-5 h-5 text-gold shrink-0" />
              <div>
                <h3 className="text-lg font-medium text-white">
                  🎯 Banner Principal (Marketplace y Publicación)
                </h3>
                <p className="text-xs text-zinc-400">
                  Oculto automáticamente para usuarios PRO. 1 activo por Mundo + fallback global.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleEdit(null, 'banner')}
              className="flex items-center px-3 py-1.5 bg-gold hover:bg-gold/90 text-[#1F2937] font-semibold rounded-md transition-colors text-xs sm:text-sm shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 mr-1" />
              Añadir Banner
            </button>
          </div>
          {renderPlacementSlot(byPlacement.banner, 'banner', 'Banner')}
        </div>
      </ModernCard>

      {/* Marketplace Cards Section */}
      <ModernCard>
        <div className="p-6 space-y-6">
          <div className="flex items-center space-x-2.5">
            <ShoppingCart className="w-5 h-5 text-gold shrink-0" />
            <div>
              <h3 className="text-lg font-medium text-white">
                🛒 Tarjetas Patrocinadas en Marketplace
              </h3>
              <p className="text-xs text-zinc-400">
                Visibles también al filtrar por álbum/colección, adaptándose al Mundo de la colección. Ocultas para PRO.
              </p>
            </div>
          </div>

          {/* Card 1 */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm text-zinc-300 font-semibold">
                Posición 1 (Inicio del feed)
              </div>
              <button
                type="button"
                onClick={() => handleEdit(null, 'card_1')}
                className="flex items-center px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-md transition-colors text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                Añadir Card 1
              </button>
            </div>
            {renderPlacementSlot(byPlacement.card_1, 'card_1', 'Card 1')}
          </div>

          <div className="border-t border-zinc-800" />

          {/* Card 2 */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm text-zinc-300 font-semibold">
                Posición 20 (Mitad del feed)
              </div>
              <button
                type="button"
                onClick={() => handleEdit(null, 'card_2')}
                className="flex items-center px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-md transition-colors text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                Añadir Card 2
              </button>
            </div>
            {renderPlacementSlot(byPlacement.card_2, 'card_2', 'Card 2')}
          </div>
        </div>
      </ModernCard>

      {/* Email Links Section */}
      <ModernCard>
        <div className="p-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center space-x-2">
              <Mail className="w-5 h-5 text-gold" />
              <h3 className="text-lg font-medium text-white">📧 Enlaces en Emails</h3>
              <span className="px-2 py-0.5 text-xs font-medium bg-zinc-800 text-zinc-300 rounded-full">
                {byPlacement.email.filter((a) => a.is_active).length} activos
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleEdit(null, 'email')}
              className="flex items-center px-3 py-1.5 bg-gold hover:bg-gold/90 text-[#1F2937] font-semibold rounded-md transition-colors text-sm cursor-pointer"
            >
              <Plus className="w-4 h-4 mr-1" />
              Añadir Email
            </button>
          </div>

          {byPlacement.email.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-8 border border-dashed border-zinc-700 rounded-lg bg-[#1F2937]/50">
              <Megaphone className="w-10 h-10 text-zinc-500 mb-3" />
              <p className="text-zinc-400 mb-4">
                No hay patrocinadores de email configurados en esta vista
              </p>
              <button
                type="button"
                onClick={() => handleEdit(null, 'email')}
                className="flex items-center px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-white rounded-md transition-colors text-sm cursor-pointer"
              >
                <Plus className="w-4 h-4 mr-2" />
                Añadir primer enlace
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-800 text-xs font-medium text-zinc-400 uppercase tracking-wider">
                    <th className="pb-3 font-medium">Patrocinador</th>
                    <th className="pb-3 font-medium">Mundo</th>
                    <th className="pb-3 font-medium">Valoración</th>
                    <th className="pb-3 font-medium">30d / Total (Impr · Clics · CTR)</th>
                    <th className="pb-3 font-medium">Estado</th>
                    <th className="pb-3 font-medium text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {byPlacement.email.map((affiliate) => {
                    const st = statsById[affiliate.id] ?? EMPTY_STATS;
                    const world = getAffiliateWorld(affiliate);
                    return (
                      <tr
                        key={affiliate.id}
                        className="hover:bg-zinc-800/30 transition-colors"
                      >
                        <td className="py-4 pr-3">
                          <div className="flex items-center space-x-3">
                            <div className="w-10 h-10 rounded-md bg-zinc-800 flex items-center justify-center overflow-hidden flex-shrink-0">
                              {affiliate.image_url ? (
                                <img
                                  src={affiliate.image_url}
                                  alt={affiliate.title}
                                  className="w-full h-full object-contain bg-white/95 p-0.5"
                                />
                              ) : (
                                <ImageIcon className="w-5 h-5 text-zinc-500" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-white truncate max-w-[220px]">
                                {affiliate.title}
                              </div>
                              <a
                                href={affiliate.destination_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs text-zinc-400 hover:text-blue-400 flex items-center mt-0.5 truncate max-w-[220px]"
                              >
                                <ExternalLink className="w-3 h-3 mr-1 inline-block shrink-0" />
                                <span className="truncate">
                                  {affiliate.destination_url}
                                </span>
                              </a>
                            </div>
                          </div>
                        </td>
                        <td className="py-4 pr-3">{renderWorldBadge(world)}</td>
                        <td className="py-4 pr-3">{renderStars(affiliate.rating)}</td>
                        <td className="py-4 pr-3 text-xs text-zinc-300 whitespace-nowrap">
                          <div>
                            <span className="text-zinc-500">30d:</span>{' '}
                            {formatNumber(st.impressions_30d)} ·{' '}
                            {formatNumber(st.clicks_30d)} ·{' '}
                            <span className="text-amber-400 font-semibold">
                              {formatCtr(st.clicks_30d, st.impressions_30d)}
                            </span>
                          </div>
                          <div className="text-zinc-400">
                            <span className="text-zinc-500">Tot:</span>{' '}
                            {formatNumber(st.impressions_total)} ·{' '}
                            {formatNumber(st.clicks_total)} ·{' '}
                            <span className="text-amber-400/90 font-semibold">
                              {formatCtr(st.clicks_total, st.impressions_total)}
                            </span>
                          </div>
                        </td>
                        <td className="py-4 pr-3">
                          <Switch
                            checked={affiliate.is_active}
                            onCheckedChange={(checked) =>
                              handleToggleActive(affiliate, checked)
                            }
                            disabled={togglingId === affiliate.id}
                          />
                        </td>
                        <td className="py-4 text-right">
                          <div className="flex items-center justify-end space-x-2">
                            <button
                              type="button"
                              onClick={() => handleEdit(affiliate, 'email')}
                              className="p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-700 rounded-md transition-colors cursor-pointer"
                              title="Editar"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>

                            {deleteConfirmId === affiliate.id ? (
                              <div className="flex items-center space-x-1">
                                <button
                                  type="button"
                                  onClick={() => handleDelete(affiliate.id)}
                                  className="px-2 py-1 bg-red-500/20 text-red-400 hover:bg-red-500/30 rounded text-xs transition-colors cursor-pointer"
                                >
                                  Sí
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteConfirmId(null)}
                                  className="px-2 py-1 bg-zinc-700 text-zinc-300 hover:bg-zinc-600 rounded text-xs transition-colors cursor-pointer"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmId(affiliate.id)}
                                className="p-1.5 text-zinc-400 hover:text-red-400 hover:bg-red-500/10 rounded-md transition-colors cursor-pointer"
                                title="Eliminar"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </ModernCard>

      <AffiliateEditModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        affiliate={editingAffiliate}
        placement={editingPlacement}
        defaultWorld={modalDefaultWorld}
        onSaved={() => {
          fetchAffiliates();
          fetchInterstitialOverview();
          setModalOpen(false);
        }}
      />
    </div>
  );
}
