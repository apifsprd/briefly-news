import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBars,
  faBookmark,
  faDownload,
  faHouse,
  faMoon,
  faRotateRight,
  faSearch,
  faShareNodes,
  faSun,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { useNews } from '../context/NewsContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { IOSInstallModal } from './PWAInstallButton';

interface MobileBottomNavProps {
  mobileSearchOpen: boolean;
  onToggleSearch: () => void;
  onCloseSearch: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  mobileSearchOpen,
  onToggleSearch,
  onCloseSearch,
}) => {
  const {
    messages,
    activeCategory,
    setActiveCategory,
    setActiveSource,
    searchQuery,
    libraryOpen,
    openLibrary,
    closeLibrary,
    bookmarks,
    theme,
    toggleTheme,
    refreshCurrentView,
    isRefreshing,
    openShareSite,
  } = useNews();

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [menuOpen, setMenuOpen] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const isHomeActive =
    activeCategory === 'all' &&
    !mobileSearchOpen &&
    !libraryOpen &&
    !menuOpen &&
    searchQuery.trim() === '';

  const isSearchActive = mobileSearchOpen || searchQuery.trim() !== '';
  const showInstallOption = !isInstalled && (isInstallable || isIOS);

  const handleHomeClick = () => {
    setMenuOpen(false);
    closeLibrary();
    onCloseSearch();
    setActiveCategory('all');
    setActiveSource('all');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSearchClick = () => {
    setMenuOpen(false);
    closeLibrary();
    onToggleSearch();
  };

  const handleLibraryClick = () => {
    setMenuOpen(false);
    onCloseSearch();
    openLibrary('saved');
  };

  const handleMenuClick = () => {
    closeLibrary();
    setMenuOpen((prev) => !prev);
  };

  const tabBaseClass =
    'relative min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100';

  return (
    <>
      <nav
        aria-label={messages.mobileNav.navAria}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-4 h-16 max-w-lg mx-auto px-2 items-center">
          <button
            type="button"
            onClick={handleHomeClick}
            aria-current={isHomeActive ? 'page' : undefined}
            className={`${tabBaseClass} ${
              isHomeActive
                ? 'text-zinc-950 dark:text-zinc-50 font-semibold'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <FontAwesomeIcon icon={faHouse} className="text-base" />
            <span>{messages.mobileNav.home}</span>
          </button>

          <button
            type="button"
            onClick={handleSearchClick}
            aria-expanded={mobileSearchOpen}
            className={`${tabBaseClass} ${
              isSearchActive
                ? 'text-zinc-950 dark:text-zinc-50 font-semibold'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <FontAwesomeIcon icon={faSearch} className="text-base" />
            <span>{messages.mobileNav.search}</span>
          </button>

          <button
            type="button"
            onClick={handleLibraryClick}
            aria-expanded={libraryOpen}
            className={`${tabBaseClass} ${
              libraryOpen
                ? 'text-zinc-950 dark:text-zinc-50 font-semibold'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <span className="relative inline-flex items-center justify-center">
              <FontAwesomeIcon icon={faBookmark} className="text-base" />
              {bookmarks.length > 0 && (
                <span className="absolute -top-1.5 -right-3 min-w-[16px] h-4 px-1 inline-flex items-center justify-center rounded-full bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 font-mono text-[9px] font-semibold leading-none">
                  {bookmarks.length > 99 ? '99+' : bookmarks.length}
                </span>
              )}
            </span>
            <span>{messages.mobileNav.library}</span>
          </button>

          <button
            type="button"
            onClick={handleMenuClick}
            aria-expanded={menuOpen}
            className={`${tabBaseClass} ${
              menuOpen
                ? 'text-zinc-950 dark:text-zinc-50 font-semibold'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <FontAwesomeIcon icon={faBars} className="text-base" />
            <span>{messages.mobileNav.menu}</span>
          </button>
        </div>
      </nav>

      {/* Compact Mobile Menu Bottom Sheet */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            key="mobile-menu-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setMenuOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-menu-title"
            className="md:hidden fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-sm"
          >
            <motion.div
              key="mobile-menu-sheet"
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 40 }}
              transition={{ type: 'spring', damping: 28, stiffness: 330 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-h-[85dvh] overflow-y-auto overscroll-contain bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 rounded-t-2xl border-t border-zinc-200 dark:border-zinc-800 shadow-2xl px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
            >
              <div
                aria-hidden="true"
                className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto mb-3"
              />

              <div className="flex items-center justify-between gap-3 pb-3 mb-3 border-b border-zinc-200 dark:border-zinc-800">
                <h2
                  id="mobile-menu-title"
                  className="font-serif text-lg font-bold text-zinc-900 dark:text-zinc-50"
                >
                  {messages.mobileNav.menuTitle}
                </h2>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  aria-label={messages.mobileNav.closeMenuAria}
                  className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  <FontAwesomeIcon icon={faXmark} className="text-base" />
                </button>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={isRefreshing}
                  onClick={() => {
                    setMenuOpen(false);
                    void refreshCurrentView();
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between gap-3 text-sm font-medium text-zinc-900 dark:text-zinc-100 transition-colors disabled:opacity-50"
                >
                  <span className="inline-flex items-center gap-3">
                    <FontAwesomeIcon
                      icon={faRotateRight}
                      className={`text-sm text-zinc-600 dark:text-zinc-400 ${
                        isRefreshing ? 'animate-spin' : ''
                      }`}
                    />
                    <span>{messages.mobileNav.refreshHeadlines}</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    openShareSite();
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between gap-3 text-sm font-medium text-zinc-900 dark:text-zinc-100 transition-colors"
                >
                  <span className="inline-flex items-center gap-3">
                    <FontAwesomeIcon
                      icon={faShareNodes}
                      className="text-sm text-zinc-600 dark:text-zinc-400"
                    />
                    <span>{messages.mobileNav.shareSite}</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={toggleTheme}
                  className="w-full min-h-[48px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between gap-3 text-sm font-medium text-zinc-900 dark:text-zinc-100 transition-colors"
                >
                  <span className="inline-flex items-center gap-3">
                    <FontAwesomeIcon
                      icon={theme === 'dark' ? faSun : faMoon}
                      className="text-sm text-zinc-600 dark:text-zinc-400"
                    />
                    <span>{messages.mobileNav.themeLabel}</span>
                  </span>
                  <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                    {theme === 'dark'
                      ? messages.mobileNav.darkMode
                      : messages.mobileNav.lightMode}
                  </span>
                </button>

                {showInstallOption && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      if (isInstallable) {
                        void install();
                      } else if (isIOS) {
                        setShowIOSGuide(true);
                      }
                    }}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-zinc-900 dark:bg-zinc-50 text-white dark:text-zinc-950 hover:opacity-90 flex items-center justify-between gap-3 text-sm font-semibold transition-opacity"
                  >
                    <span className="inline-flex items-center gap-3">
                      <FontAwesomeIcon icon={faDownload} className="text-sm" />
                      <span>{messages.mobileNav.installApp}</span>
                    </span>
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <IOSInstallModal
        open={showIOSGuide}
        onClose={() => setShowIOSGuide(false)}
      />
    </>
  );
};
