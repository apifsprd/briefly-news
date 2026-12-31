/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { NewsProvider, useNews } from './context/NewsContext';
import { Header } from './components/Header';
import { CategoryFilter } from './components/CategoryFilter';
import { NewsGrid } from './components/NewsGrid';
import { ReaderModal } from './components/ReaderModal';
import { ShareModal } from './components/ShareModal';
import { LibraryDrawer } from './components/LibraryDrawer';
import { Footer } from './components/Footer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { MobileBottomNav } from './components/MobileBottomNav';

const BrieflyLayout: React.FC = () => {
  const {
    selectedArticle,
    setSelectedArticle,
    shareTarget,
    openShareArticle,
    closeShare,
  } = useNews();
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  return (
    <div className="min-h-dvh flex flex-col bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-50 transition-colors">
      <Header
        mobileSearchOpen={mobileSearchOpen}
        onCloseMobileSearch={() => setMobileSearchOpen(false)}
      />
      <CategoryFilter />
      <NewsGrid />
      <Footer />
      <OfflineIndicator />
      <MobileBottomNav
        mobileSearchOpen={mobileSearchOpen}
        onToggleSearch={() => setMobileSearchOpen((prev) => !prev)}
        onCloseSearch={() => setMobileSearchOpen(false)}
      />
      <LibraryDrawer />
      <ReaderModal
        article={selectedArticle}
        onClose={() => setSelectedArticle(null)}
        onShare={openShareArticle}
      />
      <ShareModal target={shareTarget} onClose={closeShare} />
    </div>
  );
};

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <NewsProvider>
        <BrieflyLayout />
      </NewsProvider>
    </MotionConfig>
  );
}
