'use client';

import Link from '@/components/ui/link';
import Image from 'next/image';
import { Listing } from '@/types/v1.6.0';
import { cn } from '@/lib/utils';
import { motion } from 'framer-motion';
import { Camera } from 'lucide-react';

type LeanCardListing = Listing & {
    images_count?: number | null;
    condition?: string | null;
    card_attributes?: {
        slab_company?: string;
        slab_grade?: string;
    } | null;
};

interface LeanListingCardProps {
    listing: LeanCardListing;
    /** Where the card links to. Defaults to /signup (landing showcase). */
    href?: string;
}

const LEAN_CONDITION_STYLES: Record<string, string> = {
    MT: 'bg-emerald-600/95 text-white border-emerald-300/60',
    NM: 'bg-green-600/95 text-white border-green-300/60',
    EX: 'bg-lime-600/95 text-white border-lime-300/60',
    GD: 'bg-amber-400/95 text-black border-amber-600/60',
    LP: 'bg-orange-500/95 text-white border-orange-300/60',
    PL: 'bg-red-500/95 text-white border-red-300/60',
    PO: 'bg-rose-700/95 text-white border-rose-400/60',
    GRADED: 'bg-indigo-600/95 text-white border-indigo-300/60',
};

export function LeanListingCard({ listing, href = '/signup' }: LeanListingCardProps) {

    const getStatusColor = (status: string, isPack: boolean = false) => {
        switch (status) {
            case 'active':
                if (isPack) return 'bg-blue-100 text-blue-800 border-blue-200';
                return 'bg-green-100 text-green-800 border-green-200';
            case 'sold':
                return 'bg-gray-100 text-gray-800 border-gray-200';
            case 'removed':
                return 'bg-red-100 text-red-800 border-red-200';
            default:
                return 'bg-gray-100 text-gray-800 border-gray-200';
        }
    };

    const getStatusLabel = (status: string) => {
        switch (status) {
            case 'active':
                return listing.is_group ? 'PACK' : null;
            case 'sold':
                return 'VENDIDO';
            case 'removed':
                return 'Eliminado';
            default:
                return status;
        }
    };

    const formatDate = (dateString: string) => {
        const date = new Date(dateString);
        const now = new Date();
        const diffTime = Math.abs(now.getTime() - date.getTime());
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        if (diffDays === 0) return 'hoy';
        if (diffDays === 1) return 'ayer';
        if (diffDays < 7)
            return `hace ${diffDays} ${diffDays === 1 ? 'd' : 'd'}`;
        return `hace ${diffDays}d`;
    };

    const imagesCount = Number(listing.images_count ?? 0);
    const conditionCode = listing.condition?.toUpperCase();
    const conditionStyle = conditionCode ? LEAN_CONDITION_STYLES[conditionCode] : undefined;
    const conditionLabel =
        conditionCode === 'GRADED'
            ? [listing.card_attributes?.slab_company?.trim(), listing.card_attributes?.slab_grade?.trim()]
                .filter(Boolean)
                .join(' ') || 'GRADED'
            : conditionCode;

    return (
        <Link href={href} className="group block h-full">
            <motion.div
                whileHover={{ y: -4, boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.1)' }}
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                className="h-full flex flex-col bg-white dark:bg-gray-800 border border-gray-200/60 dark:border-gray-700/50 rounded-xl overflow-hidden shadow-sm transition-colors duration-300"
            >

                {/* Image Container */}
                <div className="relative aspect-square bg-gradient-to-br from-amber-50 to-orange-50 dark:from-gray-800 dark:to-gray-900 overflow-hidden flex items-center justify-center">
                    {(listing.thumbnail_url || listing.image_url) ? (
                        <Image
                            src={listing.thumbnail_url ?? listing.image_url!}
                            alt={listing.title}
                            fill
                            className="object-contain transition-transform duration-500 group-hover:scale-105"
                            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                        />
                    ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-amber-50 to-orange-100/80 dark:from-gray-800 dark:to-gray-900">
                            <span className="text-5xl font-black text-amber-300/60 dark:text-gray-600 select-none">
                                {listing.title.charAt(0).toUpperCase()}
                            </span>
                        </div>
                    )}

                    {/* Status Badge */}
                    <div className="absolute top-2 right-2 flex flex-col gap-1 z-10 pointer-events-none">
                        {getStatusLabel(listing.status) && (
                            <span
                                className={cn(
                                    "px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider backdrop-blur-sm shadow-sm",
                                    getStatusColor(listing.status, listing.is_group ?? false)
                                )}
                            >
                                {getStatusLabel(listing.status)}
                            </span>
                        )}
                    </div>

                    {/* Multi-Photo Count & EU Condition Pills */}
                    {(imagesCount > 1 || (conditionStyle && conditionLabel)) && (
                        <div className="absolute bottom-2 left-2 flex items-center gap-1 z-10 pointer-events-none">
                            {imagesCount > 1 && (
                                <span
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-black bg-black/75 text-white border border-white/15 backdrop-blur-sm shadow-sm"
                                    aria-label={`${imagesCount} fotos`}
                                >
                                    <Camera className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                    {imagesCount}
                                </span>
                            )}
                            {conditionStyle && conditionLabel && (
                                <span
                                    className={cn(
                                        "inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border backdrop-blur-sm shadow-sm",
                                        conditionStyle
                                    )}
                                >
                                    {conditionLabel}
                                </span>
                            )}
                        </div>
                    )}
                </div>

                {/* Content */}
                <div className="p-3 flex flex-col flex-1 gap-2">
                    <div className="flex flex-col items-center text-center w-full">
                        <h3 className="font-bold text-gray-900 dark:text-white leading-tight line-clamp-2 text-base group-hover:text-gold transition-colors w-full">
                            {listing.title}
                        </h3>
                        {listing.collection_name && (
                            <p className="text-sm text-gray-500 dark:text-gray-400 line-clamp-1 mt-1">
                                {listing.collection_name}
                            </p>
                        )}
                    </div>

                    <div className="mt-auto pt-2 flex items-center justify-center border-t border-gray-100 dark:border-gray-700 w-full">
                        <span className="text-xs text-gray-400 font-medium">
                            Publicado {formatDate(listing.created_at)}
                        </span>
                    </div>
                </div>
            </motion.div>
        </Link>
    );
}
