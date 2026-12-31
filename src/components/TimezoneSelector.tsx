import React, { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown } from '@fortawesome/free-solid-svg-icons';
import { useNews } from '../context/NewsContext';
import { TimezoneCode } from '../types/rss';
import { TIMEZONE_MAP, TIMEZONE_ORDER } from '../utils/dateFormatter';

const TIMEZONE_SHORT_META: Record<TimezoneCode, string> = {
  WIB: 'Indonesia · UTC+7',
  ET: 'US Eastern · UTC-5/-4',
  UK: 'Europe/London · GMT/BST',
  UTC: 'Universal · UTC+0',
};

export const TimezoneSelector: React.FC = () => {
  const { messages, timezone, setTimezone } = useNews();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const activeMeta = TIMEZONE_MAP[timezone];

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleSelect = (code: TimezoneCode) => {
    setTimezone(code);
    setOpen(false);
  };

  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center shrink-0"
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={messages.filters.timezoneAria}
        title={`${activeMeta.label} · ${activeMeta.offsetLabel}`}
        className="relative h-8 px-2.5 rounded-lg bg-transparent hover:bg-zinc-100/80 dark:hover:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 inline-flex items-center gap-1.5 font-mono text-xs font-semibold tracking-tight transition-colors cursor-pointer whitespace-nowrap before:content-[''] before:absolute before:-inset-y-1.5 before:inset-x-0"
      >
        <span>{timezone}</span>
        <FontAwesomeIcon
          icon={faChevronDown}
          aria-hidden="true"
          className={`text-[8px] opacity-60 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={messages.filters.timezoneAria}
          className="absolute right-0 md:right-auto md:left-0 top-full mt-1.5 z-50 min-w-[210px] p-1 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-lg"
        >
          {TIMEZONE_ORDER.map((tzCode) => {
            const isSelected = tzCode === timezone;
            return (
              <li key={tzCode} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => handleSelect(tzCode)}
                  className={`w-full min-h-[44px] lg:min-h-[36px] px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-3 text-xs transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 font-semibold'
                      : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 font-medium'
                  }`}
                >
                  <span className="font-mono font-semibold tracking-tight">
                    {tzCode}
                  </span>
                  <span
                    className={`text-[11px] ${
                      isSelected
                        ? 'text-zinc-300 dark:text-zinc-600'
                        : 'text-zinc-400 dark:text-zinc-500'
                    }`}
                  >
                    {TIMEZONE_SHORT_META[tzCode]}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
