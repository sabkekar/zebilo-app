import React, { useState } from 'react';
import { CheckCircle2, MessageSquarePlus, Star } from 'lucide-react';
import {
  toPersianDigits,
  validateProductReviewInput,
  type ProductReview,
  type ProductReviewSummary,
  type StarRatingBucket,
} from '../lib/storeLogic';

interface ProductReviewsSectionProps {
  productId: number;
  productName: string;
  reviews: ProductReview[];
  summary: ProductReviewSummary;
  isLoading: boolean;
  loadError?: string;
  onRetryLoad: () => void;
  onSubmitReview: (params: {
    rating: number;
    comment: string;
  }) => Promise<{ ok: boolean; message?: string }>;
}

const RATING_LABELS: Record<StarRatingBucket, string> = {
  5: 'عالی',
  4: 'خوب',
  3: 'معمولی',
  2: 'ضعیف',
  1: 'خیلی بد',
};

const STAR_ORDER: StarRatingBucket[] = [5, 4, 3, 2, 1];

export const ProductReviewsSection: React.FC<ProductReviewsSectionProps> = ({
  productId,
  productName,
  reviews,
  summary,
  isLoading,
  loadError,
  onRetryLoad,
  onSubmitReview,
}) => {
  const [composerOpen, setComposerOpen] = useState(false);
  const [selectedRating, setSelectedRating] = useState<number>(5);
  const [commentText, setCommentText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateProductReviewInput({
      rating: selectedRating,
      comment: commentText,
    });
    if (!check.ok) {
      setFeedback({ ok: false, text: check.message });
      return;
    }

    setIsSubmitting(true);
    setFeedback(null);
    try {
      const res = await onSubmitReview({
        rating: check.rating,
        comment: check.comment,
      });
      if (res.ok) {
        setCommentText('');
        setSelectedRating(5);
        setComposerOpen(false);
        setFeedback({
          ok: true,
          text: res.message || 'نظر و امتیاز شما با موفقیت ثبت شد.',
        });
      } else {
        setFeedback({
          ok: false,
          text: res.message || 'ثبت دیدگاه انجام نشد. لطفاً دوباره تلاش کنید.',
        });
      }
    } catch {
      setFeedback({
        ok: false,
        text: 'خطا در ارسال دیدگاه. لطفاً اتصال اینترنت خود را بررسی کنید.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      id="product-reviews-section"
      aria-label={`نظرات و امتیاز کاربران برای ${productName}`}
      className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-5"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
            نظرات و امتیاز کاربران
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            دیدگاه خریداران و تجربه مصرف {productName}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFeedback(null);
            setComposerOpen((open) => !open);
          }}
          aria-expanded={composerOpen}
          className="h-10 px-4 rounded-xl bg-[#0F7B33] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#0A5F26] transition whitespace-nowrap shrink-0"
        >
          <MessageSquarePlus className="w-4 h-4" />
          <span>{composerOpen ? 'بستن فرم نظر' : 'ثبت نظر و امتیاز'}</span>
        </button>
      </div>

      {/* Rating Summary + Distribution */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center bg-[#F7FBF8] rounded-2xl p-4">
        <div className="sm:col-span-4 flex flex-col items-center justify-center text-center gap-1.5 sm:border-l sm:border-slate-200/80 sm:pl-4">
          <div className="flex items-baseline gap-1 tabular-nums">
            <span className="text-3xl font-black text-slate-900">
              {toPersianDigits(summary.averageRating)}
            </span>
            <span className="text-xs font-semibold text-slate-500">از ۵</span>
          </div>

          <div
            className="flex items-center gap-0.5"
            aria-label={`میانگین امتیاز ${toPersianDigits(summary.averageRating)} از ۵`}
          >
            {[1, 2, 3, 4, 5].map((starNum) => {
              const filled = starNum <= Math.round(summary.averageRating);
              return (
                <Star
                  key={starNum}
                  className={`w-4 h-4 ${
                    filled ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                  }`}
                />
              );
            })}
          </div>

          <p className="text-xs text-slate-500 tabular-nums">
            بر اساس {toPersianDigits(summary.reviewCount)} نظر
          </p>
        </div>

        <div className="sm:col-span-8 space-y-1.5">
          {STAR_ORDER.map((starBucket) => {
            const count = summary.breakdown[starBucket] || 0;
            const totalForBar = Math.max(1, reviews.length);
            const pct = reviews.length > 0 ? Math.round((count / totalForBar) * 100) : 0;
            return (
              <div
                key={starBucket}
                className="flex items-center gap-2 text-xs text-slate-600 tabular-nums"
              >
                <span className="w-10 shrink-0 font-semibold text-right">
                  {toPersianDigits(starBucket)} ستاره
                </span>
                <div className="flex-1 h-2 rounded-full bg-slate-200/80 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-400 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-7 shrink-0 text-left text-[11px] text-slate-500">
                  {toPersianDigits(count)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Feedback Banner (after submission or validation) */}
      {feedback && (
        <div
          role={feedback.ok ? 'status' : 'alert'}
          className={`rounded-2xl px-3.5 py-2.5 text-xs font-semibold border ${
            feedback.ok
              ? 'bg-[#EFF7F1] text-[#0F7B33] border-[#CBE5D2]'
              : 'bg-rose-50 text-rose-700 border-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Review Composer Form */}
      {composerOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-[#FAFDFB] border border-[#D4EAD9] p-4 space-y-3.5"
        >
          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-slate-800">
              امتیاز شما به این محصول:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="انتخاب امتیاز از ۱ تا ۵ ستاره"
                className="inline-flex items-center gap-1"
              >
                {[1, 2, 3, 4, 5].map((starValue) => {
                  const active = starValue <= selectedRating;
                  return (
                    <button
                      key={starValue}
                      type="button"
                      onClick={() => setSelectedRating(starValue)}
                      aria-label={`امتیاز ${toPersianDigits(starValue)} ستاره (${RATING_LABELS[starValue as StarRatingBucket]})`}
                      aria-pressed={selectedRating === starValue}
                      className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center hover:border-amber-400 transition"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          active ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              <span className="text-xs font-bold text-[#0F7B33]">
                {toPersianDigits(selectedRating)} ستاره ·{' '}
                {RATING_LABELS[(Math.min(5, Math.max(1, selectedRating)) as StarRatingBucket)]}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={`review-comment-${productId}`}
              className="block text-xs font-bold text-slate-800"
            >
              متن دیدگاه شما
            </label>
            <textarea
              id={`review-comment-${productId}`}
              rows={3}
              maxLength={1000}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="تجربه خود درباره کیفیت، تازگی و بسته‌بندی این محصول را بنویسید..."
              className="w-full rounded-xl bg-white border border-slate-200 p-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F7B33]"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="h-10 px-4 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-10 px-5 rounded-xl bg-[#0F7B33] text-white text-xs font-bold hover:bg-[#0A5F26] disabled:opacity-60 transition"
            >
              {isSubmitting ? 'در حال ثبت دیدگاه...' : 'ثبت دیدگاه'}
            </button>
          </div>
        </form>
      )}

      {/* Reviews List */}
      {isLoading && reviews.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-500">
          در حال دریافت نظرات کاربران...
        </div>
      ) : loadError && reviews.length === 0 ? (
        <div className="py-6 text-center space-y-2">
          <p className="text-xs text-rose-600 font-semibold">{loadError}</p>
          <button
            type="button"
            onClick={onRetryLoad}
            className="px-4 py-2 rounded-xl bg-[#EFF7F1] text-[#0F7B33] text-xs font-bold"
          >
            تلاش مجدد
          </button>
        </div>
      ) : reviews.length === 0 ? (
        <div className="py-6 text-center space-y-1.5">
          <p className="text-sm font-bold text-slate-700">
            هنوز دیدگاهی برای این محصول ثبت نشده است.
          </p>
          <p className="text-xs text-slate-500">
            اولین نفری باشید که تجربه خرید و امتیاز خود را ثبت می‌کند.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {reviews.map((rev) => (
            <article key={String(rev.id)} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-slate-900">{rev.reviewerName}</span>
                  {rev.verified && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F7B33]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>خریدار محصول</span>
                    </span>
                  )}
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[11px] text-slate-500">{rev.createdAtLabel}</span>
                </div>

                <div
                  className="flex items-center gap-0.5 tabular-nums"
                  aria-label={`امتیاز ${toPersianDigits(rev.rating)} از ۵`}
                >
                  {[1, 2, 3, 4, 5].map((starNum) => (
                    <Star
                      key={starNum}
                      className={`w-3.5 h-3.5 ${
                        starNum <= rev.rating
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-300'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {rev.comment && (
                <p className="text-xs sm:text-sm text-slate-700 leading-6 whitespace-pre-line">
                  {rev.comment}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
