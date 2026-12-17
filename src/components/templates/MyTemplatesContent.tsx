'use client';

import Link from '@/components/ui/link';
import Image from 'next/image';
import { useMemo, useState } from 'react';
import {
    LayoutGrid,
    Check,
    X,
    User,
    Trophy,
    ArrowRight,
    ShoppingBag,
    QrCode,
    ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TemplateCopy } from '@/lib/templates/server-my-templates';
import { isCardWorld } from '@/types/templates';
import { useMarketplaceAvailabilityCounts } from '@/hooks/marketplace/useMarketplaceAvailability';
import { useTranslations } from 'next-intl';
import { useUser } from '@/components/providers/SupabaseProvider';
import { TradeQRModal } from '@/components/qr/TradeQRModal';
import { CollectionsMobileToggle } from '@/components/templates/CollectionsMobileToggle';

interface MyTemplatesContentProps {
    copies: TemplateCopy[];
}

export function MyTemplatesContent({ copies }: MyTemplatesContentProps) {
    const { counts: availabilityCounts } = useMarketplaceAvailabilityCounts();
    const t = useTranslations('templates');
    const { user } = useUser();

    // QR modal state — tracks which copy's QR to show
    const [qrCopy, setQrCopy] = useState<TemplateCopy | null>(null);

    // Build a lookup: copy_id → missing_in_marketplace count
    const availabilityMap = useMemo(() => {
        const map = new Map<number, number>();
        for (const entry of availabilityCounts) {
            map.set(entry.copy_id, entry.missing_in_marketplace);
        }
        return map;
    }, [availabilityCounts]);

    return (
        <>
            <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
            <div className="container mx-auto px-4 py-8 md:py-12">
                {/* Option B Mobile Segmented Toggle: [Explorar | Mis álbumes] */}
                <CollectionsMobileToggle active="my-albums" />

                {/* Header */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-12">
                    <div>
                        <h1 className="text-3xl md:text-5xl font-black uppercase tracking-tight mb-3 text-black dark:text-white">
                            {t('myTemplates.title')}
                        </h1>
                        <p className="text-gray-500 dark:text-gray-400 text-lg max-w-2xl font-medium">
                            {t('myTemplates.subtitle')}
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-3 w-full md:w-auto">
                        <Link href="/templates" className="flex-1 md:flex-none">
                            <Button
                                variant="outline"
                                className="w-full bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 h-12 px-6 shadow-sm"
                            >
                                <LayoutGrid className="mr-2 h-4 w-4" />
                                {t('myTemplates.explore')}
                            </Button>
                        </Link>

                    </div>
                </div>

                {/* Templates Grid */}
                {copies.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 bg-white dark:bg-gray-800 rounded-3xl border border-gray-200 dark:border-gray-700 border-dashed shadow-sm">
                        <div className="bg-gray-100 dark:bg-gray-700 p-4 rounded-full mb-6">
                            <LayoutGrid className="h-12 w-12 text-gray-400 dark:text-gray-500" />
                        </div>
                        <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">{t('myTemplates.emptyTitle')}</h3>
                        <p className="text-gray-500 dark:text-gray-400 text-lg mb-8 text-center max-w-md">
                            {t('myTemplates.emptyDesc')}
                        </p>
                        <Link href="/templates">
                            <Button className="bg-gold text-black hover:bg-gold-light font-bold h-12 px-8 text-lg shadow-md">
                                {t('myTemplates.explore')}
                            </Button>
                        </Link>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
                        {copies.map(copy => {
                            const percentage = copy.completion_percentage;
                            const isComplete = percentage === 100;
                            const marketplaceCount = availabilityMap.get(Number(copy.copy_id)) ?? 0;

                            return (
                                <Link key={copy.copy_id} href={`/mis-plantillas/${copy.copy_id}`} className="block h-full">
                                    <div className="group relative bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl overflow-hidden hover:border-gold transition-all duration-300 hover:shadow-xl hover:shadow-black/5 h-full flex flex-col">
                                        {/* Image */}
                                        {copy.image_url && (
                                            <div className="relative aspect-[16/9] bg-gray-100 dark:bg-gray-900 overflow-hidden">
                                                <Image
                                                    src={copy.image_url}
                                                    alt={copy.title}
                                                    fill
                                                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                                                    sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
                                                />
                                                {/* Overlay gradient for better text readability */}
                                                <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />
                                            </div>
                                        )}

                                        {/* Top Gradient Bar */}
                                        <div className={`h-1.5 w-full ${isComplete ? 'bg-gradient-to-r from-green-500 to-emerald-600' : 'bg-gradient-to-r from-gold to-gold-light'}`} />

                                        <div className="p-6 flex flex-col flex-grow">
                                            {/* Header */}
                                            <div className="mb-6">
                                                <div className="flex justify-between items-start mb-2 gap-2">
                                                    <h3 className="text-xl font-bold text-gray-900 dark:text-white group-hover:text-black dark:group-hover:text-gold transition-colors line-clamp-1 leading-tight">
                                                        {copy.title}
                                                    </h3>
                                                    {isComplete && (
                                                        <div className="bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 p-1.5 rounded-full shrink-0">
                                                            <Trophy className="w-4 h-4" />
                                                        </div>
                                                    )}
                                                </div>
                                                {copy.is_featured ? (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wide bg-[#FFC000] text-black border border-black/80">
                                                        <ShieldCheck className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
                                                        {t('card.featured')}
                                                    </span>
                                                ) : copy.original_author_nickname ? (
                                                    <p className="text-sm text-gray-500 dark:text-gray-400 flex items-center gap-2 font-medium">
                                                        <User className="w-3.5 h-3.5" />
                                                        <span className="truncate">
                                                            {t('card.by')}{' '}
                                                            <span className="text-gray-700 dark:text-gray-300">
                                                                {copy.original_author_nickname}
                                                            </span>
                                                        </span>
                                                    </p>
                                                ) : null}
                                            </div>

                                            {/* Progress Section */}
                                            <div className="space-y-3 mb-6">
                                                <div className="flex justify-between text-sm font-bold">
                                                    <span className="text-gray-500 dark:text-gray-400">{t('myTemplates.progress')}</span>
                                                    <span className={isComplete ? "text-green-600 dark:text-green-400" : "text-black dark:text-white"}>{percentage}%</span>
                                                </div>
                                                <div className="h-3 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden ring-1 ring-black/5 dark:ring-white/5">
                                                    <div
                                                        className={`h-full rounded-full transition-all duration-500 ease-out relative ${isComplete ? 'bg-green-500' : 'bg-gold'}`}
                                                        style={{ width: `${percentage}%` }}
                                                    >
                                                    </div>
                                                </div>
                                                <p className="text-xs text-gray-500 dark:text-gray-400 text-right font-mono">
                                                    {t(
                                                        isCardWorld(copy.category)
                                                            ? 'myTemplates.cardsCount'
                                                            : 'myTemplates.stickersCount',
                                                        { completed: copy.completed_slots, total: copy.total_slots }
                                                    )}
                                                </p>
                                            </div>

                                            {/* Stats Grid */}
                                            <div className="grid grid-cols-2 gap-3 mb-6">
                                                <div className="bg-gray-50 dark:bg-gray-900 rounded-xl p-3 flex items-center justify-between border border-gray-100 dark:border-gray-700 group-hover:border-gray-200 dark:group-hover:border-gray-600 transition-colors">
                                                    <div className="flex items-center gap-2">
                                                        <div className="p-1.5 bg-green-100 dark:bg-green-900/30 rounded-lg">
                                                            <Check className="w-4 h-4 text-green-600 dark:text-green-400" />
                                                        </div>
                                                        <span className="text-[10px] md:text-xs text-gray-500 dark:text-gray-400 font-bold uppercase tracking-wider">{t('myTemplates.stats.have')}</span>
                                                    </div>
                                                    <span className="font-bold text-gray-900 dark:text-white text-lg">{copy.completed_slots}</span>
                                                </div>

                                                <div className="bg-gray-50 dark:bg-gray-900 rounded-xl p-3 flex items-center justify-between border border-gray-100 dark:border-gray-700 group-hover:border-gray-200 dark:group-hover:border-gray-600 transition-colors">
                                                    <div className="flex items-center gap-2">
                                                        <div className="p-1.5 bg-red-100 dark:bg-red-900/30 rounded-lg">
                                                            <X className="w-4 h-4 text-red-500 dark:text-red-400" />
                                                        </div>
                                                        <span className="text-[10px] md:text-xs text-gray-500 dark:text-gray-400 font-bold uppercase tracking-wider">{t('myTemplates.stats.need')}</span>
                                                    </div>
                                                    <span className="font-bold text-gray-900 dark:text-white text-lg">{copy.total_slots - copy.completed_slots}</span>
                                                </div>
                                            </div>

                                            {/* Action */}
                                            <div className="mt-auto pt-4 border-t border-gray-100 dark:border-gray-700 space-y-3">
                                                {/* Marketplace CTA */}
                                                {!isComplete && marketplaceCount > 0 && (
                                                    <Link
                                                        href={`/marketplace?collection=${copy.copy_id}`}
                                                        onClick={(e: React.MouseEvent) => e.stopPropagation()}
                                                        className="flex items-center gap-2 bg-gold/10 dark:bg-gold/5 border border-gold/30 rounded-xl px-3 py-2 hover:bg-gold/20 transition-colors group/cta"
                                                    >
                                                        <ShoppingBag className="w-4 h-4 text-gold" />
                                                        <span className="text-sm font-bold text-gray-900 dark:text-white">
                                                            {t('myTemplates.marketplace.missing', { count: marketplaceCount })}
                                                        </span>
                                                        <ArrowRight className="w-3.5 h-3.5 ml-auto text-gold transform group-hover/cta:translate-x-1 transition-transform" />
                                                    </Link>
                                                )}
                                                {/* QR + Manage row */}
                                                <div className="flex items-center justify-between">
                                                    {user && (
                                                        <button
                                                            onClick={(e: React.MouseEvent) => {
                                                                e.preventDefault();
                                                                e.stopPropagation();
                                                                setQrCopy(copy);
                                                            }}
                                                            className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white border border-gray-200 dark:border-gray-700 rounded-lg px-2.5 py-1.5 hover:border-gray-400 dark:hover:border-gray-500 transition-colors"
                                                        >
                                                            <QrCode className="w-3.5 h-3.5" />
                                                            QR
                                                        </button>
                                                    )}
                                                    <div className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-gray-400 group-hover:text-black dark:group-hover:text-white transition-colors ml-auto">
                                                        <span>{t('myTemplates.manage')}</span>
                                                        <ArrowRight className="w-4 h-4 transform group-hover:translate-x-1 transition-transform" />
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>

        {/* QR Modal — rendered once outside the list to avoid per-card DOM cost */}
        {user && qrCopy && (
            <TradeQRModal
                open={!!qrCopy}
                onOpenChange={(open) => { if (!open) setQrCopy(null); }}
                userId={user.id}
                copyId={Number(qrCopy.copy_id)}
                copyTitle={qrCopy.title}
                nickname={user.user_metadata?.nickname ?? user.email ?? 'yo'}
            />
        )}
        </>
    );
}
