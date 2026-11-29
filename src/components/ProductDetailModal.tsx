import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Maximize2,
  Minus,
  Plus,
  Ruler,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Truck,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { WaitlistManager } from './WaitlistManager';
import {
  colorSwatchHex,
  COPY,
  Department,
  Language,
  Product,
  ProductReview,
  ProductVariant,
  resolveImageIndexForColor,
  SIZE_GUIDE_CHARTS,
} from '../data/belikaCatalog';

interface ProductDetailModalProps {
  product: Product;
  language: Language;
  isFavorite: boolean;
  similarProducts: Product[];
  initialColor: string | null;
  initialSize: string | null;
  departmentLabel: (dep: Department) => string;
  onClose: () => void;
  onShare: (product: Product) => void;
  onToggleFavorite: (id: string) => void;
  onSelectSimilar: (product: Product) => void;
  onFindSimilarCategory: (category: string, department: Department) => void;
  onAddToCart: (
    product: Product,
    size: string | null,
    color: string | null,
    qty: number,
    customNote: string,
  ) => boolean;
  onOpenBagDrawer: () => void;
  onGoToCheckout: () => void;
  onAddReview: (
    productId: string,
    review: Omit<ProductReview, 'id' | 'createdAt'>,
  ) => void;
}

function convertCmTextToInches(text: string): string {
  return text.replace(/\d+(\.\d+)?/g, (num) => (Number(num) / 2.54).toFixed(1));
}

