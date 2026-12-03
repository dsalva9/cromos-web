'use client';

import { useParams } from 'next/navigation';
import { useRouter } from '@/hooks/use-router';
import { useTemplateDetails } from '@/hooks/templates/useTemplateDetails';
import { useCopyTemplate } from '@/hooks/templates/useCopyTemplate';
import { useTemplateRatings } from '@/hooks/templates/useTemplateRatings';
import { useTemplateEditor } from '@/hooks/templates/useTemplateEditor';
import { useUser } from '@/components/providers/SupabaseProvider';
import { useProfileCompletion } from '@/components/providers/ProfileCompletionProvider';
import { ModernCard, ModernCardContent } from '@/components/ui/modern-card';
import { Button } from '@/components/ui/button';
import Image from 'next/image';
import Link from '@/components/ui/link';
import { useTranslations } from 'next-intl';
import {
  ArrowLeft,
  Copy,
  Star,
  User,
  FileText,
  Layout,
  Loader2,
  AlertCircle,
  Edit,
  Trash2,
  ShieldCheck,
  Info,
} from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { createRipple } from '@/lib/animations';
import { TemplateRatingSummary } from '@/components/templates/TemplateRatingSummary';
import { TemplateRatingDialog } from '@/components/templates/TemplateRatingDialog';
import { TemplateReviewList } from '@/components/templates/TemplateReviewList';
import { ReportButton } from '@/components/social/ReportButton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { ImageModal } from '@/components/ui/ImageModal';
import { getSupportMailtoUrl } from '@/lib/utils';

