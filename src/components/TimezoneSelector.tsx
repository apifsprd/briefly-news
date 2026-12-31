import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronDown, faClock } from '@fortawesome/free-solid-svg-icons';
import { useNews } from '../context/NewsContext';
import { TimezoneCode } from '../types/rss';
import { TIMEZONE_MAP, TIMEZONE_ORDER } from '../utils/dateFormatter';

export const TimezoneSelector: React.FC = () => {
  const { messages, timezone, setTimezone } = useNews();
  const activeMeta = TIMEZONE_MAP[timezone];

  return (
    <div className="relative inline-flex items-center shrink-0">
      <FontAwesomeIcon
        icon={faClock}
        aria-hidden="true"
        className="pointer-events-none absolute left-2 sm:left-2.5 text-[11px] text-zinc-500 dark:text-zinc-400"
      />
      <select
        value={timezone}
        onChange={(e) => setTimezone(e.target.value as TimezoneCode)}
        aria-label={messages.filters.timezoneAria}
        title={`${activeMeta.label} · ${activeMeta.offsetLabel}`}
        className="appearance-none min-h-[44px] lg:min-h-0 lg:h-9 pl-6 pr-6 sm:pl-7 sm:pr-6 rounded-lg bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100 font-mono text-base lg:text-xs font-semibold tracking-tight transition-colors cursor-pointer"
      >
        {TIMEZONE_ORDER.map((tzCode) => (
          <option key={tzCode} value={tzCode}>
            {tzCode}
          </option>
        ))}
      </select>
      <FontAwesomeIcon
        icon={faChevronDown}
        aria-hidden="true"
        className="pointer-events-none absolute right-2 text-[10px] text-zinc-500 dark:text-zinc-400"
      />
    </div>
  );
};
