'use client';

import { useParams } from 'next/navigation';
import { useRouter } from '@/hooks/use-router';
import { useState } from 'react';
import { useTemplateProgress } from '@/hooks/templates/useTemplateProgress';
import { TemplateProgressGrid } from '@/components/templates/TemplateProgressGrid';
import { TemplateSummaryHeader } from '@/components/templates/TemplateSummaryHeader';
import { QuickEntryModal } from '@/components/templates/QuickEntryModal';
import { ListingsModal } from '@/components/templates/ListingsModal';
import AuthGuard from '@/components/AuthGuard';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Zap, Trash2, PackagePlus, Lightbulb, Plus, List, QrCode } from 'lucide-react';
import Link from '@/components/ui/link';
import { ContextualTip } from '@/components/ui/ContextualTip';
import { useMarketplaceAvailabilitySlots } from '@/hooks/marketplace/useMarketplaceAvailability';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import { logger } from '@/lib/logger';
import { useHaptic } from '@/hooks/useHaptic';
import { useTranslations } from 'next-intl';
import { useUser } from '@/components/providers/SupabaseProvider';
import { TradeQRModal } from '@/components/qr/TradeQRModal';
import { TemplateFilter } from '@/components/templates/TemplateSummaryHeader';

function TemplateProgressContent() {
  const params = useParams();
  const router = useRouter();
  const copyId = params.copyId as string;
  const [quickEntryOpen, setQuickEntryOpen] = useState(false);
  const [listingsOpen, setListingsOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<TemplateFilter>('all');
  const { user } = useUser();

  const tListings = useTranslations('templates.listings');

  const { copy, progress, customFields, loading, error, updateSlotStatus, updateMultipleSlotsStatus, deleteTemplateCopy } =
    useTemplateProgress(copyId);
  const { hapticImpact } = useHaptic();

  const { slotIds: marketplaceSlotIds, dupeSlotIds, totalAvailable: marketplaceCount } =
    useMarketplaceAvailabilitySlots(copyId ? Number(copyId) : undefined);

  const handleDelete = async () => {
    try {
      setIsDeleting(true);
      await deleteTemplateCopy();
      toast.success('Colección eliminada correctamente');
      router.push('/mis-plantillas');
    } catch (err) {
      toast.error('Error al eliminar la colección');
      logger.error('Delete error:', err);
    } finally {
      setIsDeleting(false);
      setDeleteDialogOpen(false);
    }
  };

  const handlePublishSpares = () => {
    if (!copy) return;

    // Generate description with spare details
    const sparesList = spares.map(slot => {
      const parts = [];

      // Add page info
      if (slot.page_title) parts.push(slot.page_title);

      // Add slot number and variant
      if (slot.slot_number) {
        const slotInfo = `#${slot.slot_number}${slot.slot_variant || ''}`;
        parts.push(slotInfo);
      }

      // Add label if available
      if (slot.label) parts.push(slot.label);

      // Add spare count (total copies minus the 1 kept in the album)
      const spareCount = Math.max(1, slot.count - 1);
      parts.push(`(${spareCount} ${spareCount === 1 ? 'repetido' : 'repetidos'})`);

      return parts.join(' - ');
    }).join('\n');

    const description = `Pack de ${spares.length} cromos repetidos de la colección ${copy.title}:\n\n${sparesList}`;

    // Store structured pack items in sessionStorage for the create page
    const packItems = spares.map(slot => ({
      template_id: copy.template_id,
      slot_number: slot.slot_number,
      slot_variant: slot.slot_variant || null,
      page_title: slot.page_title || null,
      label: slot.label || null,
    }));
    sessionStorage.setItem('pending_pack_items', JSON.stringify(packItems));

    // Navigate to create page with pre-populated data
    const queryParams = new URLSearchParams({
      title: `Pack de Repes - ${copy.title}`,
      description,
      collection: copy.title,
      isGroup: 'true',
      groupCount: spares.length.toString(),
      templateId: copy.template_id.toString(),
      copyId: copyId.toString(),
      from: `/mis-plantillas/${copyId}`, // Add back navigation
    });

    router.push(`/marketplace/create?${queryParams.toString()}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="animate-spin h-12 w-12 border-4 border-gold border-r-transparent rounded-full" />
      </div>
    );
  }

  if (error || !copy) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-900 dark:text-white text-xl mb-4">Colección no encontrada</p>
          <Link href="/mis-plantillas">
            <Button className="bg-gold text-black hover:bg-gold-light">Volver a Mis Álbumes</Button>
          </Link>
        </div>
      </div>
    );
  }

  // Check if template has global numbers
  const hasGlobalNumbers = progress.some(slot => slot.global_number !== null);

  // Get all spares (duplicates)
  const spares = progress.filter(slot => slot.status === 'duplicate' && slot.count > 0);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="container mx-auto px-4 py-8">
        {/* Header with Back and Quick Entry */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <Link href="/mis-plantillas" className="w-full sm:w-auto">
            <Button
              variant="ghost"
              className="text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800 pl-0 sm:pl-4"
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Volver a Mis Álbumes
            </Button>
          </Link>

          <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
            {/* Quick Entry Button - Only show if template has global numbers */}
            {hasGlobalNumbers && (
              <Button
                onClick={() => setQuickEntryOpen(true)}
                className="bg-gold text-black hover:bg-gold-light font-bold w-full sm:w-auto shadow-sm hover:shadow-md transition-all hover:scale-105"
              >
                <Zap className="mr-2 h-4 w-4" />
                Entrada Rápida
              </Button>
            )}

            {/* Publicar Repes Button - Only show if there are spares */}
            {spares.length > 0 && (
              <Button
                onClick={handlePublishSpares}
                className="bg-green-600 text-white hover:bg-green-700 font-bold w-full sm:w-auto shadow-sm hover:shadow-md transition-all hover:scale-105"
              >
                <PackagePlus className="mr-2 h-4 w-4" />
                Publicar Repes ({spares.length})
              </Button>
            )}

            {/* Listados Button */}
            <Button
              onClick={() => setListingsOpen(true)}
              variant="outline"
              className="border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 font-bold w-full sm:w-auto"
            >
              <List className="mr-2 h-4 w-4" />
              {tListings('buttonLabel')}
            </Button>

            {/* Compartir QR */}
            {user && (
              <Button
                onClick={() => setQrModalOpen(true)}
                variant="outline"
                className="border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 font-bold w-full sm:w-auto"
              >
                <QrCode className="mr-2 h-4 w-4" />
                Compartir QR
              </Button>
            )}

            {/* Delete Button */}
            <Button
              onClick={() => setDeleteDialogOpen(true)}
              variant="ghost"
              className="text-red-500 hover:text-red-600 hover:bg-red-50 w-full sm:w-auto hidden sm:inline-flex border border-transparent hover:border-red-100"
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Eliminar
            </Button>
          </div>
        </div>

        {/* Summary Header */}
        <TemplateSummaryHeader
          copy={copy}
          progress={progress}
          marketplaceCount={marketplaceCount}
          activeFilter={activeFilter}
          onFilterChange={setActiveFilter}
        />

        {/* Contextual Tip */}
        <ContextualTip
          tipId="tip-album-detail"
          icon={Lightbulb}
          title="Gestiona tu álbum"
          description="Toca un cromo para marcarlo como 'Tengo' o 'Repetido'. Los repetidos se pueden publicar directamente en el Marketplace con el botón 'Publicar Repes'."
          className="my-6"
        />

        {/* Progress Grid */}
        <TemplateProgressGrid
          progress={progress}
          onUpdateSlot={updateSlotStatus}
          onUpdateMultipleSlots={updateMultipleSlotsStatus}
          copyId={copyId}
          customFields={customFields}
          marketplaceSlotIds={marketplaceSlotIds}
          dupeSlotIds={dupeSlotIds}
          templateId={copy?.template_id}
          collectionId={copy?.template_id}
          isAuthenticated={true}
          activeFilter={activeFilter}
          onFilterChange={setActiveFilter}
        />

        {/* Mobile Delete Button */}
        <div className="mt-12 sm:hidden border-t border-gray-200 dark:border-gray-700 pt-8">
          <Button
            onClick={() => setDeleteDialogOpen(true)}
            variant="ghost"
            className="w-full text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950 border border-gray-200 dark:border-gray-700"
          >
            <Trash2 className="mr-2 h-4 w-4" />
            Eliminar colección
          </Button>
        </div>

        {/* Quick Entry Modal */}
        <QuickEntryModal
          open={quickEntryOpen}
          onOpenChange={setQuickEntryOpen}
          copyTitle={copy.title}
          slots={progress}
          onUpdateProgress={async (slotId, status, count = 0) => {
            await updateSlotStatus(slotId, status, count);
          }}
        />

        {/* Listings Modal */}
        <ListingsModal
          open={listingsOpen}
          onOpenChange={setListingsOpen}
          progress={progress}
          copy={copy}
        />

        {/* Trade QR Modal */}
        {user && (
          <TradeQRModal
            open={qrModalOpen}
            onOpenChange={setQrModalOpen}
            userId={user.id}
            copyId={copy.copy_id}
            copyTitle={copy.title}
            nickname={user.user_metadata?.nickname ?? user.email ?? 'yo'}
          />
        )}

        {/* Delete Confirmation Dialog */}
        <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <DialogContent className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 shadow-xl">
            <DialogHeader>
              <DialogTitle className="text-gray-900 dark:text-white text-xl flex items-center gap-3">
                <div className="bg-red-100 dark:bg-red-950 p-2 rounded-lg">
                  <Trash2 className="w-6 h-6 text-red-600" />
                </div>
                ¿Eliminar colección?
              </DialogTitle>
              <DialogDescription className="text-gray-500 dark:text-gray-400 pt-4">
                Esta acción no se puede deshacer. Perderás todo el progreso
                registrado para esta colección.
                <div className="mt-4 bg-red-50 dark:bg-red-950 border border-red-100 dark:border-red-900 rounded-lg p-3 text-red-800 dark:text-red-400 text-sm">
                  <strong>Nota:</strong> Los anuncios en el mercado no se verán afectados por esta acción.
                </div>
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2 sm:gap-0 mt-4">
              <Button
                variant="ghost"
                onClick={() => setDeleteDialogOpen(false)}
                disabled={isDeleting}
                className="text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                Cancelar
              </Button>
              <Button
                variant="destructive"
                onClick={handleDelete}
                disabled={isDeleting}
                className="bg-red-600 hover:bg-red-700 text-white font-bold"
              >
                {isDeleting ? 'Eliminando...' : 'Eliminar Colección'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Floating Action Button for Quick Entry (Mobile Only) */}
        {hasGlobalNumbers && (
          <div className="md:hidden fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom)+1rem)] right-4 z-40">
            <Button
              onClick={() => {
                hapticImpact();
                setQuickEntryOpen(true);
              }}
              className="w-14 h-14 rounded-full shadow-2xl flex items-center justify-center bg-gold text-black hover:bg-gold-light transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gold border-2 border-black"
              aria-label="Entrada Rápida"
            >
              <Plus className="h-8 w-8" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function TemplateProgressPage() {
  return (
    <AuthGuard>
      <TemplateProgressContent />
    </AuthGuard>
  );
}
