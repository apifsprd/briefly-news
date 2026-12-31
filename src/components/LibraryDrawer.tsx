import React, { useEffect, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBookmark,
  faEye,
  faEyeSlash,
  faRotateLeft,
  faThumbtack,
  faTrashCan,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { useNews } from '../context/NewsContext';
import { LibraryTab } from '../types/rss';
import { formatToTimezone } from '../utils/dateFormatter';

export const LibraryDrawer: React.FC = () => {
  const {
    messages,
    timezone,
    libraryOpen,
    libraryTab,
    setLibraryTab,
    closeLibrary,
    bookmarks,
    toggleBookmark,
    clearBookmarks,
    mutedPublishers,
    isPublisherMuted,
    toggleMutePublisher,
    availableSourcesInView,
    categories,
    isCategoryPinned,
    togglePinCategory,
    readHistoryCount,
    resetReadHistory,
    setSelectedArticle,
  } = useNews();

  useEffect(() => {
    if (!libraryOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeLibrary();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [libraryOpen, closeLibrary]);

  const activePublisherNames = useMemo(() => {
    const names = new Set<string>();
    for (const src of availableSourcesInView) {
      names.add(src.name);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [availableSourcesInView]);

  const tabs: Array<{ id: LibraryTab; label: string; count?: number }> = [
    {
      id: 'saved',
      label: messages.library.tabSaved,
      count: bookmarks.length,
    },
    {
      id: 'muted',
      label: messages.library.tabMuted,
      count: mutedPublishers.length,
    },
    {
      id: 'pinned',
      label: messages.library.tabPinned,
    },
  ];

  return (
    <AnimatePresence>
      {libraryOpen && (
        <motion.div
          key="library-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={closeLibrary}
          role="dialog"
          aria-modal="true"
          aria-labelledby="library-drawer-title"
          className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm"
        >
          <motion.div
            key="library-panel"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 360 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-dvh bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border-l border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-5 pt-safe pb-4 pt-4 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
              <div className="flex items-center gap-2.5">
                <FontAwesomeIcon
                  icon={faBookmark}
                  className="text-sm text-zinc-700 dark:text-zinc-300"
                />
                <h2
                  id="library-drawer-title"
                  className="font-serif text-lg font-bold text-zinc-900 dark:text-zinc-50"
                >
                  {messages.library.title}
                </h2>
              </div>

              <button
                type="button"
                onClick={closeLibrary}
                aria-label={messages.library.closeAria}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
              >
                <FontAwesomeIcon icon={faXmark} className="text-base" />
              </button>
            </div>

            {/* Tabs */}
            <div
              role="tablist"
              className="flex items-center gap-1 px-4 pt-3 pb-2 border-b border-zinc-200 dark:border-zinc-800 shrink-0 overflow-x-auto no-scrollbar"
            >
              {tabs.map((tab) => {
                const active = libraryTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setLibraryTab(tab.id)}
                    className={`min-h-[44px] sm:min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {typeof tab.count === 'number' && tab.count > 0 && (
                      <span
                        className={`font-mono text-[10px] px-1.5 py-0.5 rounded-full ${
                          active
                            ? 'bg-white/20 text-white dark:bg-zinc-900/20 dark:text-zinc-950'
                            : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              {libraryTab === 'saved' && (
                <div className="space-y-4">
                  {bookmarks.length === 0 ? (
                    <div className="py-12 text-center space-y-2">
                      <FontAwesomeIcon
                        icon={faBookmark}
                        className="text-2xl text-zinc-300 dark:text-zinc-700 mb-2"
                      />
                      <h3 className="font-serif text-base font-semibold text-zinc-900 dark:text-zinc-100">
                        {messages.library.savedEmptyTitle}
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mx-auto leading-relaxed">
                        {messages.library.savedEmptyBody}
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={clearBookmarks}
                          className="min-h-[44px] sm:min-h-0 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 inline-flex items-center gap-1.5 py-1 px-2.5 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors"
                        >
                          <FontAwesomeIcon
                            icon={faTrashCan}
                            className="text-[11px]"
                          />
                          <span>{messages.library.clearBookmarks}</span>
                        </button>
                      </div>

                      <div className="divide-y divide-zinc-200 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                        {bookmarks.map((article) => (
                          <div
                            key={article.id + article.link}
                            className="p-3.5 bg-zinc-50/50 dark:bg-zinc-900/40 hover:bg-zinc-100/70 dark:hover:bg-zinc-900 transition-colors flex items-start justify-between gap-3"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                closeLibrary();
                                setSelectedArticle(article);
                              }}
                              className="text-left min-w-0 flex-1"
                            >
                              <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 mb-1 flex-wrap">
                                <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                                  {article.sourceName}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  {formatToTimezone(
                                    article.pubDate,
                                    timezone,
                                    messages.common.dateUnavailable
                                  )}
                                </span>
                              </div>
                              <p className="font-serif text-sm font-semibold text-zinc-900 dark:text-zinc-50 leading-snug line-clamp-2">
                                {article.title}
                              </p>
                            </button>

                            <button
                              type="button"
                              onClick={() => toggleBookmark(article)}
                              aria-label={messages.common.removeBookmark}
                              title={messages.common.removeBookmark}
                              className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] -mr-1.5 sm:mr-0 flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 shrink-0"
                            >
                              <FontAwesomeIcon
                                icon={faTrashCan}
                                className="text-xs"
                              />
                            </button>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              {libraryTab === 'muted' && (
                <div className="space-y-5">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    {messages.library.mutedIntro}
                  </p>

                  <div className="space-y-2">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      {messages.library.mutedPublishersHeading}
                    </h3>
                    {mutedPublishers.length === 0 ? (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 py-3 px-3.5 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800">
                        {messages.library.mutedEmpty}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {mutedPublishers.map((name) => (
                          <div
                            key={name}
                            className="flex items-center justify-between gap-2 px-3.5 py-2 sm:py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70"
                          >
                            <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200 truncate">
                              {name}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleMutePublisher(name)}
                              className="min-h-[44px] sm:min-h-[34px] px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 shrink-0"
                            >
                              <FontAwesomeIcon
                                icon={faEye}
                                className="text-[11px]"
                              />
                              <span>{messages.library.unmute}</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {activePublisherNames.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        {messages.library.activePublishersHeading}
                      </h3>
                      <div className="space-y-1.5">
                        {activePublisherNames.map((name) => {
                          const muted = isPublisherMuted(name);
                          return (
                            <div
                              key={name}
                              className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80"
                            >
                              <span
                                className={`text-sm truncate ${
                                  muted
                                    ? 'line-through text-zinc-400 dark:text-zinc-500'
                                    : 'text-zinc-800 dark:text-zinc-200'
                                }`}
                              >
                                {name}
                              </span>
                              <button
                                type="button"
                                onClick={() => toggleMutePublisher(name)}
                                className={`min-h-[44px] sm:min-h-[34px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                                  muted
                                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                                    : 'border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                                }`}
                              >
                                <FontAwesomeIcon
                                  icon={muted ? faEye : faEyeSlash}
                                  className="text-[11px]"
                                />
                                <span>
                                  {muted
                                    ? messages.library.unmute
                                    : messages.library.mute}
                                </span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {libraryTab === 'pinned' && (
                <div className="space-y-6">
                  <div className="space-y-3">
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      {messages.library.pinnedIntro}
                    </p>

                    <div className="space-y-1.5">
                      {categories.map((cat) => {
                        const pinned = isCategoryPinned(cat.id);
                        return (
                          <div
                            key={cat.id}
                            className="flex items-center justify-between gap-2 px-3.5 py-2 sm:py-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80"
                          >
                            <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200 truncate">
                              {cat.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => togglePinCategory(cat.id)}
                              className={`min-h-[44px] sm:min-h-[34px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                                pinned
                                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                                  : 'border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                              }`}
                            >
                              <FontAwesomeIcon
                                icon={faThumbtack}
                                className="text-[11px]"
                              />
                              <span>
                                {pinned
                                  ? messages.library.unpin
                                  : messages.library.pin}
                              </span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Read History Reset */}
                  <div className="pt-5 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      {messages.library.readHistoryHeading}
                    </h3>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
                      {messages.library.readHistoryCount(readHistoryCount)}
                    </p>
                    <button
                      type="button"
                      disabled={readHistoryCount === 0}
                      onClick={resetReadHistory}
                      className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 inline-flex items-center gap-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <FontAwesomeIcon
                        icon={faRotateLeft}
                        className="text-[11px]"
                      />
                      <span>{messages.library.resetReadHistory}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
