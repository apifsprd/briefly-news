import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCheck,
  faCopy,
  faShareNodes,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { ShareTarget } from '../types/rss';
import { useNews } from '../context/NewsContext';
import {
  buildArticleShareUrl,
  buildSiteShareUrl,
  DEFAULT_OG_IMAGE_PATH,
  resolveOgImageUrl,
} from '../utils/share';
import { showMonochromeToast } from '../utils/alert';

interface ShareModalProps {
  target: ShareTarget;
  onClose: () => void;
}

const WhatsAppIcon: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.59 5.96L0 24l6.28-1.65a11.88 11.88 0 0 0 5.78 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.47-8.42ZM12.07 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.73.98 1-3.64-.24-.37a9.85 9.85 0 0 1-1.52-5.26c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 0 1 2.9 6.99c0 5.45-4.44 9.88-9.9 9.88Zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.05 1.03-1.05 2.51 0 1.48 1.08 2.91 1.23 3.11.15.2 2.12 3.24 5.14 4.54.72.31 1.28.5 1.72.64.72.23 1.38.2 1.9.12.58-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35Z" />
  </svg>
);

const XIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117Z" />
  </svg>
);

const FacebookIcon: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073Z" />
  </svg>
);

const LinkedInIcon: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286ZM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065Zm1.782 13.019H3.555V9h3.564v11.452ZM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003Z" />
  </svg>
);

const TelegramIcon: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0Zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635Z" />
  </svg>
);

