import React, { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown } from '@fortawesome/free-solid-svg-icons';
import { useNews } from '../context/NewsContext';
import { RegionCode } from '../types/rss';

interface RegionOption {
  code: RegionCode;
  label: string;
}

const REGION_OPTIONS: RegionOption[] = [
  { code: 'ID', label: 'ID' },
  { code: 'GLOBAL', label: 'GLOBAL' },
];

const RegionIcon: React.FC<{ code: RegionCode }> = ({ code }) => {
  if (code === 'ID') {
    return (
      <img
        src="https://flagcdn.com/w20/id.png"
        srcSet="https://flagcdn.com/w40/id.png 2x"
        width={16}
        height={12}
        alt="Indonesia flag"
        referrerPolicy="no-referrer"
        className="w-4 h-3 object-cover rounded-[2px] ring-1 ring-zinc-300/80 dark:ring-zinc-700 shrink-0"
      />
    );
  }

  return (
    <span aria-hidden="true" className="text-xs leading-none shrink-0">
      🌐
    </span>
  );
};

export const RegionSwitcher: React.FC = () => {
  const { region, messages, setRegion } = useNews();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeOption =
    REGION_OPTIONS.find((opt) => opt.code === region) || REGION_OPTIONS[0];
  const activeTitle =
    region === 'ID'
      ? messages.filters.regionIdTitle
      : messages.filters.regionGlobalTitle;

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

  const handleSelect = (code: RegionCode) => {
    setRegion(code);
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
        aria-label={messages.filters.regionAria}
        title={activeTitle}
        className="min-h-[44px] lg:min-h-0 lg:h-9 pl-2 pr-6 sm:pl-2.5 sm:pr-6 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100 inline-flex items-center gap-1 sm:gap-1.5 text-xs font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap"
      >
        <RegionIcon code={activeOption.code} />
        <span>{activeOption.label}</span>
        <FontAwesomeIcon
          icon={faChevronDown}
          aria-hidden="true"
          className={`pointer-events-none absolute right-2 text-[10px] text-zinc-500 dark:text-zinc-400 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={messages.filters.selectRegionAria}
          className="absolute left-0 top-full mt-1 z-40 min-w-[124px] p-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-lg"
        >
          {REGION_OPTIONS.map((option) => {
            const isSelected = option.code === region;
            return (
              <li key={option.code} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => handleSelect(option.code)}
                  className={`w-full min-h-[44px] lg:min-h-[36px] px-2.5 py-1.5 rounded-md inline-flex items-center gap-2 text-xs font-semibold tracking-wide transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <RegionIcon code={option.code} />
                  <span>{option.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