export function ProductDetailModal({
  product,
  language,
  isFavorite,
  similarProducts,
  initialColor,
  initialSize,
  departmentLabel,
  onClose,
  onShare,
  onToggleFavorite,
  onSelectSimilar,
  onFindSimilarCategory,
  onAddToCart,
  onOpenBagDrawer,
  onGoToCheckout,
  onAddReview,
}: ProductDetailModalProps) {
  const t = COPY[language];

  const sizeOptions = useMemo(
    () =>
      product.variants?.length
        ? [...new Set(product.variants.map((v) => v.size))]
        : ['Unspecified'],
    [product],
  );

  const colorOptionsForSize = (sz?: string | null) => {
    const variants = product.variants ?? [];
    return [
      ...new Set(
        variants.filter((v) => !sz || v.size === sz).map((v) => v.color),
      ),
    ];
  };

  const [selectedSize, setSelectedSize] = useState<string | null>(
    initialSize ?? sizeOptions[0] ?? null,
  );
  const [selectedColor, setSelectedColor] = useState<string | null>(
    initialColor ?? colorOptionsForSize(initialSize ?? sizeOptions[0])[0] ?? null,
  );
  const [selectedImageIndex, setSelectedImageIndex] = useState<number>(
    initialColor ? resolveImageIndexForColor(product, initialColor) : 0,
  );
  const [zoomLevel, setZoomLevel] = useState(1);
  const [zoomOffset, setZoomOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDraggingZoom, setIsDraggingZoom] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);

  // Full-screen zoomable photo lightbox with smooth shared-bounds transition
  const [fullscreenPhase, setFullscreenPhase] = useState<'closed' | 'entering' | 'open' | 'closing'>('closed');
  const [flipTransform, setFlipTransform] = useState<string>('translate3d(0px, 0px, 0) scale(1)');
  const [flipTransitionEnabled, setFlipTransitionEnabled] = useState(false);
  const [backdropVisible, setBackdropVisible] = useState(false);
  const [fsZoom, setFsZoom] = useState(1);
  const [fsOffset, setFsOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDraggingFs, setIsDraggingFs] = useState(false);
  const fsDragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);
  const imageContainerRef = useRef<HTMLDivElement | null>(null);
  const fsFrameRef = useRef<HTMLDivElement | null>(null);
  const sourceRectRef = useRef<DOMRect | null>(null);
  const rafRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const computeFlipFromRect = useCallback((srcRect: DOMRect | null, destRect: DOMRect | null) => {
    if (!srcRect || !destRect || destRect.width === 0 || destRect.height === 0) {
      return 'translate3d(0px, 16px, 0) scale(0.92)';
    }
    const srcCenterX = srcRect.left + srcRect.width / 2;
    const srcCenterY = srcRect.top + srcRect.height / 2;
    const destCenterX = destRect.left + destRect.width / 2;
    const destCenterY = destRect.top + destRect.height / 2;
    const dx = srcCenterX - destCenterX;
    const dy = srcCenterY - destCenterY;
    const scale = Math.max(0.25, Math.min(1, Math.min(srcRect.width / destRect.width, srcRect.height / destRect.height)));
    return `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
  }, []);

  const openFullscreenPhoto = useCallback(() => {
    if (!product.images || product.images.length === 0) return;
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    sourceRectRef.current = imageContainerRef.current?.getBoundingClientRect() ?? null;
    setFsZoom(1);
    setFsOffset({ x: 0, y: 0 });
    setFlipTransitionEnabled(false);
    setBackdropVisible(false);
    setFullscreenPhase('entering');
  }, [product.images]);

  const closeFullscreenPhoto = useCallback(() => {
    if (fullscreenPhase === 'closed' || fullscreenPhase === 'closing') return;
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const targetRect = imageContainerRef.current?.getBoundingClientRect() ?? sourceRectRef.current;
    const currentRect = fsFrameRef.current?.getBoundingClientRect() ?? null;
    setFsZoom(1);
    setFsOffset({ x: 0, y: 0 });
    setFlipTransitionEnabled(true);
    setBackdropVisible(false);
    setFullscreenPhase('closing');
    setFlipTransform(computeFlipFromRect(targetRect, currentRect));
    closeTimerRef.current = window.setTimeout(() => {
      setFullscreenPhase('closed');
      setFlipTransitionEnabled(false);
      closeTimerRef.current = null;
    }, 300);
  }, [computeFlipFromRect, fullscreenPhase]);

  useLayoutEffect(() => {
    if (fullscreenPhase !== 'entering') return;
    const initialTransform = computeFlipFromRect(
      sourceRectRef.current,
      fsFrameRef.current?.getBoundingClientRect() ?? null,
    );
    setFlipTransitionEnabled(false);
    setFlipTransform(initialTransform);

    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = window.requestAnimationFrame(() => {
        setFlipTransitionEnabled(true);
        setBackdropVisible(true);
        setFlipTransform('translate3d(0px, 0px, 0) scale(1)');
        setFullscreenPhase('open');
        rafRef.current = null;
      });
    });
  }, [fullscreenPhase, computeFlipFromRect]);

  useEffect(() => {
    if (fullscreenPhase === 'closed') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeFullscreenPhoto();
      } else if (e.key === 'ArrowLeft' && product.images && product.images.length > 1) {
        setFsZoom(1);
        setFsOffset({ x: 0, y: 0 });
        setSelectedImageIndex((idx) => (idx === 0 ? product.images!.length - 1 : idx - 1));
      } else if (e.key === 'ArrowRight' && product.images && product.images.length > 1) {
        setFsZoom(1);
        setFsOffset({ x: 0, y: 0 });
        setSelectedImageIndex((idx) => (idx === product.images!.length - 1 ? 0 : idx + 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreenPhase, closeFullscreenPhoto, product.images]);

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  const [detailQty, setDetailQty] = useState(1);
  const [detailTab, setDetailTab] = useState<'overview' | 'size-guide' | 'reviews'>('overview');
  const [sizeUnit, setSizeUnit] = useState<'cm' | 'in'>('cm');
  const [customFitNote, setCustomFitNote] = useState('');
  const [detailError, setDetailError] = useState<string | null>(null);

  // Interactive Fit Estimator state (Height cm + Weight kg + Fit Preference)
  const [calcHeightCm, setCalcHeightCm] = useState('170');
  const [calcWeightKg, setCalcWeightKg] = useState('65');
  const [calcFitPref, setCalcFitPref] = useState<'slim' | 'regular' | 'relaxed'>('regular');

  // Reviews state
  const [reviewAuthor, setReviewAuthor] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewFit, setReviewFit] = useState<ProductReview['fit']>('true-to-size');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewFilterFit, setReviewFilterFit] = useState<'all' | ProductReview['fit']>('all');

  const selectedVariant: ProductVariant | undefined =
    selectedSize && selectedColor
      ? product.variants?.find((v) => v.size === selectedSize && v.color === selectedColor)
      : undefined;

  const fitStats = useMemo(() => {
    const revs = product.reviews ?? [];
    if (revs.length === 0) return { smallPct: 10, truePct: 82, largePct: 8 };
    const small = revs.filter((r) => r.fit === 'runs-small').length;
    const trueFit = revs.filter((r) => r.fit === 'true-to-size').length;
    const large = revs.filter((r) => r.fit === 'runs-large').length;
    return {
      smallPct: Math.round((small / revs.length) * 100),
      truePct: Math.round((trueFit / revs.length) * 100),
      largePct: Math.round((large / revs.length) * 100),
    };
  }, [product]);

  const filteredProductReviews = useMemo(() => {
    const list = product.reviews ?? [];
    if (reviewFilterFit === 'all') return list;
    return list.filter((r) => r.fit === reviewFilterFit);
  }, [product, reviewFilterFit]);

  const recommendedSize = useMemo(() => {
    if (sizeOptions.includes('Free size')) return 'Free size';
    const isShoes = product.category.toLowerCase().includes('shoe');
    if (isShoes) return sizeOptions[Math.floor(sizeOptions.length / 2)] ?? sizeOptions[0];
    const h = Number(calcHeightCm) || 170;
    const w = Number(calcWeightKg) || 65;
    let score = (w - 50) * 0.6 + (h - 160) * 0.35;
    if (calcFitPref === 'slim') score -= 4;
    if (calcFitPref === 'relaxed') score += 5;
    let ideal = 'M';
    if (score < 8) ideal = sizeOptions.includes('S') ? 'S' : 'M';
    else if (score < 16) ideal = 'M';
    else if (score < 24) ideal = 'L';
    else if (score < 32) ideal = 'XL';
    else if (score < 40) ideal = 'XXL';
    else ideal = sizeOptions.includes('3XL') ? '3XL' : 'XXL';
    return sizeOptions.includes(ideal) ? ideal : sizeOptions[0];
  }, [calcHeightCm, calcWeightKg, calcFitPref, sizeOptions, product.category]);

  const discountPct =
    product.compareAtPrice && product.compareAtPrice > product.price
      ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
      : null;

  const totalAvailable = (product.variants ?? []).reduce((sum, v) => sum + v.stock, 0);
  const inStock = selectedVariant ? selectedVariant.stock > 0 : totalAvailable > 0;
  const isOutOfStock = !inStock;

  const [heartPop, setHeartPop] = useState(false);
  const prevFavoriteRef = useRef(isFavorite);

  useEffect(() => {
    if (!prevFavoriteRef.current && isFavorite) {
      setHeartPop(true);
    }
    prevFavoriteRef.current = isFavorite;
  }, [isFavorite]);

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewComment.trim()) return;
    onAddReview(product.id, {
      author: reviewAuthor.trim() || (language === 'en' ? 'Shopper' : 'ደንበኛ'),
      rating: reviewRating,
      fit: reviewFit,
      comment: reviewComment.trim(),
    });
    setReviewAuthor('');
    setReviewComment('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[94vh] w-full max-w-5xl overflow-y-auto bg-white shadow-2xl sm:rounded-none md:max-h-[90vh]"
      >
        {/* Top Modal Bar */}
        <div className="sticky top-0 z-20 flex items-center justify-between border-b border-[#E6E6E2] bg-white/95 px-5 py-3.5 backdrop-blur-sm">
          <div className="flex items-center gap-2 text-xs text-[#666664]">
            <span>{departmentLabel(product.department)}</span>
            <span aria-hidden="true">/</span>
            <span>{product.category}</span>
            {product.subcategory && (
              <>
                <span aria-hidden="true">/</span>
                <span className="font-medium text-[#111111]">{product.subcategory}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onFindSimilarCategory(product.category, product.department)}
              className="hidden items-center gap-1.5 border border-[#E6E6E2] bg-[#F7F7F5] px-3 py-1.5 text-[11px] font-semibold text-[#111111] hover:border-[#111111] sm:inline-flex"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#C83228]" />
              <span>{language === 'en' ? 'Find Similar' : 'ተመሳሳይ እይ'}</span>
            </button>
            <button
              type="button"
              onClick={() => onShare(product)}
              aria-label="Share product"
              className="flex h-9 w-9 items-center justify-center border border-[#E6E6E2] bg-white text-[#111111] hover:border-[#111111]"
            >
              <Share2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close product details"
              className="flex h-9 w-9 items-center justify-center border border-[#E6E6E2] bg-white text-[#111111] hover:border-[#111111]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid gap-6 p-5 pb-24 sm:p-8 sm:pb-8 lg:grid-cols-12">
          {/* Left Sticky Gallery Column */}
          <div className="lg:col-span-6">
            <div className="lg:sticky lg:top-20">
              <div
                ref={imageContainerRef}
                onPointerDown={(e) => {
                  if (zoomLevel <= 1) return;
                  setIsDraggingZoom(true);
                  dragStartRef.current = {
                    x: e.clientX,
                    y: e.clientY,
                    origX: zoomOffset.x,
                    origY: zoomOffset.y,
                  };
                }}
                onPointerMove={(e) => {
                  if (!isDraggingZoom || !dragStartRef.current || zoomLevel <= 1) return;
                  const maxShift = (zoomLevel - 1) * 140;
                  const nx = Math.max(
                    -maxShift,
                    Math.min(maxShift, dragStartRef.current.origX + (e.clientX - dragStartRef.current.x)),
                  );
                  const ny = Math.max(
                    -maxShift,
                    Math.min(maxShift, dragStartRef.current.origY + (e.clientY - dragStartRef.current.y)),
                  );
                  setZoomOffset({ x: nx, y: ny });
                }}
                onPointerUp={() => {
                  setIsDraggingZoom(false);
                  dragStartRef.current = null;
                }}
                onPointerLeave={() => {
                  setIsDraggingZoom(false);
                  dragStartRef.current = null;
                }}
                className={`group relative aspect-[3/4] w-full overflow-hidden border border-[#E6E6E2] bg-[#F7F7F5] select-none ${
                  zoomLevel > 1 ? 'cursor-grab touch-none active:cursor-grabbing' : ''
                }`}
              >
                {product.images && product.images.length > 0 ? (
                  <img
                    src={product.images[selectedImageIndex] ?? product.images[0]}
                    alt={language === 'en' ? product.name : product.nameAm}
                    draggable={false}
                    referrerPolicy="no-referrer"
                    onClick={() => {
                      if (zoomLevel === 1) {
                        openFullscreenPhoto();
                      }
                    }}
                    style={{
                      transform: `translate(${zoomOffset.x}px, ${zoomOffset.y}px) scale(${zoomLevel})`,
                    }}
                    className={`h-full w-full object-cover transition-transform duration-200 ${
                      zoomLevel === 1 ? 'cursor-zoom-in group-hover:scale-[1.02]' : ''
                    }`}
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-[#F2F2EF] p-6 text-center">
                    <Store className="h-12 w-12 text-[#8A8A86]" />
                    <p className="mt-2 text-sm font-semibold text-[#4A4A48]">
                      {language === 'en' ? product.name : product.nameAm}
                    </p>
                  </div>
                )}

                {discountPct && (
                  <span className="pointer-events-none absolute top-3 left-3 bg-[#C83228] px-2.5 py-1 text-xs font-bold text-white tabular-nums">
                    -{discountPct}% OFF
                  </span>
                )}

                {product.images && product.images.length > 0 && (
                  <div className="absolute right-3 bottom-3 flex items-center gap-1 border border-white/20 bg-[#111111]/85 p-1 text-white backdrop-blur-sm">
                    <button
                      type="button"
                      onClick={() =>
                        setZoomLevel((z) => {
                          const next = Math.max(1, Number((z - 0.5).toFixed(1)));
                          if (next === 1) setZoomOffset({ x: 0, y: 0 });
                          return next;
                        })
                      }
                      aria-label="Zoom out"
                      className="flex h-8 w-8 items-center justify-center hover:bg-white/15"
                    >
                      <ZoomOut className="h-4 w-4" />
                    </button>
                    <span className="px-1.5 text-xs font-semibold tabular-nums">{zoomLevel}×</span>
                    <button
                      type="button"
                      onClick={() => setZoomLevel((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
                      aria-label="Zoom in"
                      className="flex h-8 w-8 items-center justify-center hover:bg-white/15"
                    >
                      <ZoomIn className="h-4 w-4" />
                    </button>
                    <span className="mx-0.5 h-4 w-px bg-white/20" aria-hidden="true" />
                    <button
                      type="button"
                      onClick={openFullscreenPhoto}
                      aria-label={language === 'en' ? 'Open full-screen photo' : 'ፎቶውን በሙሉ ስክሪን እይ'}
                      title={language === 'en' ? 'Full-screen zoom' : 'ሙሉ ስክሪን'}
                      className="flex h-8 w-8 items-center justify-center hover:bg-white/15"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {product.images && product.images.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setZoomLevel(1);
                        setZoomOffset({ x: 0, y: 0 });
                        setSelectedImageIndex((idx) =>
                          idx === 0 ? product.images!.length - 1 : idx - 1,
                        );
                      }}
                      aria-label="Previous image"
                      className="absolute top-1/2 left-3 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#111111] shadow-sm hover:bg-white"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setZoomLevel(1);
                        setZoomOffset({ x: 0, y: 0 });
                        setSelectedImageIndex((idx) =>
                          idx === product.images!.length - 1 ? 0 : idx + 1,
                        );
                      }}
                      aria-label="Next image"
                      className="absolute top-1/2 right-3 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#111111] shadow-sm hover:bg-white"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>

              {/* Thumbnail Strip */}
              {product.images && product.images.length > 1 && (
                <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1">
                  {product.images.map((image, index) => (
                    <button
                      key={index}
                      type="button"
                      onClick={() => {
                        setSelectedImageIndex(index);
                        setZoomLevel(1);
                        setZoomOffset({ x: 0, y: 0 });
                      }}
                      className={`h-20 w-16 shrink-0 overflow-hidden border-2 transition-all ${
                        selectedImageIndex === index
                          ? 'border-[#111111]'
                          : 'border-[#E6E6E2] opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={image}
                        alt={`View ${index + 1}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

              <p className="mt-2 text-[11px] text-[#666664]">
                {zoomLevel > 1
                  ? language === 'en'
                    ? 'Drag photo to inspect stitching & fabric weave.'
                    : 'ጨርቁን ለማየት ፎቶውን ይጎትቱ።'
                  : t.zoomHint}
              </p>
            </div>
          </div>

          {/* Right Contiguous Purchase Module */}
          <div className="flex flex-col justify-between lg:col-span-6">
            <div>
              <div className="flex items-center justify-between gap-2 text-xs text-[#666664]">
                <span className="font-semibold text-[#111111]">
                  {product.brand || 'Belika'}
                </span>
                {product.rating && (
                  <button
                    type="button"
                    onClick={() => setDetailTab('reviews')}
                    className="inline-flex items-center gap-1 font-semibold text-[#111111] tabular-nums hover:underline"
                  >
                    <Star className="h-3.5 w-3.5 fill-[#C99D54] text-[#C99D54]" />
                    <span>{product.rating}</span>
                    <span className="text-[#666664]">({product.reviewCount ?? 0})</span>
                  </button>
                )}
              </div>

              <h2 className="mt-1.5 font-display text-2xl font-semibold text-[#111111] sm:text-3xl">
                {language === 'en' ? product.name : product.nameAm}
              </h2>

              <div className="mt-3 flex flex-wrap items-baseline gap-3 border-b border-[#E6E6E2] pb-4">
                <p
                  className={`text-2xl font-bold tabular-nums ${
                    discountPct ? 'text-[#C83228]' : 'text-[#111111]'
                  }`}
                >
                  ETB {product.price.toLocaleString('en-US')}
                </p>
                {product.compareAtPrice && (
                  <span className="text-sm text-[#8E8E89] line-through tabular-nums">
                    ETB {product.compareAtPrice.toLocaleString('en-US')}
                  </span>
                )}
                <span
                  className={`ml-auto text-xs font-semibold ${
                    inStock ? 'text-[#1F5E3B]' : 'text-[#C83228]'
                  }`}
                >
                  {inStock
                    ? selectedVariant && selectedVariant.stock <= 2
                      ? language === 'en'
                        ? `Low stock · ${selectedVariant.stock} left`
                        : `ጥቂት ቀርቷል · ${selectedVariant.stock}`
                      : language === 'en'
                        ? 'In Stock'
                        : 'በክምችት አለ'
                    : t.outOfStock}
                </span>
              </div>

              {/* Color Swatches */}
              <div className="mt-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#111111]">{t.colors}</span>
                  <span className="text-[#666664]">{selectedColor || ''}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {colorOptionsForSize(selectedSize).map((color) => {
                    const hex =
                      product.colorSwatches?.find(
                        (s) => s.name.toLowerCase() === color.toLowerCase(),
                      )?.hex ?? colorSwatchHex(color);
                    const active = selectedColor === color;
                    return (
                      <button
                        key={color}
                        type="button"
                        onClick={() => {
                          setSelectedColor(color);
                          setDetailError(null);
                          setZoomLevel(1);
                          setZoomOffset({ x: 0, y: 0 });
                          setSelectedImageIndex(resolveImageIndexForColor(product, color));
                        }}
                        className={`inline-flex min-h-[40px] items-center gap-2 border px-3 py-2 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[#111111] bg-[#111111] text-white'
                            : 'border-[#DCDCD7] bg-white text-[#111111] hover:border-[#111111]'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-black/20"
                          style={{ backgroundColor: hex }}
                        />
                        <span>{color}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Size Selector */}
              <div className="mt-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#111111]">{t.chooseSize}</span>
                  <button
                    type="button"
                    onClick={() => setDetailTab('size-guide')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#C83228] hover:underline"
                  >
                    <Ruler className="h-3.5 w-3.5" />
                    <span>{language === 'en' ? 'Size Guide & Fit Calculator' : 'የመጠን ሰንጠረዥ'}</span>
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {sizeOptions.map((size) => {
                    const matchVar = selectedColor
                      ? product.variants?.find((v) => v.size === size && v.color === selectedColor)
                      : product.variants?.find((v) => v.size === size);
                    const out = !matchVar || matchVar.stock <= 0;
                    const active = selectedSize === size;
                    return (
                      <button
                        key={size}
                        type="button"
                        onClick={() => {
                          setSelectedSize(size);
                          setDetailError(null);
                          const availableColors = colorOptionsForSize(size);
                          const nextColor = availableColors.includes(selectedColor ?? '')
                            ? selectedColor
                            : availableColors[0] ?? null;
                          setSelectedColor(nextColor);
                          if (nextColor) {
                            setSelectedImageIndex(resolveImageIndexForColor(product, nextColor));
                          }
                        }}
                        className={`min-h-[40px] min-w-[52px] border px-3.5 py-2 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[#111111] bg-[#111111] text-white'
                            : out
                              ? 'border-[#EAEAE6] bg-[#F7F7F5] text-[#A8A8A2] line-through'
                              : 'border-[#DCDCD7] bg-white text-[#111111] hover:border-[#111111]'
                        }`}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quantity & Stock */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center border border-[#DCDCD7] bg-white">
                  <button
                    type="button"
                    onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="flex h-10 w-10 items-center justify-center text-[#111111] hover:bg-[#F7F7F5]"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[34px] text-center text-xs font-bold tabular-nums">
                    {detailQty}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDetailQty((q) =>
                        selectedVariant ? Math.min(selectedVariant.stock, q + 1) : q + 1,
                      )
                    }
                    aria-label="Increase quantity"
                    className="flex h-10 w-10 items-center justify-center text-[#111111] hover:bg-[#F7F7F5]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <p className="text-xs font-medium text-[#5E5E5B] tabular-nums">
                  {selectedVariant
                    ? selectedVariant.stock > 0
                      ? `${selectedVariant.stock} ${t.remaining}`
                      : t.outOfStock
                    : t.chooseVariant}
                  {product.soldCount ? ` · ${product.soldCount} sold` : ''}
                </p>
              </div>

              {/* Custom Fit / Tailoring Note */}
              <div className="mt-4">
                <label className="mb-1 block text-xs font-semibold text-[#111111]">
                  {t.customFitLabel}
                </label>
                <input
                  value={customFitNote}
                  onChange={(e) => setCustomFitNote(e.target.value)}
                  placeholder={t.customFitPlaceholder}
                  className="min-h-[42px] w-full border border-[#DCDCD7] bg-[#F7F7F5] px-3 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                />
              </div>

              {detailError && (
                <p className="mt-2 border border-[#F2C6C2] bg-[#FDF2F2] px-3 py-2 text-xs font-medium text-[#C83228]">
                  {detailError}
                </p>
              )}

              {/* Desktop Action Buttons / Restock Alerts */}
              {isOutOfStock ? (
                <WaitlistManager
                  mode="variant-notify"
                  product={product}
                  selectedSize={selectedSize}
                  selectedColor={selectedColor}
                  selectedVariant={selectedVariant}
                  language={language}
                  isFavorite={isFavorite}
                  onToggleFavorite={onToggleFavorite}
                  onError={setDetailError}
                />
              ) : (
                <div className="mt-5 hidden items-center gap-2.5 sm:flex">
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(product.id)}
                    aria-label="Toggle wishlist"
                    className="flex min-h-[48px] min-w-[48px] items-center justify-center border border-[#DCDCD7] bg-white text-[#111111] transition-transform hover:border-[#111111] active:scale-95"
                  >
                    <Heart
                      onAnimationEnd={() => setHeartPop(false)}
                      className={`h-5 w-5 transition-transform duration-200 ${
                        isFavorite ? 'fill-[#C83228] text-[#C83228]' : ''
                      } ${heartPop ? 'animate-heart-pop' : ''}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        onAddToCart(
                          product,
                          selectedSize,
                          selectedColor,
                          detailQty,
                          customFitNote,
                        )
                      ) {
                        onClose();
                        onOpenBagDrawer();
                      } else {
                        setDetailError(t.stockError);
                      }
                    }}
                    className="min-h-[48px] flex-1 border border-[#111111] bg-white px-4 text-sm font-semibold text-[#111111] transition-colors hover:bg-[#F7F7F5]"
                  >
                    {t.addToCart}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        onAddToCart(
                          product,
                          selectedSize,
                          selectedColor,
                          detailQty,
                          customFitNote,
                        )
                      ) {
                        onClose();
                        onGoToCheckout();
                      } else {
                        setDetailError(t.stockError);
                      }
                    }}
                    className="min-h-[48px] flex-1 bg-[#111111] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#C83228]"
                  >
                    {t.buyNow}
                  </button>
                </div>
              )}

              {/* Delivery & Exchange Guarantee */}
              <div className="mt-5 grid grid-cols-2 gap-3 border border-[#E6E6E2] bg-[#F7F7F5] p-3 text-[11px] text-[#5E5E5B]">
                <div className="flex items-start gap-2">
                  <Truck className="mt-0.5 h-4 w-4 shrink-0 text-[#111111]" />
                  <span>
                    <strong className="block text-[#111111]">
                      {language === 'en' ? 'Same-Day Addis Dispatch' : 'ፈጣን የአዲስ አበባ ማድረስ'}
                    </strong>
                    {language === 'en' ? 'Free on orders ETB 5,000+' : 'ከ5,000 ብር በላይ ነጻ'}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#111111]" />
                  <span>
                    <strong className="block text-[#111111]">
                      {language === 'en' ? '7-Day Size Exchange' : 'የ7 ቀን የልክ መቀየሪያ'}
                    </strong>
                    {language === 'en' ? 'Megenagna boutique & courier' : 'በመገናኛ ሱቅ ወይም በኩሪየር'}
                  </span>
                </div>
              </div>

              {/* PDP Information Tabs */}
              <div className="mt-5 flex border-b border-[#E6E6E2]">
                {(
                  [
                    { id: 'overview', label: language === 'en' ? 'Specs & Care' : 'ዝርዝር' },
                    { id: 'size-guide', label: language === 'en' ? 'Size & Fit' : 'መጠን እና ልክ' },
                    {
                      id: 'reviews',
                      label: `${language === 'en' ? 'Reviews' : 'አስተያየት'} (${product.reviewCount ?? 0})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDetailTab(tab.id)}
                    className={`flex-1 border-b-2 py-2.5 text-xs font-semibold transition-colors ${
                      detailTab === tab.id
                        ? 'border-[#111111] text-[#111111]'
                        : 'border-transparent text-[#666664] hover:text-[#111111]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {detailTab === 'overview' && (
                <div className="mt-3 space-y-2 text-xs leading-relaxed text-[#4A4A48]">
                  <p className="font-semibold text-[#111111]">{t.sizeGuidanceTitle}</p>
                  <p>{language === 'en' ? product.sizeGuidance : product.sizeGuidanceAm}</p>
                  {product.fabric && (
                    <p>
                      <strong className="text-[#111111]">
                        {language === 'en' ? 'Fabric:' : 'ጨርቅ:'}
                      </strong>{' '}
                      {product.fabric}
                    </p>
                  )}
                  {product.careInstructions && (
                    <p>
                      <strong className="text-[#111111]">
                        {language === 'en' ? 'Care:' : 'አጠባበቅ:'}
                      </strong>{' '}
                      {product.careInstructions}
                    </p>
                  )}
                  {product.measurements && <p>{product.measurements}</p>}
                  <p className="text-[#666664]">{t.photoHelp}</p>
                </div>
              )}

              {detailTab === 'size-guide' && (
                <div className="mt-3 space-y-4 text-xs">
                  {/* Interactive SHEIN-style Size Estimator */}
                  <div className="border border-[#E6E6E2] bg-[#F7F7F5] p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-semibold text-[#111111]">
                        {language === 'en' ? 'Quick Fit Recommendation' : 'የልክ አማካሪ'}
                      </span>
                      <span className="bg-[#111111] px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                        {language === 'en' ? `Suggested: ${recommendedSize}` : `የሚመከር: ${recommendedSize}`}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <label className="text-[11px] text-[#5E5E5B]">
                        Height (cm)
                        <input
                          type="number"
                          min={120}
                          max={215}
                          value={calcHeightCm}
                          onChange={(e) => setCalcHeightCm(e.target.value)}
                          className="mt-1 w-full border border-[#DCDCD7] bg-white px-2 py-1 text-xs font-semibold text-[#111111] tabular-nums"
                        />
                      </label>
                      <label className="text-[11px] text-[#5E5E5B]">
                        Weight (kg)
                        <input
                          type="number"
                          min={30}
                          max={150}
                          value={calcWeightKg}
                          onChange={(e) => setCalcWeightKg(e.target.value)}
                          className="mt-1 w-full border border-[#DCDCD7] bg-white px-2 py-1 text-xs font-semibold text-[#111111] tabular-nums"
                        />
                      </label>
                      <label className="text-[11px] text-[#5E5E5B]">
                        Fit
                        <select
                          value={calcFitPref}
                          onChange={(e) =>
                            setCalcFitPref(e.target.value as 'slim' | 'regular' | 'relaxed')
                          }
                          className="mt-1 w-full border border-[#DCDCD7] bg-white px-2 py-1 text-xs font-semibold text-[#111111]"
                        >
                          <option value="slim">Slim</option>
                          <option value="regular">Regular</option>
                          <option value="relaxed">Relaxed</option>
                        </select>
                      </label>
                    </div>
                  </div>

                  {/* Community Fit Bar + Unit Switch */}
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#111111]">
                      {language === 'en' ? 'Community Fit Scale' : 'የልክ ግምገማ'}
                    </span>
                    <div className="inline-flex border border-[#DCDCD7] bg-[#F7F7F5] p-0.5 text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => setSizeUnit('cm')}
                        className={`px-2 py-0.5 ${
                          sizeUnit === 'cm' ? 'bg-[#111111] text-white' : 'text-[#5E5E5B]'
                        }`}
                      >
                        CM
                      </button>
                      <button
                        type="button"
                        onClick={() => setSizeUnit('in')}
                        className={`px-2 py-0.5 ${
                          sizeUnit === 'in' ? 'bg-[#111111] text-white' : 'text-[#5E5E5B]'
                        }`}
                      >
                        IN
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex h-2 w-full overflow-hidden bg-[#EAEAE6]">
                      <div style={{ width: `${fitStats.smallPct}%` }} className="bg-[#C99D54]" />
                      <div style={{ width: `${fitStats.truePct}%` }} className="bg-[#111111]" />
                      <div style={{ width: `${fitStats.largePct}%` }} className="bg-[#C83228]" />
                    </div>
                    <div className="flex justify-between text-[10px] text-[#5E5E5B] tabular-nums">
                      <span>Small ({fitStats.smallPct}%)</span>
                      <span className="font-semibold text-[#111111]">
                        True to Size ({fitStats.truePct}%)
                      </span>
                      <span>Large ({fitStats.largePct}%)</span>
                    </div>
                  </div>

                  {product.category.toLowerCase().includes('shoe') ? (
                    <table className="w-full text-left text-[11px]">
                      <thead>
                        <tr className="border-b border-[#E6E6E2] text-[#666664]">
                          <th className="py-1.5">EU</th>
                          <th className="py-1.5">Foot ({sizeUnit})</th>
                          <th className="py-1.5">UK</th>
                          <th className="py-1.5">US</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0F0EC] tabular-nums">
                        {SIZE_GUIDE_CHARTS.shoes.map((row) => (
                          <tr key={row.eu}>
                            <td className="py-1.5 font-bold text-[#111111]">{row.eu}</td>
                            <td className="py-1.5">
                              {sizeUnit === 'cm' ? row.cm : convertCmTextToInches(row.cm)}
                            </td>
                            <td className="py-1.5">{row.uk}</td>
                            <td className="py-1.5">{row.usW}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <table className="w-full text-left text-[11px]">
                      <thead>
                        <tr className="border-b border-[#E6E6E2] text-[#666664]">
                          <th className="py-1.5">Size</th>
                          <th className="py-1.5">Chest ({sizeUnit})</th>
                          <th className="py-1.5">Waist ({sizeUnit})</th>
                          <th className="py-1.5">Length ({sizeUnit})</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0F0EC] tabular-nums">
                        {SIZE_GUIDE_CHARTS.apparel.map((row) => (
                          <tr key={row.size}>
                            <td className="py-1.5 font-bold text-[#111111]">{row.size}</td>
                            <td className="py-1.5">
                              {sizeUnit === 'cm' ? row.chestCm : convertCmTextToInches(row.chestCm)}
                            </td>
                            <td className="py-1.5">
                              {sizeUnit === 'cm' ? row.waistCm : convertCmTextToInches(row.waistCm)}
                            </td>
                            <td className="py-1.5">
                              {sizeUnit === 'cm'
                                ? row.lengthCm
                                : convertCmTextToInches(row.lengthCm)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {detailTab === 'reviews' && (
                <div className="mt-3 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-[#111111]">
                      {language === 'en' ? 'Verified Fit Reviews' : 'የደንበኞች አስተያየት'}
                    </p>
                    <div className="flex gap-1">
                      {(['all', 'runs-small', 'true-to-size', 'runs-large'] as const).map(
                        (tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => setReviewFilterFit(tag)}
                            className={`px-2 py-1 text-[10px] font-semibold ${
                              reviewFilterFit === tag
                                ? 'bg-[#111111] text-white'
                                : 'bg-[#F7F7F5] text-[#5E5E5B]'
                            }`}
                          >
                            {tag === 'all' ? 'All' : tag.replace(/-/g, ' ')}
                          </button>
                        ),
                      )}
                    </div>
                  </div>

                  {filteredProductReviews.length > 0 ? (
                    <ul className="space-y-2.5 border-b border-[#E6E6E2] pb-3">
                      {filteredProductReviews.slice(0, 4).map((rev) => (
                        <li key={rev.id} className="bg-[#F7F7F5] p-2.5">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-[#111111]">{rev.author}</span>
                            <span className="text-[11px] font-medium text-[#5E5E5B] tabular-nums">
                              ★ {rev.rating} · {rev.fit.replace(/-/g, ' ')}
                            </span>
                          </div>
                          <p className="mt-1 text-[#4A4A48]">{rev.comment}</p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="border-b border-[#E6E6E2] pb-2 text-[#666664]">
                      {language === 'en' ? 'No reviews in this filter yet.' : 'ገና አስተያየት የለም።'}
                    </p>
                  )}

                  <form onSubmit={handleReviewSubmit} className="space-y-2">
                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        value={reviewAuthor}
                        onChange={(e) => setReviewAuthor(e.target.value)}
                        placeholder={language === 'en' ? 'Your name' : 'ስም'}
                        className="border border-[#DCDCD7] bg-[#F7F7F5] px-2.5 py-1.5 text-[11px]"
                      />
                      <select
                        value={reviewRating}
                        onChange={(e) => setReviewRating(Number(e.target.value))}
                        className="border border-[#DCDCD7] bg-[#F7F7F5] px-2 py-1.5 text-[11px]"
                      >
                        <option value={5}>★★★★★ (5)</option>
                        <option value={4}>★★★★ (4)</option>
                        <option value={3}>★★★ (3)</option>
                      </select>
                      <select
                        value={reviewFit}
                        onChange={(e) => setReviewFit(e.target.value as ProductReview['fit'])}
                        className="border border-[#DCDCD7] bg-[#F7F7F5] px-2 py-1.5 text-[11px]"
                      >
                        <option value="true-to-size">True to size</option>
                        <option value="runs-small">Runs small</option>
                        <option value="runs-large">Runs large</option>
                      </select>
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder={
                          language === 'en'
                            ? 'Share fit or fabric feedback…'
                            : 'ስለ ልኩ ወይም ጨርቁ አስተያየት ይጻፉ…'
                        }
                        className="flex-1 border border-[#DCDCD7] bg-[#F7F7F5] px-2.5 py-1.5 text-[11px]"
                      />
                      <button
                        type="submit"
                        className="bg-[#111111] px-3.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#C83228]"
                      >
                        {language === 'en' ? 'Post' : 'ላክ'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Complete the Look */}
              {similarProducts.length > 0 && (
                <div className="mt-6 border-t border-[#E6E6E2] pt-4">
                  <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#5E5E5B]">
                    {language === 'en' ? 'Complete the Look' : 'ተመሳሳይ ዘይቤዎች'}
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {similarProducts.map((sim) => (
                      <button
                        key={`sim-${sim.id}`}
                        type="button"
                        onClick={() => onSelectSimilar(sim)}
                        className="flex items-center gap-2.5 border border-[#E6E6E2] bg-white p-2 text-left transition-colors hover:border-[#111111]"
                      >
                        <div className="h-12 w-10 shrink-0 overflow-hidden bg-[#F7F7F5]">
                          {sim.images?.[0] ? (
                            <img
                              src={sim.images[0]}
                              alt={sim.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center">
                              <Store className="h-4 w-4 text-[#8A8A86]" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-[#111111]">
                            {language === 'en' ? sim.name : sim.nameAm}
                          </p>
                          <p className="text-[11px] font-bold text-[#C83228] tabular-nums">
                            ETB {sim.price.toLocaleString('en-US')}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sticky Mobile Bottom Buy Bar */}
        <div className="sticky right-0 bottom-0 left-0 z-20 flex items-center gap-2 border-t border-[#E6E6E2] bg-white px-4 py-3 sm:hidden">
          {isOutOfStock ? (
            <WaitlistManager
              mode="variant-notify"
              compact
              product={product}
              selectedSize={selectedSize}
              selectedColor={selectedColor}
              selectedVariant={selectedVariant}
              language={language}
              isFavorite={isFavorite}
              onToggleFavorite={onToggleFavorite}
              onError={setDetailError}
            />
          ) : (
            <>
              <button
                type="button"
                onClick={() => onToggleFavorite(product.id)}
                aria-label="Toggle wishlist"
                className="flex h-11 w-11 shrink-0 items-center justify-center border border-[#DCDCD7] bg-white transition-transform active:scale-95"
              >
                <Heart
                  onAnimationEnd={() => setHeartPop(false)}
                  className={`h-4 w-4 transition-transform duration-200 ${
                    isFavorite ? 'fill-[#C83228] text-[#C83228]' : 'text-[#111111]'
                  } ${heartPop ? 'animate-heart-pop' : ''}`}
                />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (
                    onAddToCart(
                      product,
                      selectedSize,
                      selectedColor,
                      detailQty,
                      customFitNote,
                    )
                  ) {
                    onClose();
                    onOpenBagDrawer();
                  } else {
                    setDetailError(t.stockError);
                  }
                }}
                className="h-11 flex-1 border border-[#111111] bg-white text-xs font-semibold text-[#111111]"
              >
                {t.addToCart}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (
                    onAddToCart(
                      product,
                      selectedSize,
                      selectedColor,
                      detailQty,
                      customFitNote,
                    )
                  ) {
                    onClose();
                    onGoToCheckout();
                  } else {
                    setDetailError(t.stockError);
                  }
                }}
                className="h-11 flex-1 bg-[#111111] text-xs font-semibold text-white"
              >
                {t.buyNow}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Smooth Full-Screen Zoomable Photo Viewer */}
      {fullscreenPhase !== 'closed' && product.images && product.images.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={language === 'en' ? 'Full-screen product photo' : 'ሙሉ ስክሪን የምርት ፎቶ'}
          onClick={(e) => {
            e.stopPropagation();
            closeFullscreenPhoto();
          }}
          className={`fixed inset-0 z-[70] flex flex-col items-center justify-center transition-colors duration-300 ease-out ${
            backdropVisible ? 'bg-black/92 backdrop-blur-sm' : 'bg-black/0'
          } ${fullscreenPhase === 'closing' ? 'pointer-events-none' : ''}`}
        >
          {/* Top Fullscreen Toolbar */}
          <div
            onClick={(e) => e.stopPropagation()}
            className={`absolute top-0 right-0 left-0 z-20 flex items-center justify-between px-4 py-3 text-white transition-opacity duration-200 sm:px-6 ${
              backdropVisible ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <div className="min-w-0 pr-4">
              <p className="truncate text-xs font-semibold text-white/95 sm:text-sm">
                {language === 'en' ? product.name : product.nameAm}
              </p>
              <p className="text-[11px] text-white/65 tabular-nums">
                {selectedImageIndex + 1} / {product.images.length} ·{' '}
                {fsZoom > 1
                  ? language === 'en'
                    ? 'Drag to pan · Double-tap to reset'
                    : 'ለማንቀሳቀስ ይጎትቱ'
                  : language === 'en'
                    ? 'Double-tap or use + to zoom'
                    : 'ለማጉላት ሁለቴ ይንኩ'}
              </p>
            </div>
            <button
              type="button"
              onClick={closeFullscreenPhoto}
              aria-label={language === 'en' ? 'Close full-screen photo' : 'ዝጋ'}
              className="flex h-10 w-10 shrink-0 items-center justify-center border border-white/25 bg-black/60 text-white transition hover:border-white hover:bg-white/15"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Animated Shared-Bounds Stage */}
          <div
            ref={fsFrameRef}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={() => {
              if (fsZoom > 1) {
                setFsZoom(1);
                setFsOffset({ x: 0, y: 0 });
              } else {
                setFsZoom(2);
              }
            }}
            onWheel={(e) => {
              const delta = e.deltaY < 0 ? 0.25 : -0.25;
              setFsZoom((z) => {
                const next = Math.max(1, Math.min(4, Number((z + delta).toFixed(2))));
                if (next === 1) setFsOffset({ x: 0, y: 0 });
                return next;
              });
            }}
            onPointerDown={(e) => {
              if (fsZoom <= 1) return;
              setIsDraggingFs(true);
              fsDragStartRef.current = {
                x: e.clientX,
                y: e.clientY,
                origX: fsOffset.x,
                origY: fsOffset.y,
              };
            }}
            onPointerMove={(e) => {
              if (!isDraggingFs || !fsDragStartRef.current || fsZoom <= 1) return;
              const maxShift = (fsZoom - 1) * 260;
              const nx = Math.max(
                -maxShift,
                Math.min(maxShift, fsDragStartRef.current.origX + (e.clientX - fsDragStartRef.current.x)),
              );
              const ny = Math.max(
                -maxShift,
                Math.min(maxShift, fsDragStartRef.current.origY + (e.clientY - fsDragStartRef.current.y)),
              );
              setFsOffset({ x: nx, y: ny });
            }}
            onPointerUp={() => {
              setIsDraggingFs(false);
              fsDragStartRef.current = null;
            }}
            onPointerLeave={() => {
              setIsDraggingFs(false);
              fsDragStartRef.current = null;
            }}
            style={{
              transform: flipTransform,
              transition: flipTransitionEnabled
                ? 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease-out'
                : 'none',
              opacity: fullscreenPhase === 'closing' ? 0.85 : 1,
            }}
            className={`relative flex max-h-[80vh] max-w-[92vw] items-center justify-center overflow-hidden bg-black/40 will-change-transform select-none sm:max-h-[84vh] sm:max-w-[82vw] ${
              fsZoom > 1 ? 'cursor-grab touch-none active:cursor-grabbing' : 'cursor-zoom-in'
            }`}
          >
            <img
              src={product.images[selectedImageIndex] ?? product.images[0]}
              alt={language === 'en' ? product.name : product.nameAm}
              draggable={false}
              referrerPolicy="no-referrer"
              style={{
                transform: `translate3d(${fsOffset.x}px, ${fsOffset.y}px, 0) scale(${fsZoom})`,
              }}
              className={`max-h-[80vh] max-w-[92vw] object-contain sm:max-h-[84vh] sm:max-w-[82vw] ${
                isDraggingFs ? '' : 'transition-transform duration-200 ease-out'
              }`}
            />
          </div>

          {/* Left/Right Navigation Arrows */}
          {product.images.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setFsZoom(1);
                  setFsOffset({ x: 0, y: 0 });
                  setSelectedImageIndex((idx) =>
                    idx === 0 ? product.images!.length - 1 : idx - 1,
                  );
                }}
                aria-label="Previous photo"
                className={`absolute top-1/2 left-3 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/60 text-white transition hover:border-white hover:bg-black/85 sm:left-6 ${
                  backdropVisible ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setFsZoom(1);
                  setFsOffset({ x: 0, y: 0 });
                  setSelectedImageIndex((idx) =>
                    idx === product.images!.length - 1 ? 0 : idx + 1,
                  );
                }}
                aria-label="Next photo"
                className={`absolute top-1/2 right-3 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/60 text-white transition hover:border-white hover:bg-black/85 sm:right-6 ${
                  backdropVisible ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}

          {/* Bottom Fullscreen Zoom & Thumbnail Controls */}
          <div
            onClick={(e) => e.stopPropagation()}
            className={`absolute right-4 bottom-4 left-4 z-20 flex flex-col items-center gap-3 transition-opacity duration-200 ${
              backdropVisible ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {product.images.length > 1 && (
              <div className="flex max-w-full gap-2 overflow-x-auto px-2 py-1">
                {product.images.map((img, idx) => (
                  <button
                    key={`fs-thumb-${idx}`}
                    type="button"
                    onClick={() => {
                      setSelectedImageIndex(idx);
                      setFsZoom(1);
                      setFsOffset({ x: 0, y: 0 });
                    }}
                    className={`h-12 w-10 shrink-0 overflow-hidden border-2 transition ${
                      selectedImageIndex === idx
                        ? 'border-white opacity-100'
                        : 'border-white/25 opacity-55 hover:opacity-90'
                    }`}
                  >
                    <img
                      src={img}
                      alt={`View ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1 border border-white/25 bg-black/75 p-1 text-white backdrop-blur-md">
              <button
                type="button"
                onClick={() =>
                  setFsZoom((z) => {
                    const next = Math.max(1, Number((z - 0.5).toFixed(1)));
                    if (next === 1) setFsOffset({ x: 0, y: 0 });
                    return next;
                  })
                }
                aria-label="Zoom out full-screen"
                className="flex h-9 w-9 items-center justify-center hover:bg-white/15"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="min-w-[44px] text-center text-xs font-semibold tabular-nums">
                {fsZoom}×
              </span>
              <button
                type="button"
                onClick={() => setFsZoom((z) => Math.min(4, Number((z + 0.5).toFixed(1))))}
                aria-label="Zoom in full-screen"
                className="flex h-9 w-9 items-center justify-center hover:bg-white/15"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              {fsZoom > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setFsZoom(1);
                    setFsOffset({ x: 0, y: 0 });
                  }}
                  className="ml-1 border-l border-white/20 px-2.5 py-1 text-[11px] font-semibold text-white/90 hover:bg-white/15"
                >
                  {language === 'en' ? 'Reset' : 'መልስ'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