export const ShareModal: React.FC<ShareModalProps> = ({ target, onClose }) => {
  const { messages } = useNews();
  const [copied, setCopied] = useState(false);
  const [previewImgError, setPreviewImgError] = useState(false);

  const article = target?.type === 'article' ? target.article : null;

  useEffect(() => {
    setCopied(false);
    setPreviewImgError(false);
  }, [target]);

  useEffect(() => {
    if (!target) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [target, onClose]);

  const shareData = useMemo(() => {
    if (!target) return null;

    if (target.type === 'article') {
      const url = buildArticleShareUrl(target.article);
      const title = target.article.title;
      const description =
        target.article.description || messages.share.siteDescription;
      const ogImage = resolveOgImageUrl(target.article.imageUrl);
      const hasArticleImage = Boolean(target.article.imageUrl);
      const shareText = `${target.article.title} — ${target.article.sourceName}`;

      return {
        heading: messages.share.shareStoryHeading,
        title,
        description,
        url,
        ogImage,
        hasArticleImage,
        shareText,
        domain:
          typeof window !== 'undefined' ? window.location.host : 'briefly',
      };
    }

    const url = buildSiteShareUrl();
    const ogImage = resolveOgImageUrl();
    return {
      heading: messages.share.shareSiteHeading,
      title: messages.share.siteTitle,
      description: messages.share.siteDescription,
      url,
      ogImage,
      hasArticleImage: false,
      shareText: `${messages.share.siteTitle} — ${messages.share.siteDescription}`,
      domain: typeof window !== 'undefined' ? window.location.host : 'briefly',
    };
  }, [target, messages]);

  const displayPreviewImage =
    previewImgError || !shareData?.hasArticleImage
      ? DEFAULT_OG_IMAGE_PATH
      : shareData.ogImage;

  const handleCopyLink = async () => {
    if (!shareData) return;
    try {
      await navigator.clipboard.writeText(shareData.url);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = shareData.url;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopied(true);
    showMonochromeToast(messages.share.linkCopiedToast, 'success');
    window.setTimeout(() => setCopied(false), 2200);
  };

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleNativeShare = async () => {
    if (!shareData || !canNativeShare) return;
    try {
      await navigator.share({
        title: shareData.title,
        text: shareData.shareText,
        url: shareData.url,
      });
    } catch {
      // User cancelled native share
    }
  };

  const socialChannels = useMemo(() => {
    if (!shareData) return [];
    const encodedUrl = encodeURIComponent(shareData.url);
    const encodedText = encodeURIComponent(shareData.shareText);
    const encodedWaText = encodeURIComponent(
      `${shareData.shareText}\n\n${shareData.url}`
    );

    return [
      {
        id: 'whatsapp',
        label: 'WhatsApp',
        href: `https://wa.me/?text=${encodedWaText}`,
        icon: <WhatsAppIcon className="w-4 h-4" />,
        primary: true,
      },
      {
        id: 'x',
        label: 'X / Twitter',
        href: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
        icon: <XIcon className="w-3.5 h-3.5" />,
      },
      {
        id: 'facebook',
        label: 'Facebook',
        href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
        icon: <FacebookIcon className="w-4 h-4" />,
      },
      {
        id: 'linkedin',
        label: 'LinkedIn',
        href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
        icon: <LinkedInIcon className="w-4 h-4" />,
      },
      {
        id: 'telegram',
        label: 'Telegram',
        href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
        icon: <TelegramIcon className="w-4 h-4" />,
      },
    ];
  }, [shareData]);

  return (
    <AnimatePresence>
      {target && shareData && (
        <motion.div
          key="share-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-modal-title"
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm"
        >
          <motion.div
            key="share-sheet"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            transition={{ type: 'spring', damping: 28, stiffness: 330 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90dvh] sm:max-h-[88vh] flex flex-col overflow-hidden bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 rounded-t-2xl sm:rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800"
          >
            {/* Sticky Header */}
            <div className="shrink-0 px-5 pt-3 sm:px-6 sm:pt-5 pb-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <div
                aria-hidden="true"
                className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto mb-3 sm:hidden"
              />

              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FontAwesomeIcon
                    icon={faShareNodes}
                    className="text-sm text-zinc-700 dark:text-zinc-300 shrink-0"
                  />
                  <h2
                    id="share-modal-title"
                    className="font-serif text-lg font-bold text-zinc-900 dark:text-zinc-50 truncate"
                  >
                    {shareData.heading}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label={messages.share.closeAria}
                  className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
                >
                  <FontAwesomeIcon icon={faXmark} className="text-base" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6 sm:py-5 space-y-5">
              {/* Open Graph Social Preview Card */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    {messages.share.linkPreviewLabel}
                  </span>
                  <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                    {article?.imageUrl && !previewImgError
                      ? messages.share.articleImageBadge
                      : messages.share.defaultCardBadge}
                  </span>
                </div>

                <div className="overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950">
                  <div className="aspect-[1200/630] w-full bg-white dark:bg-zinc-900 overflow-hidden border-b border-zinc-200 dark:border-zinc-800">
                    <img
                      src={displayPreviewImage}
                      alt={shareData.title}
                      referrerPolicy="no-referrer"
                      onError={() => setPreviewImgError(true)}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-3.5 space-y-1">
                    <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 truncate">
                      {shareData.domain}
                    </p>
                    <p className="font-serif text-sm font-semibold leading-snug text-zinc-900 dark:text-zinc-50 line-clamp-2">
                      {shareData.title}
                    </p>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                      {shareData.description}
                    </p>
                  </div>
                </div>
              </div>

              {/* WhatsApp & Social Media Channels */}
              <div className="space-y-3">
                {socialChannels
                  .filter((channel) => channel.primary)
                  .map((channel) => (
                    <a
                      key={channel.id}
                      href={channel.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 rounded-xl bg-zinc-900 dark:bg-zinc-50 text-white dark:text-zinc-950 font-semibold text-sm px-4 py-3 hover:opacity-90 transition-opacity"
                    >
                      <span className="text-[#25D366] dark:text-[#128C7E]">
                        {channel.icon}
                      </span>
                      <span>{messages.share.shareVia(channel.label)}</span>
                    </a>
                  ))}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {socialChannels
                    .filter((channel) => !channel.primary)
                    .map((channel) => (
                      <a
                        key={channel.id}
                        href={channel.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium px-3 py-2.5 transition-colors whitespace-nowrap"
                      >
                        {channel.icon}
                        <span>{channel.label}</span>
                      </a>
                    ))}
                </div>
              </div>
            </div>

            {/* Sticky Bottom Copy / Native Share Bar */}
            <div className="shrink-0 px-5 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-4 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold px-4 py-2.5 transition-colors"
                >
                  <FontAwesomeIcon
                    icon={copied ? faCheck : faCopy}
                    className="text-xs"
                  />
                  <span>
                    {copied
                      ? messages.share.linkCopied
                      : messages.share.copyLink}
                  </span>
                </button>

                {canNativeShare && (
                  <button
                    type="button"
                    onClick={() => void handleNativeShare()}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold px-4 py-2.5 transition-colors"
                  >
                    <FontAwesomeIcon icon={faShareNodes} className="text-xs" />
                    <span>{messages.share.moreApps}</span>
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
