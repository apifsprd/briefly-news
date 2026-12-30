# Spesifikasi Eksekusi AI Agent: Regional RSS & Multi-Timezone Display — Briefly

**Dokumen Spesifikasi Teknikal & Panduan Modifikasi Kode**  
**Aplikasi:** Briefly — Minimalist Mobile-First Web News Aggregator  
**Target Eksekutor:** AI Coding Agent / Developer  
**Versi Spesifikasi:** 1.0  

---

## 1. Ringkasan Eksekutif & Tujuan Eksekusi

Dokumen spesifikasi ini disusun sebagai instruksi kerja mendalam bagi **AI Coding Agent** untuk mengimplementasikan dua fitur baru pada repositori aplikasi **Briefly**:

1. **Dual Regional RSS Feeds (`rss-id.json` vs `rss.json`)**: Memungkinkan pengguna beralih antara sumber berita nasional Indonesia dan sumber berita global/internasional secara instan dengan penyimpanan preferensi di `localStorage`.
2. **Multi-Timezone Display Engine (WIB, ET, UK, UTC)**: Mengonversi waktu terbit berita (`pubDate`) secara otomatis ke 4 zona waktu standar (Waktu Indonesia Barat, Eastern Time AS, British Time Inggris, dan Coordinated Universal Time) serta menyediakan kontrol pemilih zona waktu aktif.

---

## 2. Arsitektur File JSON & Penyetaraan Skema

Aplikasi Briefly memanfaatkan berkas JSON statis yang diletakkan pada direktori `public/`. AI Agent harus memastikan kedua file tersimpan dan menggunakan skema terstruktur yang identik agar parser dapat berjalan tanpa pengondisian khusus.

### 2.1 Lokasi Berkas
- `public/rss-id.json` — Menampung daftar kategori dan feed portal berita nasional Indonesia.
- `public/rss.json` — Menampung daftar kategori dan feed portal berita internasional/global.

### 2.2 Standardized JSON Schema
Kedua file JSON wajib mengikuti struktur skema berbasis array `categories` dan sub-array `feeds` berikut:

```json
{
  "categories": [
    {
      "id": "tekno",
      "name": "Teknologi",
      "feeds": [
        {
          "name": "CNN Indonesia - Tekno",
          "url": "https://www.cnnindonesia.com/teknologi/rss"
        },
        {
          "name": "ANTARA News - Tekno",
          "url": "https://www.antaranews.com/rss/tekno.xml"
        }
      ]
    }
  ]
}
```

---

## 3. Spesifikasi Tipe TypeScript (`src/types/rss.ts`)

AI Agent wajib menambahkan dan memperbarui tipe data TypeScript pada berkas `src/types/rss.ts` untuk mendukung definisi region, zona waktu, dan skema parser yang baru:

```typescript
export type RegionCode = 'ID' | 'GLOBAL';

export type TimezoneCode = 'WIB' | 'ET' | 'UK' | 'UTC';

export interface TimezoneOption {
  code: TimezoneCode;
  label: string;
  ianaTimeZone: string;
  offsetLabel: string;
}

export interface RSSFeedItem {
  name: string;
  url: string;
}

export interface RSSCategory {
  id: string;
  name: string;
  feeds: RSSFeedItem[];
}

export interface RSSDirectorySchema {
  categories: RSSCategory[];
}

export interface ArticleItem {
  id: string;
  title: string;
  link: string;
  description: string;
  pubDate: string;
  sourceName: string;
  category: string;
  region: RegionCode;
}
```

---

## 4. Modul Utility Konversi Zona Waktu (`src/utils/dateFormatter.ts`)

AI Agent harus membuat modul utilitas `src/utils/dateFormatter.ts`. Modul ini mengandalkan API bawaan browser `Intl.DateTimeFormat` untuk menangani perubahan waktu musiman (Daylight Saving Time / DST) pada zona waktu Amerika Serikat dan Inggris secara akurat tanpa dependensi eksternal.

```typescript
import { TimezoneCode, TimezoneOption } from '../types/rss';

export const TIMEZONE_MAP: Record<TimezoneCode, TimezoneOption> = {
  WIB: {
    code: 'WIB',
    label: 'WIB (Indonesia)',
    ianaTimeZone: 'Asia/Jakarta',
    offsetLabel: 'UTC+7',
  },
  ET: {
    code: 'ET',
    label: 'Eastern Time (AS)',
    ianaTimeZone: 'America/New_York',
    offsetLabel: 'UTC-5 / UTC-4 DST',
  },
  UK: {
    code: 'UK',
    label: 'British Time (Inggris)',
    ianaTimeZone: 'Europe/London',
    offsetLabel: 'GMT / BST DST',
  },
  UTC: {
    code: 'UTC',
    label: 'UTC (Universal)',
    ianaTimeZone: 'UTC',
    offsetLabel: 'UTC+0',
  },
};

/**
 * Mengonversi pubDate berita ke string format lokal berdasarkan zona waktu aktif
 */
export function formatToTimezone(
  dateInput: string | Date,
  tzCode: TimezoneCode = 'WIB'
): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;

  if (isNaN(date.getTime())) {
    return 'Waktu tidak valid';
  }

  const config = TIMEZONE_MAP[tzCode] || TIMEZONE_MAP.WIB;

  const formatter = new Intl.DateTimeFormat('id-ID', {
    timeZone: config.ianaTimeZone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  return `${formatter.format(date)} ${config.code}`;
}

/**
 * Mengembalikan hasil format tanggal untuk ke-4 zona waktu sekaligus (digunakan di Reader Modal)
 */
export function formatAllTimezones(
  dateInput: string | Date
): Record<TimezoneCode, string> {
  return {
    WIB: formatToTimezone(dateInput, 'WIB'),
    ET: formatToTimezone(dateInput, 'ET'),
    UK: formatToTimezone(dateInput, 'UK'),
    UTC: formatToTimezone(dateInput, 'UTC'),
  };
}
```

