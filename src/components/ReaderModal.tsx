import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowUpRightFromSquare,
  faBookmark,
  faChevronDown,
  faChevronUp,
  faCircleInfo,
  faClock,
  faShareNodes,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { ArticleItem } from '../types/rss';
import { useNews } from '../context/NewsContext';
import {
  formatAllTimezones,
  formatToTimezone,
  TIMEZONE_MAP,
  TIMEZONE_ORDER,
} from '../utils/dateFormatter';
import { ArticleImage } from './ArticleImage';

interface ReaderModalProps {
  article: ArticleItem | null;
  onClose: () => void;
  onShare: (article: ArticleItem) => void;
}

export const ReaderModal: React.FC<ReaderModalProps> = ({
  article,
  onClose,
  onShare,
}) => {
  const { messages, timezone, isBookmarked, toggleBookmark } = useNews();
  const [showAllTz, setShowAllTz] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const allTimezones = article
    ? formatAllTimezones(article.pubDate, messages.common.dateUnavailable)
    : null;

  useEffect(() => {
    setShowAllTz(false);
  }, [article?.id]);

  useEffect(() => {
    if (!article) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 30);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [article, onClose]);

  const bodyParagraphs =
    article?.paragraphs && article.paragraphs.length > 0
      ? article.paragraphs
      : article?.description
      ? [article.description]
      : [];

  const totalBodyChars = bodyParagraphs.reduce((sum, p) => sum + p.length, 0);
  const isShortExcerpt = bodyParagraphs.length <= 1 && totalBodyChars < 280;
  const saved = article ? isBookmarked(article) : false;

  return (
    <AnimatePresence>
      {article && (
        <motion.div
          key="reader-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="reader-modal-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm"
        >
          <motion.div
            key="reader-sheet"
            initial={{ opacity: 0, y: 48 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 48 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90dvh] sm:max-h-[82vh] flex flex-col overflow-hidden bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 rounded-t-2xl sm:rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800"
          >
            {/* Sticky Header */}
            <div className="shrink-0 px-5 pt-3 sm:px-7 sm:pt-6 pb-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              {/* Mobile drag affordance */}
              <div
                aria-hidden="true"
                className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto mb-3 sm:hidden"
              />

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 min-w-0 flex-wrap">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {article.sourceName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{article.categoryName}</span>
                </div>

                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={onClose}
                  aria-label={messages.reader.closeAria}
                  className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
                >
                  <FontAwesomeIcon icon={faXmark} className="text-base" />
                </button>
              </div>
            </div>

            {/* Scrollable Article Body */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-7 sm:py-5">
              <h2
                id="reader-modal-title"
                className="font-serif text-xl sm:text-2xl font-bold leading-snug text-zinc-900 dark:text-zinc-50 [text-wrap:balance] mb-3"
              >
                {article.title}
              </h2>

              {/* Compact 1-line timestamp with optional expandable 4-timezone view */}
              <div className="mb-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                  <div className="flex items-center gap-1.5 font-mono tabular-nums">
                    <FontAwesomeIcon icon={faClock} className="text-[11px]" />
                    <span>
                      {messages.reader.publishedPrefix}{' '}
                      {formatToTimezone(
                        article.pubDate,
                        timezone,
                        messages.common.dateUnavailable
                      )}
                    </span>
                  </div>

                  {allTimezones && (
                    <button
                      type="button"
                      onClick={() => setShowAllTz((prev) => !prev)}
                      aria-expanded={showAllTz}
                      className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 text-xs sm:text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 transition-colors py-1"
                    >
                      <span>
                        {showAllTz
                          ? messages.reader.hideAllTimezones
                          : messages.reader.showAllTimezones}
                      </span>
                      <FontAwesomeIcon
                        icon={showAllTz ? faChevronUp : faChevronDown}
                        className="text-[9px]"
                      />
                    </button>
                  )}
                </div>

                <AnimatePresence initial={false}>
                  {showAllTz && allTimezones && (
                    <motion.div
                      key="tz-grid"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.16 }}
                      className="overflow-hidden"
                    >
                      <div
                        aria-label={messages.reader.allTimezonesAria}
                        className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60"
                      >
                        {TIMEZONE_ORDER.map((tzCode) => {
                          const meta = TIMEZONE_MAP[tzCode];
                          const isActive = timezone === tzCode;
                          return (
                            <div
                              key={tzCode}
                              className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11px] ${
                                isActive
                                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 font-semibold'
                                  : 'text-zinc-600 dark:text-zinc-400'
                              }`}
                            >
                              <span
                                className="truncate"
                                title={`${meta.label} (${meta.offsetLabel})`}
                              >
                                {meta.label}
                              </span>
                              <time
                                dateTime={article.pubDate}
                                className="font-mono tabular-nums shrink-0"
                              >
                                {allTimezones[tzCode]}
                              </time>
                            </div>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <ArticleImage
                src={article.imageUrl}
                alt={article.title}
                className="aspect-[16/9] max-h-64 w-full rounded-xl mb-5"
              />

              <div className="space-y-3.5 text-sm sm:text-base leading-relaxed text-zinc-700 dark:text-zinc-300 mb-4 max-w-prose">
                {bodyParagraphs.map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>

              {isShortExcerpt && (
                <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60 px-3.5 py-3 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  <FontAwesomeIcon
                    icon={faCircleInfo}
                    className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 shrink-0"
                  />
                  <span>{messages.reader.shortExcerptNote}</span>
                </div>
              )}
            </div>

            {/* Sticky Bottom Action Bar */}
            <div className="shrink-0 px-5 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-7 sm:py-5 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <a
                  href={article.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 bg-zinc-900 dark:bg-zinc-50 text-white dark:text-zinc-950 font-semibold py-3 px-4 sm:px-5 rounded-xl hover:opacity-90 transition-opacity text-sm min-w-0"
                >
                  <span className="truncate">
                    {messages.reader.readFullAt(article.sourceName)}
                  </span>
                  <FontAwesomeIcon
                    icon={faArrowUpRightFromSquare}
                    className="text-xs shrink-0"
                  />
                </a>

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => toggleBookmark(article)}
                    aria-pressed={saved}
                    className={`flex-1 sm:flex-none min-w-0 min-h-[48px] inline-flex items-center justify-center gap-2 py-3 px-3 sm:px-4 rounded-xl border text-sm font-semibold transition-colors whitespace-nowrap ${
                      saved
                        ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <FontAwesomeIcon icon={faBookmark} className="text-xs shrink-0" />
                    <span className="truncate">
                      {saved
                        ? messages.common.bookmarked
                        : messages.common.bookmark}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onShare(article)}
                    className="flex-1 sm:flex-none min-w-0 min-h-[48px] inline-flex items-center justify-center gap-2 py-3 px-3 sm:px-4 rounded-xl border border-zinc-200 dark:border-zinc-800 font-semibold text-sm text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap"
                  >
                    <FontAwesomeIcon icon={faShareNodes} className="text-xs shrink-0" />
                    <span className="truncate">{messages.common.share}</span>
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
