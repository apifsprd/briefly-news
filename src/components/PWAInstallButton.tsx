import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faDownload, faXmark } from '@fortawesome/free-solid-svg-icons';
import { useNews } from '../context/NewsContext';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface IOSInstallModalProps {
  open: boolean;
  onClose: () => void;
}

export const IOSInstallModal: React.FC<IOSInstallModalProps> = ({
  open,
  onClose,
}) => {
  const { messages } = useNews();

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ios-install-title"
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-sm max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-2xl sm:rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 shadow-2xl text-zinc-900 dark:text-zinc-100"
      >
        <div
          aria-hidden="true"
          className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto mb-4 sm:hidden"
        />
        <div className="flex items-center justify-between gap-3 mb-3">
          <h3
            id="ios-install-title"
            className="font-serif text-lg font-bold text-zinc-900 dark:text-zinc-50"
          >
            {messages.pwa.iosModalTitle}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={messages.pwa.closeInstructionsAria}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <FontAwesomeIcon icon={faXmark} className="text-base" />
          </button>
        </div>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          {messages.pwa.iosStep1Prefix}
          <strong className="text-zinc-900 dark:text-zinc-100">
            {messages.pwa.iosStep1Highlight}
          </strong>
          {messages.pwa.iosStep1Suffix}
          <br />
          {messages.pwa.iosStep2Prefix}
          <strong className="text-zinc-900 dark:text-zinc-100">
            {messages.pwa.iosStep2Highlight}
          </strong>
          .
        </p>
        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full min-h-[44px] rounded-xl bg-zinc-900 dark:bg-zinc-50 text-white dark:text-zinc-950 text-sm font-semibold hover:opacity-90 transition-opacity"
        >
          {messages.common.gotIt}
        </button>
      </div>
    </div>,
    document.body
  );
};

export const PWAInstallButton: React.FC = () => {
  const { messages } = useNews();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        aria-label={messages.pwa.installAria}
        title={messages.pwa.installAria}
        className="min-h-[44px] min-w-[44px] sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-50 text-white dark:text-zinc-950 hover:opacity-90 transition-opacity text-xs font-semibold whitespace-nowrap shrink-0"
      >
        <FontAwesomeIcon icon={faDownload} className="text-xs" />
        <span className="hidden sm:inline">{messages.common.install}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label={messages.pwa.installIOSAria}
          title={messages.pwa.installIOSAria}
          className="min-h-[44px] min-w-[44px] sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors text-xs font-medium whitespace-nowrap shrink-0"
        >
          <FontAwesomeIcon icon={faDownload} className="text-xs" />
          <span className="hidden sm:inline">{messages.common.install}</span>
        </button>

        <IOSInstallModal
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
        />
      </>
    );
  }

  return null;
};