---

## 5. Pembaruan Service Pembaca RSS (`src/services/rssService.ts`)

AI Agent harus menyesuaikan service pemuat RSS agar secara dinamis mengambil file JSON yang sesuai dengan wilayah yang dipilah pengguna:

```typescript
import { RegionCode, RSSDirectorySchema } from '../types/rss';

export async function fetchRSSDirectory(region: RegionCode): Promise<RSSDirectorySchema> {
  const fileName = region === 'ID' ? 'rss-id.json' : 'rss.json';
  const response = await fetch(`/${fileName}`);

  if (!response.ok) {
    throw new Error(`Gagal memuat direktori RSS untuk wilayah ${region}`);
  }

  return await response.json();
}
```

---

## 6. Manajemen State Global (`src/context/NewsContext.tsx`)

Modifikasi `NewsContext.tsx` untuk mengelola state global `region` dan `timezone` lengkap dengan penyimpanan otomatis pada `localStorage`:

```typescript
import React, { createContext, useContext, useState, useEffect } from 'react';
import { RegionCode, TimezoneCode } from '../types/rss';

interface NewsContextType {
  region: RegionCode;
  setRegion: (region: RegionCode) => void;
  timezone: TimezoneCode;
  setTimezone: (tz: TimezoneCode) => void;
}

export const NewsContext = createContext<NewsContextType | undefined>(undefined);

export const NewsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [region, setRegionState] = useState<RegionCode>(() => {
    return (localStorage.getItem('briefly_region') as RegionCode) || 'ID';
  });

  const [timezone, setTimezoneState] = useState<TimezoneCode>(() => {
    return (localStorage.getItem('briefly_timezone') as TimezoneCode) || 'WIB';
  });

  const setRegion = (newRegion: RegionCode) => {
    setRegionState(newRegion);
    localStorage.setItem('briefly_region', newRegion);
  };

  const setTimezone = (newTz: TimezoneCode) => {
    setTimezoneState(newTz);
    localStorage.setItem('briefly_timezone', newTz);
  };

  return (
    <NewsContext.Provider value={{ region, setRegion, timezone, setTimezone }}>
      {children}
    </NewsContext.Provider>
  );
};
```

---

## 7. Instruksi Modifikasi Komponen UI

AI Agent harus melakukan pembuatan dan pembaruan komponen antarmuka (*UI Components*) berikut:

| Komponen | Berkas | Deskripsi Tugas Modifikasi |
| :--- | :--- | :--- |
| **RegionSwitcher** | `src/components/RegionSwitcher.tsx` | Buat komponen penukar wilayah dalam bentuk tombol pill/segmented control monokrom (`[ 🇲🇨 ID ] [ 🌐 GLOBAL ]`). |
| **TimezoneSelector** | `src/components/TimezoneSelector.tsx` | Buat komponen dropdown/pill selector ringkas untuk memilih zona waktu aktif (WIB, ET, UK, UTC). |
| **Header** | `src/components/Header.tsx` | Integrasikan `RegionSwitcher` dan `TimezoneSelector` ke dalam header aplikasi agar mudah diakses di perangkat seluler. |
| **NewsCard** | `src/components/NewsCard.tsx` | Perbarui tampilan timestamp footer kartu berita menggunakan `formatToTimezone(article.pubDate, timezone)`. |
| **ReaderModal** | `src/components/ReaderModal.tsx` | Tambahkan widget multi-timezone pada info meta modal yang menampilkan waktu terbit artikel dalam 4 zona waktu sekaligus (WIB, ET, UK, UTC). |

---

## 8. Panduan Pengujian & Verifikasi Eksekusi

Setelah menyelesaikan penulisan dan modifikasi kode, AI Agent wajib memverifikasi hasil pekerjaan menggunakan checklist berikut:

1. **Uji Fetching Data JSON**:
   - Beralih ke wilayah **ID**: Pastikan aplikasi memuat `public/rss-id.json` tanpa error.
   - Beralih ke wilayah **GLOBAL**: Pastikan aplikasi memuat `public/rss.json` tanpa error.
2. **Uji Konversi Zona Waktu**:
   - Pilih zona waktu **WIB**: Verifikasi jam terformat dengan label `WIB` (contoh: `07 Des 2026, 14:30 WIB`).
   - Pilih zona waktu **ET**, **UK**, dan **UTC**: Pastikan jam terkonversi dengan offset yang tepat secara otomatis.
   - Buka **ReaderModal**: Verifikasi bahwa rincian 4 zona waktu (WIB, ET, UK, UTC) tampil secara presisi.
3. **Uji Persistensi LocalStorage**:
   - Refresh browser (`F5` / Reload), pastikan pilihan region dan timezone terakhir pengguna tetap tersimpan.
4. **Uji Mobile Responsiveness**:
   - Buka tampilan layar seluler (320px–420px), pastikan elemen switcher di header terisolasi secara rapi dan tidak mengalami *overflow* horizontal.
