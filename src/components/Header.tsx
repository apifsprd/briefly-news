import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBookmark,
  faMoon,
  faNewspaper,
  faRotateRight,
  faSearch,
  faShareNodes,
  faSun,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { useNews } from '../context/NewsContext';
import { PWAInstallButton } from './PWAInstallButton';
import { RegionSwitcher } from './RegionSwitcher';
import { TimezoneSelector } from './TimezoneSelector';

interface HeaderProps {
  mobileSearchOpen: boolean;
  onCloseMobileSearch: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  mobileSearchOpen,
  onCloseMobileSearch,
}) => {
  const {
    messages,
    searchQuery,
    setSearchQuery,
    theme,
    toggleTheme,
    refreshCurrentView,
    isRefreshing,
    setActiveCategory,
    openShareSite,
    openLibrary,
    bookmarks,
  } = useNews();

  return (
    <header className="sticky top-0 z-30 pt-safe border-b border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => {
            setActiveCategory('all');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="inline-flex items-center gap-2 sm:gap-2.5 text-zinc-900 dark:text-zinc-50 whitespace-nowrap shrink-0 min-h-[44px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 rounded-lg"
          aria-label={messages.header.homeAria}
        >
          <FontAwesomeIcon
            icon={faNewspaper}
            className="text-base sm:text-lg"
          />
          <span className="font-serif text-xl sm:text-2xl font-bold tracking-tight">
            Briefly
          </span>
        </button>

        {/* Zone 2: Desktop headline search */}
        <div className="hidden md:flex flex-1 max-w-md items-center relative">
          <FontAwesomeIcon
            icon={faSearch}
            className="absolute left-3.5 text-xs text-zinc-400 dark:text-zinc-500 pointer-events-none"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={messages.header.searchPlaceholder}
            aria-label={messages.header.searchAria}
            className="w-full h-10 pl-9 pr-9 text-sm bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={messages.header.clearSearch}
              className="absolute right-2 p-1.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
            >
              <FontAwesomeIcon icon={faXmark} className="text-xs" />
            </button>
          )}
        </div>

        {/* Zone 3: Utility controls (mobile shows Region, Timezone & Theme; desktop unchanged) */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="flex md:hidden items-center gap-1.5 shrink-0">
            <RegionSwitcher />
            <TimezoneSelector />
          </div>

          <div className="hidden md:inline-flex items-center gap-2">
            <PWAInstallButton />

            {/* Unified Library Drawer Trigger (Saved, Muted, Pinned, Read History) */}
            <button
              type="button"
              onClick={() => openLibrary('saved')}
              aria-label={messages.header.libraryAria}
              title={messages.header.libraryAria}
              className="relative min-h-[44px] min-w-[44px] sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-lg text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 transition-colors text-xs font-medium whitespace-nowrap shrink-0"
            >
              <FontAwesomeIcon icon={faBookmark} className="text-xs" />
              <span className="hidden sm:inline">
                {messages.header.libraryLabel}
              </span>
              {bookmarks.length > 0 && (
                <span className="font-mono text-[10px] leading-none px-1.5 py-0.5 rounded-full bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950">
                  {bookmarks.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => void refreshCurrentView()}
              disabled={isRefreshing}
              aria-label={messages.header.refreshAria}
              title={messages.header.refreshAria}
              className="min-h-[44px] min-w-[44px] sm:px-3 inline-flex items-center justify-center gap-2 rounded-lg text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 border border-transparent hover:border-zinc-200 dark:hover:border-zinc-800 transition-colors text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <FontAwesomeIcon
                icon={faRotateRight}
                className={`text-sm ${isRefreshing ? 'animate-spin' : ''}`}
              />
              <span className="hidden lg:inline">{messages.common.refresh}</span>
            </button>

            <button
              type="button"
              onClick={openShareSite}
              aria-label={messages.header.shareSiteAria}
              title={messages.header.shareSiteAria}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 transition-colors"
            >
              <FontAwesomeIcon icon={faShareNodes} className="text-sm" />
            </button>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === 'dark'
                ? messages.header.switchToLight
                : messages.header.switchToDark
            }
            title={
              theme === 'dark'
                ? messages.header.switchToLight
                : messages.header.switchToDark
            }
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 transition-colors"
          >
            <FontAwesomeIcon
              icon={theme === 'dark' ? faSun : faMoon}
              className="text-sm"
            />
          </button>
        </div>
      </div>

      {/* Collapsible Sticky Mobile Search Input (triggered from Mobile Bottom Nav) */}
      {mobileSearchOpen && (
        <div className="md:hidden border-t border-zinc-200 dark:border-zinc-800 px-4 py-2.5 bg-white dark:bg-zinc-950">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 flex items-center min-w-0">
              <FontAwesomeIcon
                icon={faSearch}
                className="absolute left-3.5 text-xs text-zinc-400 dark:text-zinc-500 pointer-events-none"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={messages.header.searchPlaceholder}
                autoFocus
                aria-label={messages.header.searchAria}
                className="w-full h-11 pl-9 pr-11 text-base bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={messages.header.clearSearch}
                  className="absolute right-0 min-h-[44px] min-w-[44px] flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  <FontAwesomeIcon icon={faXmark} className="text-sm" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onCloseMobileSearch}
              aria-label={messages.header.closeSearch}
              className="min-h-[44px] px-3 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 shrink-0 transition-colors"
            >
              {messages.common.close}
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
