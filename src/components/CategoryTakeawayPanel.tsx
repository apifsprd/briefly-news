import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowUpRightFromSquare,
  faChevronDown,
  faChevronUp,
  faCircleExclamation,
  faRotateRight,
} from '@fortawesome/free-solid-svg-icons';
import { useNews } from '../context/NewsContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { formatToTimezone } from '../utils/dateFormatter';

interface CategoryTakeawayPanelProps {
  categoryId: string;
  categoryName: string;
  compact?: boolean;
}

export const CategoryTakeawayPanel: React.FC<CategoryTakeawayPanelProps> = ({
  categoryId,
  categoryName,
  compact = false,
}) => {
  const {
    messages,
    timezone,
    activeSource,
    searchQuery,
    loading,
    getTakeawayStateForCategory,
    generateCategoryTakeaway,
    toggleTakeawayCollapsed,
    openCitationArticle,
  } = useNews();

  const isOnline = useOnlineStatus();

  const {
    takeaway: activeTakeaway,
    sampleCount: takeawaySampleCount,
    loading: takeawayLoading,
    error: takeawayError,
    collapsed: takeawayCollapsed,
  } = getTakeawayStateForCategory(categoryId);

  if (
    !categoryId ||
    loading ||
    searchQuery.trim() !== '' ||
    activeSource !== 'all' ||
    takeawaySampleCount === 0
  ) {
    return null;
  }

  const isDailyBrief = categoryId === 'all';
  const copy = messages.takeaway;
  const heading = isDailyBrief ? copy.dailyBriefHeading : copy.categoryHeading;
  const readyMeta = isDailyBrief
    ? copy.dailyBriefReadyMeta
    : copy.categoryReadyMeta(takeawaySampleCount);
  const ctaLabel = isDailyBrief
    ? copy.dailyBriefCta
    : copy.categoryCta(takeawaySampleCount);
  const loadingText = isDailyBrief
    ? copy.dailyBriefLoading
    : copy.categoryLoading(categoryName);

  const spacingClass = compact ? 'mb-4' : 'mb-6';

  // State 1: Loading skeleton
  if (takeawayLoading) {
    return (
      <div
        aria-busy="true"
        aria-label={`${heading} — ${categoryName}`}
        className={`${spacingClass} rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 p-4 sm:p-5`}
      >
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="space-y-1">
            <h4 className="font-serif text-base font-semibold text-zinc-900 dark:text-zinc-50">
              {heading}
            </h4>
            <p className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
              {loadingText}
            </p>
          </div>
          <FontAwesomeIcon
            icon={faRotateRight}
            className="text-xs animate-spin text-zinc-500 dark:text-zinc-400 shrink-0"
          />
        </div>
        <div className="space-y-2.5 animate-pulse pt-2 border-t border-zinc-200/70 dark:border-zinc-800/70">
          <div className="h-4 w-4/5 bg-zinc-200 dark:bg-zinc-800 rounded" />
          <div className="h-3.5 w-full bg-zinc-200/80 dark:bg-zinc-800/80 rounded" />
          <div className="h-3.5 w-11/12 bg-zinc-200/80 dark:bg-zinc-800/80 rounded" />
          <div className="h-3.5 w-3/4 bg-zinc-200/80 dark:bg-zinc-800/80 rounded" />
        </div>
      </div>
    );
  }

  // State 2: Error banner
  if (takeawayError && !activeTakeaway) {
    return (
      <div
        aria-label={`${heading} — ${categoryName}`}
        className={`${spacingClass} rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50/80 dark:bg-zinc-900/80 p-4 sm:p-5`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <FontAwesomeIcon
              icon={faCircleExclamation}
              className="text-sm text-zinc-700 dark:text-zinc-300 mt-1 shrink-0"
            />
            <div className="min-w-0">
              <h4 className="font-serif text-base font-semibold text-zinc-900 dark:text-zinc-50">
                {copy.errorTitle}
              </h4>
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
                {takeawayError}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!isOnline}
            onClick={() => void generateCategoryTakeaway(categoryId)}
            className="min-h-[44px] px-4 py-2 rounded-lg bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-950 text-xs sm:text-sm font-medium hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {copy.retryLabel}
          </button>
        </div>
      </div>
    );
  }

  // State 3: Valid cached or fresh takeaway with clickable source citations
  if (activeTakeaway) {
    const formattedTime = formatToTimezone(
      activeTakeaway.generatedAt,
      timezone,
      messages.common.dateUnavailable
    );

    return (
      <div
        aria-label={`${heading} — ${categoryName}`}
        className={`${spacingClass} rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/70 p-4 sm:p-5`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <h4 className="font-serif text-base font-semibold text-zinc-900 dark:text-zinc-50">
                {heading}
              </h4>
              {!compact && !isDailyBrief && (
                <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                  {categoryName}
                </span>
              )}
            </div>

            <p className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span>
                {activeTakeaway.articleCount} {copy.articlesUnit}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {copy.updatedPrefix} {formattedTime}
              </span>
              {activeTakeaway.cached && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{copy.cachedNote}</span>
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => toggleTakeawayCollapsed(categoryId)}
              aria-expanded={!takeawayCollapsed}
              className="min-h-[44px] px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <span>{takeawayCollapsed ? copy.showLabel : copy.hideLabel}</span>
              <FontAwesomeIcon
                icon={takeawayCollapsed ? faChevronDown : faChevronUp}
                className="text-[10px]"
              />
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {!takeawayCollapsed && (
            <motion.div
              key="takeaway-body"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="mt-4 pt-4 border-t border-zinc-200 dark:border-zinc-800"
            >
              {takeawayError && (
                <p className="text-xs text-zinc-700 dark:text-zinc-300 mb-3 flex items-center gap-2">
                  <FontAwesomeIcon
                    icon={faCircleExclamation}
                    className="text-xs shrink-0"
                  />
                  <span>{takeawayError}</span>
                </p>
              )}

              <p className="text-sm sm:text-base font-medium text-zinc-900 dark:text-zinc-100 leading-relaxed max-w-prose mb-3.5">
                {activeTakeaway.headlineSummary}
              </p>

              <ol className="space-y-3 max-w-prose">
                {activeTakeaway.bullets.map((bullet, idx) => (
                  <li
                    key={idx}
                    className="flex items-baseline gap-3 text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed"
                  >
                    <span className="font-mono tabular-nums text-xs text-zinc-400 dark:text-zinc-500 shrink-0">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p>{bullet.text}</p>
                      {bullet.citations.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {bullet.citations.map((citation, cIdx) => (
                            <button
                              key={`${citation.link}-${cIdx}`}
                              type="button"
                              onClick={() => openCitationArticle(citation)}
                              aria-label={copy.openCitationAria(
                                citation.sourceName,
                                citation.title
                              )}
                              title={citation.title}
                               className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-2 sm:px-2 sm:py-0.5 rounded-lg sm:rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs sm:text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-500 hover:text-zinc-950 dark:hover:text-white transition-colors max-w-full"
                             >
                               <span className="truncate max-w-[200px] sm:max-w-[180px]">
                                 {citation.sourceName}
                               </span>
                               <FontAwesomeIcon
                                 icon={faArrowUpRightFromSquare}
                                 className="text-[10px] sm:text-[9px] text-zinc-400 shrink-0"
                               />
                             </button>
                           ))}
                         </div>
                       )}
                     </div>
                   </li>
                 ))}
               </ol>
             </motion.div>
           )}
         </AnimatePresence>
       </div>
     );
   }

   // State 4: Zero-state on-demand trigger
   return (
     <div
       aria-label={`${heading} — ${categoryName}`}
       className={`${spacingClass} rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/50 ${
         compact ? 'px-4 py-3' : 'px-4 py-3.5 sm:px-5 sm:py-4'
       }`}
     >
       <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
         <div className="min-w-0">
           <div className="flex items-baseline gap-2.5 flex-wrap">
             <h4
               className={`font-serif font-semibold text-zinc-900 dark:text-zinc-50 ${
                 compact ? 'text-sm sm:text-base' : 'text-base'
               }`}
             >
               {heading}
             </h4>
             {!compact && !isDailyBrief && (
               <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                 {categoryName}
               </span>
             )}
           </div>
           <p className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5">
             {isOnline ? readyMeta : copy.offlineMeta}
           </p>
         </div>

         <button
           type="button"
           disabled={!isOnline}
           onClick={() => void generateCategoryTakeaway(categoryId)}
           className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-lg bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-950 text-xs sm:text-sm font-medium hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
         >
           {ctaLabel}
         </button>
       </div>
     </div>
   );
};
