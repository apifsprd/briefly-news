import React from 'react';
import { useNews } from '../context/NewsContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const { messages } = useNews();
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 px-3.5 py-2 text-xs font-medium shadow-lg"
    >
      <span className="h-2 w-2 rounded-full bg-amber-400 dark:bg-amber-600 animate-pulse" />
      <span>{messages.offline.indicator}</span>
    </div>
  );
};
