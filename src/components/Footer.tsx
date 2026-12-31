import React from 'react';
import { useNews } from '../context/NewsContext';

export const Footer: React.FC = () => {
  const { messages, categories, sources } = useNews();

  return (
    <footer className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
        <p className="font-medium text-zinc-700 dark:text-zinc-300 text-center sm:text-left">
          {messages.footer.tagline}
        </p>
        <p className="font-mono tabular-nums">
          {messages.footer.stats(categories.length, sources.length)}
        </p>
      </div>
    </footer>
  );
};