export default function TemplateDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useUser();
  const { isAdmin } = useProfileCompletion();
  const tDetail = useTranslations('templates.detail');
  const tCard = useTranslations('templates.card');
  const templateId = params.id as string;

  const { data, loading, error } = useTemplateDetails(templateId);
  const { copyTemplate, loading: copying } = useCopyTemplate();
  const {
    summary,
    ratings,
    loading: ratingsLoading,
    hasMore,
    myRating,
    rateTemplate,
    updateRating,
    deleteRating,
    loadMore,
    getIsAuthor,
  } = useTemplateRatings(templateId);
  const { deleteTemplate } = useTemplateEditor(templateId);

  const [copied, setCopied] = useState(false);
  const [ratingDialogOpen, setRatingDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [isAuthor, setIsAuthor] = useState(false);
  const [imageModalOpen, setImageModalOpen] = useState(false);
  const ratingSectionRef = useRef<HTMLDivElement | null>(null);

  // Check if user is author
  useEffect(() => {
    const checkAuthor = async () => {
      const author = await getIsAuthor();
      setIsAuthor(author);
    };
    checkAuthor();
  }, [getIsAuthor]);

  const scrollToRatings = () => {
    if (ratingSectionRef.current) {
      ratingSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleCopy = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    createRipple(e, 'rgba(0, 0, 0, 0.3)');

    if (!user) {
      router.push('/login');
      return;
    }

    try {
      const copyId = await copyTemplate(templateId);
      setCopied(true);
      toast.success('¡Colección copiada con éxito!');
      setTimeout(() => {
        router.push(`/mis-plantillas/${copyId}`);
      }, 1000);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Error al copiar colección'
      );
    }
  };

  const handleRateClick = () => {
    if (!user) {
      router.push(`/login?redirect=/templates/${templateId}`);
      return;
    }
    setRatingDialogOpen(true);
  };

  const handleRatingSubmit = async (rating: number, comment?: string) => {
    if (myRating) {
      // Get the rating ID from the ratings list
      const userRatingObj = ratings.find(r => r.user_id === user?.id);
      if (userRatingObj) {
        await updateRating(String(userRatingObj.id), rating, comment);
      }
    } else {
      await rateTemplate(rating, comment);
    }
  };

  const handleRatingDelete = async () => {
    const userRatingObj = ratings.find(r => r.user_id === user?.id);
    if (userRatingObj) {
      await deleteRating(String(userRatingObj.id));
    }
  };

  const handleDeleteTemplate = async () => {
    setDeleting(true);
    try {
      await deleteTemplate(deleteReason || undefined);
      toast.success('Colección eliminada con éxito');
      router.push('/templates');
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Error al eliminar colección'
      );
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-slate-900 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-12 h-12 text-gold animate-spin" />
          <p className="text-slate-400">Cargando colección...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-slate-900 flex items-center justify-center p-4">
        <ModernCard className="max-w-md w-full">
          <ModernCardContent className="p-8 text-center space-y-4">
            <AlertCircle className="w-16 h-16 text-red-500 mx-auto" />
            <h2 className="text-xl font-bold text-white">Error</h2>
            <p className="text-slate-400">
              {error?.message || 'No se pudo cargar la colección'}
            </p>
            <p className="text-slate-400">
              Por favor contacta con{' '}
              <a
                href={getSupportMailtoUrl()}
                className="text-gold hover:text-yellow-400 underline"
              >
                soporte@cambiocromos.com
              </a>
            </p>
            <Button
              onClick={() => router.push('/templates')}
              className="bg-gold text-black hover:bg-gold-light"
            >
              Volver a Colecciones
            </Button>
          </ModernCardContent>
        </ModernCard>
      </div>
    );
  }

  const { template, pages } = data;
  const totalSlots = pages.reduce((sum, page) => sum + page.slots_count, 0);
  const isOfficial = template.is_featured === true;
  const effectiveIsAuthor = isAuthor || (Boolean(user?.id) && template.author_id === user?.id);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-slate-900">
      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-6">
          <Link
            href="/templates"
            className="inline-flex items-center gap-2 text-slate-400 hover:text-white transition-colors mb-4"
          >
            <ArrowLeft className="w-4 h-4" />
            Volver a Colecciones
          </Link>
        </div>

        {/* Template Info */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
          {/* Main Info Card */}
          <ModernCard className={`lg:col-span-2 ${isOfficial ? 'border-2 border-gold/60 ring-1 ring-gold/20' : ''}`}>
            <ModernCardContent className="p-6">
              <div className="flex flex-col md:flex-row gap-6">
                {/* Image */}
                <div
                  className="relative w-full md:w-64 aspect-video bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-600 dark:to-slate-800 rounded-lg overflow-hidden flex-shrink-0 cursor-zoom-in"
                  onClick={() => template.image_url && setImageModalOpen(true)}
                >
                  {template.image_url ? (
                    <Image
                      src={template.image_url}
                      alt={template.title}
                      fill
                      className="object-contain"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Layout className="w-16 h-16 text-slate-400/50" />
                    </div>
                  )}
                  {isOfficial && (
                    <div className="absolute top-2 left-2 z-10">
                      <div
                        title={tCard('officialTooltip')}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wide bg-gradient-to-r from-amber-400 via-gold to-yellow-400 text-black shadow-md ring-1 ring-black/15"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 stroke-[2.5]" />
                        {tDetail('officialBadge')}
                      </div>
                    </div>
                  )}
                </div>
                {template.image_url && (
                  <ImageModal
                    isOpen={imageModalOpen}
                    onClose={() => setImageModalOpen(false)}
                    imageUrl={template.image_url}
                    alt={template.title}
                  />
                )}

                {/* Details */}
                <div className="flex-grow space-y-4">
                  <div>
                    <div className="flex items-start gap-3 flex-wrap mb-2">
                      <h1 className="text-3xl font-bold text-gray-900 dark:text-white flex-grow">
                        {template.title}
                      </h1>
                      {isOfficial && (
                        <span
                          title={tCard('officialTooltip')}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wide bg-gradient-to-r from-amber-400 via-gold to-yellow-400 text-black shadow-sm ring-1 ring-black/15 flex-shrink-0 mt-1"
                        >
                          <ShieldCheck className="h-3.5 w-3.5 stroke-[2.5]" />
                          {tDetail('officialBadge')}
                        </span>
                      )}
                      {/* Deletion Badge for Admins */}
                      {template.deleted_at && (
                        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-red-500/90 text-white flex-shrink-0">
                          <FileText className="h-3 w-3" />
                          Eliminada
                        </div>
                      )}
                    </div>
                    {template.description && (
                      <p className="text-slate-400">{template.description}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-4 text-sm">
                    <button
                      type="button"
                      onClick={scrollToRatings}
                      aria-label="Ir a la sección de valoraciones"
                      className="flex items-center gap-1.5 text-slate-400 hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gold rounded"
                    >
                      <Star className="h-5 w-5 fill-gold text-gold" />
                      <span className="font-bold text-white text-base">
                        {template.rating_avg.toFixed(1)}
                      </span>
                      <span>({template.rating_count})</span>
                    </button>

                    <div className="flex items-center gap-1.5 text-slate-400">
                      <Copy className="h-5 w-5" />
                      <span>{template.copies_count} copias</span>
                    </div>

                    <div className="flex items-center gap-1.5 text-slate-400">
                      <FileText className="h-5 w-5" />
                      <span>
                        {pages.length} páginas - {totalSlots} cromos
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-slate-400">
                    <div className="w-6 h-6 rounded-full bg-slate-700 flex items-center justify-center">
                      <User className="h-4 w-4" />
                    </div>
                    <span>
                      por{' '}
                      <Link
                        href={`/users/${template.author_id}`}
                        className="text-gold hover:text-gold-light transition-colors underline"
                      >
                        {template.author_nickname}
                      </Link>
                    </span>
                  </div>
                </div>
              </div>
            </ModernCardContent>
          </ModernCard>

          {/* Action Card */}
          <ModernCard>
            <ModernCardContent className="p-6 space-y-4">
              {effectiveIsAuthor ? (
                <>
                  <div className="text-center space-y-2">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                      Gestionar Colección
                    </h3>
                    <p className="text-sm text-slate-400">
                      Esta es tu colección. Puedes editarla o eliminarla.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Link
                      href={`/templates/${templateId}/edit`}
                      className="block"
                    >
                      <Button className="w-full bg-gold text-black hover:bg-gold-light font-medium">
                        <Edit className="mr-2 h-4 w-4" />
                        Editar Colección
                      </Button>
                    </Link>
                    <Button
                      onClick={() => setDeleteDialogOpen(true)}
                      variant="outline"
                      className="w-full border-red-600 text-red-500 hover:bg-red-600/10"
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Eliminar Colección
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-center space-y-2">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                      ¿Quieres esta colección?
                    </h3>
                    <p className="text-sm text-slate-400">
                      Copia esta colección a tu cuenta y comienza a
                      completarla
                    </p>
                  </div>

                  <Button
                    onClick={handleCopy}
                    disabled={copying || copied}
                    className="w-full bg-gold text-black hover:bg-gold-light font-medium py-6 text-lg"
                  >
                    {copied ? (
                      <>
                        <Copy className="mr-2 h-5 w-5" />
                        ¡Copiada!
                      </>
                    ) : copying ? (
                      <>
                        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                        Copiando...
                      </>
                    ) : (
                      <>
                        <Copy className="mr-2 h-5 w-5" />
                        Copiar Colección
                      </>
                    )}
                  </Button>

                  {isAdmin && (
                    <Link
                      href={`/templates/${templateId}/edit`}
                      className="block"
                    >
                      <Button
                        variant="outline"
                        className="w-full border-gold/70 text-amber-700 dark:text-gold hover:bg-gold/10 font-semibold"
                      >
                        <Edit className="mr-2 h-4 w-4" />
                        {tDetail('adminEditBtn')}
                      </Button>
                    </Link>
                  )}

                  {/* Report Button */}
                  <div className="pt-2">
                    <ReportButton
                      entityType="template"
                      entityId={templateId}
                      variant="outline"
                      size="default"
                    />
                  </div>
                </>
              )}

              <div className="pt-4 border-t border-slate-700 space-y-2 text-sm text-slate-400">
                <div className="flex justify-between">
                  <span>Páginas totales:</span>
                  <span className="text-white font-medium">{pages.length}</span>
                </div>
                <div className="flex justify-between">
                  <span>Cromos totales:</span>
                  <span className="text-white font-medium">{totalSlots}</span>
                </div>
              </div>
            </ModernCardContent>
          </ModernCard>
        </div>

        {/* Official vs Community Matches Banner */}
        {isOfficial ? (
          <div className="mb-8 flex items-start gap-3 rounded-xl border border-amber-300/80 bg-amber-50/90 dark:border-gold/40 dark:bg-gold/10 p-4">
            <ShieldCheck className="h-5 w-5 text-amber-600 dark:text-gold shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-amber-950 dark:text-gold">
                {tDetail('officialBannerTitle')}
              </p>
              <p className="text-xs sm:text-sm text-amber-900/85 dark:text-amber-100/85">
                {tDetail('officialBannerDesc')}
              </p>
            </div>
          </div>
        ) : template.is_public ? (
          <div className="mb-8 flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 p-4">
            <Info className="h-5 w-5 text-slate-600 dark:text-slate-300 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {tDetail('communityBannerTitle')}
              </p>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                {tDetail('communityBannerDesc')}
              </p>
            </div>
          </div>
        ) : null}

        {/* Pages Outline */}
        <div className="space-y-4 mb-12">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Contenido de la Colección</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {pages.map(page => (
              <ModernCard key={page.id} className="hover:border-gold/50 transition-colors">
                <ModernCardContent className="p-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-bold text-gold bg-gold/10 px-2 py-0.5 rounded">
                            Pagina {page.page_number}
                          </span>
                          <span className="text-xs font-medium text-slate-500 bg-slate-700 px-2 py-0.5 rounded capitalize">
                            {page.type}
                          </span>
                        </div>
                        <h3 className="font-bold text-gray-900 dark:text-white">{page.title}</h3>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-400">Cromos:</span>
                      <span className="font-medium text-gray-900 dark:text-white">{page.slots_count}</span>
                    </div>

                    {/* Slots list */}
                    <div className="pt-2 border-t border-slate-700">
                      <div className="space-y-2">
                        {page.slots.map(slot => (
                          <div key={slot.id} className="bg-gray-100 dark:bg-slate-800/50 rounded-lg p-2">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-slate-500 font-mono text-xs font-bold">#{slot.slot_number}</span>
                              {slot.label && (
                                <span
                                  className={
                                    slot.is_special ? 'text-yellow-500 font-medium text-sm' : 'text-slate-300 text-sm font-medium'
                                  }
                                >
                                  {slot.label}
                                </span>
                              )}
                              {slot.is_special && (
                                <span className="text-[10px] bg-yellow-500/20 text-yellow-500 px-1.5 py-0.5 rounded ml-auto">
                                  ESPECIAL
                                </span>
                              )}
                            </div>

                            {/* Custom fields data */}
                            {template.item_schema && template.item_schema.length > 0 && slot.data && Object.keys(slot.data).length > 0 && (
                              <div className="mt-1.5 space-y-0.5 pl-2 border-l-2 border-gray-200 dark:border-slate-700">
                                {template.item_schema.map(field => {
                                  const value = slot.data[field.name];
                                  if (value === undefined || value === null || value === '') return null;
                                  return (
                                    <div key={field.name} className="flex gap-2 text-[11px]">
                                      <span className="text-slate-500 font-medium">{field.name}:</span>
                                      <span className="text-slate-300">{String(value)}</span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {/* Panini metadata */}
                            {(slot.slot_variant || slot.global_number) && (
                              <div className="mt-1 text-[10px] text-slate-500 italic">
                                {slot.slot_variant && <>Variante: {slot.slot_variant}</>}
                                {slot.slot_variant && slot.global_number && <> • </>}
                                {slot.global_number && <>Global #{slot.global_number}</>}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </ModernCardContent>
              </ModernCard>
            ))}
          </div>

          {pages.length === 0 && (
            <ModernCard>
              <ModernCardContent className="p-8 text-center">
                <FileText className="w-12 h-12 text-slate-600 mx-auto mb-3" />
                <p className="text-slate-400">Esta colección aún no tiene páginas</p>
              </ModernCardContent>
            </ModernCard>
          )}
        </div>

        {/* Ratings Section */}
        <div ref={ratingSectionRef} id="valoraciones" className="space-y-6 mb-8">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Valoraciones</h2>
          <ModernCard>
            <ModernCardContent className="p-6">
              {summary ? (
                <TemplateRatingSummary
                  summary={summary}
                  onRateClick={handleRateClick}
                  isAuthor={effectiveIsAuthor}
                  hasUserRated={!!myRating}
                />
              ) : (
                <div className="space-y-6">
                  {/* No ratings yet - show call to action */}
                  <div className="text-center py-8">
                    <Star className="h-16 w-16 text-slate-600 mx-auto mb-4" />
                    <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">
                      Esta colección aún no tiene valoraciones
                    </h3>
                    <p className="text-slate-400 mb-6">
                      ¡Sé el primero en valorar esta colección!
                    </p>
                    {!effectiveIsAuthor && (
                      <Button
                        onClick={handleRateClick}
                        className="bg-gold text-black hover:bg-gold-light font-medium px-6"
                      >
                        <Star className="mr-2 h-4 w-4" />
                        Valorar colección
                      </Button>
                    )}
                    {effectiveIsAuthor && (
                      <div className="text-sm text-slate-400 bg-slate-800 px-4 py-3 rounded-lg border border-slate-700 inline-block">
                        No puedes valorar tus propias colecciones
                      </div>
                    )}
                  </div>
                </div>
              )}
            </ModernCardContent>
          </ModernCard>

          {/* Reviews List */}
          {!ratingsLoading && ratings.length > 0 && (
            <div className="space-y-4">
              <h3 className="text-xl font-bold text-gray-900 dark:text-white">Comentarios</h3>
              <TemplateReviewList
                ratings={ratings}
                hasMore={hasMore}
                onLoadMore={loadMore}
                loading={ratingsLoading}
              />
            </div>
          )}
        </div>

        {/* Rating Dialog */}
        <TemplateRatingDialog
          open={ratingDialogOpen}
          onOpenChange={setRatingDialogOpen}
          templateTitle={template.title}
          currentRating={myRating}
          currentComment={
            ratings.find(r => r.user_id === user?.id)?.comment || null
          }
          currentRatingId={
            ratings.find(r => r.user_id === user?.id)?.id != null
              ? String(ratings.find(r => r.user_id === user?.id)!.id)
              : null
          }
          onSubmit={handleRatingSubmit}
          onDelete={myRating ? handleRatingDelete : undefined}
        />

        {/* Delete Template Dialog */}
        <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <DialogContent className="bg-slate-800 text-white border-slate-700">
            <DialogHeader>
              <DialogTitle>Eliminar Colección</DialogTitle>
              <DialogDescription className="text-slate-400">
                ¿Estás seguro de que quieres eliminar esta colección? Se marcará
                como eliminada y ya no será visible públicamente.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">
                  Motivo (opcional)
                </label>
                <Textarea
                  value={deleteReason}
                  onChange={e => setDeleteReason(e.target.value)}
                  placeholder="¿Por qué eliminas esta colección?"
                  rows={3}
                  className="bg-slate-900 border-slate-700 text-white placeholder:text-slate-500 resize-none"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setDeleteDialogOpen(false)}
                disabled={deleting}
                className="border-slate-600 text-white hover:bg-slate-700"
              >
                Cancelar
              </Button>
              <Button
                onClick={handleDeleteTemplate}
                disabled={deleting}
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                {deleting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Eliminando...
                  </>
                ) : (
                  <>
                    <Trash2 className="mr-2 h-4 w-4" />
                    Eliminar
                  </>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
