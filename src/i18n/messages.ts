import { RegionCode } from '../types/rss';

export interface UIMessages {
  common: {
    close: string;
    share: string;
    refresh: string;
    install: string;
    gotIt: string;
    all: string;
    allSources: string;
    readBrief: string;
    openOriginal: string;
    dateUnavailable: string;
    bookmark: string;
    bookmarked: string;
    removeBookmark: string;
    clearAll: string;
  };
  header: {
    homeAria: string;
    searchPlaceholder: string;
    searchAria: string;
    clearSearch: string;
    openSearch: string;
    closeSearch: string;
    refreshAria: string;
    shareSiteAria: string;
    libraryLabel: string;
    libraryAria: string;
    switchToLight: string;
    switchToDark: string;
  };
  mobileNav: {
    navAria: string;
    home: string;
    search: string;
    library: string;
    menu: string;
    menuTitle: string;
    closeMenuAria: string;
    themeLabel: string;
    lightMode: string;
    darkMode: string;
    refreshHeadlines: string;
    shareSite: string;
    installApp: string;
  };
  pwa: {
    installAria: string;
    installIOSAria: string;
    iosModalTitle: string;
    iosStep1Prefix: string;
    iosStep1Highlight: string;
    iosStep1Suffix: string;
    iosStep2Prefix: string;
    iosStep2Highlight: string;
    closeInstructionsAria: string;
  };
  filters: {
    sectionAria: string;
    categoriesAria: string;
    sourcesAria: string;
    regionAria: string;
    selectRegionAria: string;
    regionIdTitle: string;
    regionGlobalTitle: string;
    timezoneAria: string;
  };
  grid: {
    latestHeadlines: string;
    filteredHeadlines: string;
    searchResultsTitle: string;
    loadingFeeds: string;
    loadingAria: string;
    pullToRefresh: string;
    releaseToRefresh: string;
    refreshingHeadlines: string;
    frontPageSummary: (storyCount: number, deskCount: number) => string;
    filteredSummary: (articleCount: number, sourceCount: number) => string;
    searchScopeBanner: (
      resultCount: number,
      cachedCategoryCount: number,
      regionLabel: string
    ) => string;
    searchActiveOnlyToggle: string;
    searchAllCachedToggle: string;
    mutedHiddenBanner: (hiddenCount: number) => string;
    manageMutedBtn: string;
    byCategory: string;
    fiveLatestPerDesk: string;
    latestCountBadge: (count: number) => string;
    viewAll: string;
    loadMore: (remaining: number) => string;
    emptyTitle: string;
    emptySearch: (query: string) => string;
    emptySource: string;
    emptyMuted: string;
    clearSearch: string;
    showAllSources: string;
    retryLoading: string;
    readBadge: string;
  };
  reader: {
    closeAria: string;
    publishedPrefix: string;
    showAllTimezones: string;
    hideAllTimezones: string;
    allTimezonesAria: string;
    shortExcerptNote: string;
    readFullAt: (sourceName: string) => string;
  };
  share: {
    shareStoryHeading: string;
    shareSiteHeading: string;
    closeAria: string;
    linkPreviewLabel: string;
    articleImageBadge: string;
    defaultCardBadge: string;
    shareVia: (channel: string) => string;
    copyLink: string;
    linkCopied: string;
    linkCopiedToast: string;
    moreApps: string;
    siteTitle: string;
    siteDescription: string;
  };
  takeaway: {
    dailyBriefHeading: string;
    categoryHeading: string;
    dailyBriefReadyMeta: string;
    categoryReadyMeta: (count: number) => string;
    offlineMeta: string;
    dailyBriefCta: string;
    categoryCta: (count: number) => string;
    dailyBriefLoading: string;
    categoryLoading: (categoryName: string) => string;
    errorTitle: string;
    retryLabel: string;
    hideLabel: string;
    showLabel: string;
    cachedNote: string;
    articlesUnit: string;
    updatedPrefix: string;
    sourcesLabel: string;
    openCitationAria: (sourceName: string, title: string) => string;
  };
  library: {
    title: string;
    closeAria: string;
    tabSaved: string;
    tabMuted: string;
    tabPinned: string;
    savedEmptyTitle: string;
    savedEmptyBody: string;
    clearBookmarks: string;
    mutedIntro: string;
    mutedEmpty: string;
    unmute: string;
    mute: string;
    activePublishersHeading: string;
    mutedPublishersHeading: string;
    pinnedIntro: string;
    pin: string;
    unpin: string;
    readHistoryHeading: string;
    readHistoryCount: (count: number) => string;
    resetReadHistory: string;
    readHistoryClearedToast: string;
    bookmarkAddedToast: string;
    bookmarkRemovedToast: string;
    publisherMutedToast: (name: string) => string;
    publisherUnmutedToast: (name: string) => string;
  };
  footer: {
    tagline: string;
    stats: (categoryCount: number, feedCount: number) => string;
  };
  offline: {
    indicator: string;
    alertTitle: string;
    alertBody: string;
  };
  alerts: {
    apiUnavailableTitle: string;
    apiUnavailableBody: string;
    feedsFailedTitle: string;
    feedsFailedCachedBody: string;
    feedsFailedEmptyBody: string;
    feedUnreachableSingle: (name: string) => string;
    feedUnreachableMulti: (count: number) => string;
    headlinesUpdatedToast: string;
    feedErrorTitle: string;
    feedErrorBody: string;
    configErrorTitle: string;
    configErrorBody: string;
  };
}

const ID_MESSAGES: UIMessages = {
  common: {
    close: 'Tutup',
    share: 'Bagikan',
    refresh: 'Muat Ulang',
    install: 'Pasang',
    gotIt: 'Mengerti',
    all: 'Semua',
    allSources: 'Semua Sumber',
    readBrief: 'Baca ringkas',
    openOriginal: 'Buka artikel asli',
    dateUnavailable: 'Tanggal tidak tersedia',
    bookmark: 'Simpan',
    bookmarked: 'Tersimpan',
    removeBookmark: 'Hapus dari tersimpan',
    clearAll: 'Hapus semua',
  },
  header: {
    homeAria: 'Beranda Briefly',
    searchPlaceholder: 'Cari berita...',
    searchAria: 'Cari berita',
    clearSearch: 'Hapus pencarian',
    openSearch: 'Buka pencarian',
    closeSearch: 'Tutup pencarian',
    refreshAria: 'Muat ulang berita',
    shareSiteAria: 'Bagikan Briefly',
    libraryLabel: 'Pustaka',
    libraryAria: 'Buka Pustaka (Tersimpan, Mute, & Pin)',
    switchToLight: 'Ganti ke mode terang',
    switchToDark: 'Ganti ke mode gelap',
  },
  mobileNav: {
    navAria: 'Navigasi utama mobile',
    home: 'Beranda',
    search: 'Cari',
    library: 'Pustaka',
    menu: 'Menu',
    menuTitle: 'Menu Lainnya',
    closeMenuAria: 'Tutup menu',
    themeLabel: 'Tampilan',
    lightMode: 'Mode Terang',
    darkMode: 'Mode Gelap',
    refreshHeadlines: 'Muat Ulang Berita',
    shareSite: 'Bagikan Briefly',
    installApp: 'Pasang Aplikasi',
  },
  pwa: {
    installAria: 'Pasang aplikasi Briefly',
    installIOSAria: 'Cara pasang di iOS',
    iosModalTitle: 'Pasang Briefly di iOS',
    iosStep1Prefix: '1. Ketuk tombol ',
    iosStep1Highlight: 'Bagikan (Share)',
    iosStep1Suffix: ' di bilah alat Safari.',
    iosStep2Prefix: '2. Gulir ke bawah lalu ketuk ',
    iosStep2Highlight: 'Tambahkan ke Layar Utama',
    closeInstructionsAria: 'Tutup panduan pemasangan',
  },
  filters: {
    sectionAria: 'Filter berita',
    categoriesAria: 'Kategori berita',
    sourcesAria: 'Sumber media',
    regionAria: 'Wilayah berita',
    selectRegionAria: 'Pilih wilayah berita',
    regionIdTitle: 'Berita nasional Indonesia',
    regionGlobalTitle: 'Berita global & internasional',
    timezoneAria: 'Zona waktu tampilan',
  },
  grid: {
    latestHeadlines: 'Berita Terbaru',
    filteredHeadlines: 'Berita Terfilter',
    searchResultsTitle: 'Hasil Pencarian',
    loadingFeeds: 'Memuat feed...',
    loadingAria: 'Memuat daftar berita',
    pullToRefresh: 'Tarik ke bawah untuk memuat ulang',
    releaseToRefresh: 'Lepaskan untuk memuat ulang',
    refreshingHeadlines: 'Memperbarui berita...',
    frontPageSummary: (storyCount, deskCount) =>
      `${storyCount} sorotan utama · ${deskCount} rubrik`,
    filteredSummary: (articleCount, sourceCount) =>
      `${articleCount} berita · ${sourceCount} sumber`,
    searchScopeBanner: (resultCount, cachedCategoryCount, regionLabel) =>
      `Menampilkan ${resultCount} hasil dari ${cachedCategoryCount} kategori ter-cache (${regionLabel})`,
    searchActiveOnlyToggle: 'Kategori aktif saja',
    searchAllCachedToggle: 'Semua kategori ter-cache',
    mutedHiddenBanner: (hiddenCount) =>
      `${hiddenCount} berita disembunyikan dari sumber yang di-mute`,
    manageMutedBtn: 'Atur di Pustaka',
    byCategory: 'Per Kategori',
    fiveLatestPerDesk: '5 berita terbaru per rubrik',
    latestCountBadge: (count) => `${count} terbaru`,
    viewAll: 'Lihat semua',
    loadMore: (remaining) => `Muat lebih banyak (${remaining} tersisa)`,
    emptyTitle: 'Tidak ada berita yang cocok',
    emptySearch: (query) =>
      `Tidak ditemukan berita yang cocok dengan "${query}" di cakupan ini.`,
    emptySource: 'Belum ada berita tersedia dari sumber yang dipilih.',
    emptyMuted:
      'Semua berita di tampilan ini berasal dari sumber yang sedang di-mute.',
    clearSearch: 'Hapus pencarian',
    showAllSources: 'Tampilkan semua sumber',
    retryLoading: 'Coba muat ulang',
    readBadge: 'Dibaca',
  },
  reader: {
    closeAria: 'Tutup mode baca',
    publishedPrefix: 'Diterbitkan',
    showAllTimezones: 'Zona waktu lain',
    hideAllTimezones: 'Sembunyikan zona waktu',
    allTimezonesAria: 'Waktu terbit lintas zona waktu',
    shortExcerptNote:
      'Publisher ini hanya menyediakan cuplikan singkat di feed RSS resminya. Buka artikel asli untuk membaca teks lengkap.',
    readFullAt: (sourceName) => `Baca lengkap di ${sourceName}`,
  },
  share: {
    shareStoryHeading: 'Bagikan Berita',
    shareSiteHeading: 'Bagikan Briefly',
    closeAria: 'Tutup jendela bagikan',
    linkPreviewLabel: 'Pratinjau Tautan',
    articleImageBadge: 'Foto artikel',
    defaultCardBadge: 'Kartu default Briefly',
    shareVia: (channel) => `Bagikan via ${channel}`,
    copyLink: 'Salin Tautan',
    linkCopied: 'Tautan Disalin',
    linkCopiedToast: 'Tautan berhasil disalin',
    moreApps: 'Aplikasi Lain',
    siteTitle: 'Briefly — Berita RSS Resmi',
    siteDescription:
      'Briefly menyajikan berita melalui ekstraksi etis, bersumber eksklusif dari feed RSS resmi untuk menjaga kredibilitas.',
  },
  takeaway: {
    dailyBriefHeading: 'Ringkasan Utama',
    categoryHeading: 'Ringkasan Kategori',
    dailyBriefReadyMeta: 'Sorotan lintas rubrik siap diringkas · On-demand',
    categoryReadyMeta: (count) =>
      `${count} berita terbaru siap diringkas · On-demand`,
    offlineMeta: 'Offline · Ringkasan AI tidak tersedia tanpa koneksi',
    dailyBriefCta: 'Buat Ringkasan Utama',
    categoryCta: (count) => `Ringkas ${count} Berita`,
    dailyBriefLoading: 'Menyusun Ringkasan Utama lintas rubrik...',
    categoryLoading: (categoryName) =>
      `Meringkas berita terbaru di ${categoryName}...`,
    errorTitle: 'Gagal membuat ringkasan AI',
    retryLabel: 'Coba lagi',
    hideLabel: 'Sembunyikan',
    showLabel: 'Tampilkan',
    cachedNote: 'Cache 30m',
    articlesUnit: 'berita',
    updatedPrefix: 'Diperbarui',
    sourcesLabel: 'Sumber:',
    openCitationAria: (sourceName, title) =>
      `Buka artikel referensi dari ${sourceName}: ${title}`,
  },
  library: {
    title: 'Pustaka',
    closeAria: 'Tutup Pustaka',
    tabSaved: 'Tersimpan',
    tabMuted: 'Sumber Di-mute',
    tabPinned: 'Kategori & Riwayat',
    savedEmptyTitle: 'Belum ada berita tersimpan',
    savedEmptyBody:
      'Ketuk ikon simpan pada kartu atau mode baca untuk menyimpan berita di perangkat ini.',
    clearBookmarks: 'Hapus semua simpanan',
    mutedIntro:
      'Sembunyikan berita dari media tertentu. Pengaturan disimpan lokal di browser ini.',
    mutedEmpty: 'Belum ada sumber media yang di-mute.',
    unmute: 'Tampilkan',
    mute: 'Sembunyikan',
    activePublishersHeading: 'Sumber di Tampilan Aktif',
    mutedPublishersHeading: 'Sumber yang Disembunyikan',
    pinnedIntro:
      'Pin kategori favorit agar tampil paling depan di bar navigasi dan halaman utama.',
    pin: 'Pin',
    unpin: 'Lepas pin',
    readHistoryHeading: 'Riwayat Baca',
    readHistoryCount: (count) =>
      `${count} artikel ditandai sudah dibaca di perangkat ini.`,
    resetReadHistory: 'Reset riwayat baca',
    readHistoryClearedToast: 'Riwayat baca dibersihkan',
    bookmarkAddedToast: 'Disimpan ke Pustaka',
    bookmarkRemovedToast: 'Dihapus dari Pustaka',
    publisherMutedToast: (name) => `${name} disembunyikan`,
    publisherUnmutedToast: (name) => `${name} ditampilkan kembali`,
  },
  footer: {
    tagline:
      'Briefly menyajikan berita melalui ekstraksi etis, bersumber eksklusif dari feed RSS resmi.',
    stats: (categoryCount, feedCount) =>
      `${categoryCount} kategori · ${feedCount} feed RSS resmi`,
  },
  offline: {
    indicator: 'Mode offline — menampilkan berita dari cache',
    alertTitle: 'Koneksi Terputus',
    alertBody:
      'Anda sedang offline. Berita yang tersimpan di cache tetap bisa dibaca, dan pembaruan akan berlanjut saat terhubung kembali.',
  },
  alerts: {
    apiUnavailableTitle: 'Proxy Feed Tidak Aktif',
    apiUnavailableBody:
      'Endpoint /api/category mengembalikan HTML, bukan JSON. Saat deploy ke Cloudflare Pages, pastikan functions/ ikut ter-deploy bersama dist/.',
    feedsFailedTitle: 'Gagal Memuat Feed',
    feedsFailedCachedBody:
      'Sumber berita tidak dapat dijangkau saat ini. Menampilkan berita terakhir dari cache.',
    feedsFailedEmptyBody:
      'Tidak ada publisher pada kategori ini yang merespons tepat waktu. Periksa koneksi Anda lalu coba muat ulang.',
    feedUnreachableSingle: (name) => `${name} tidak dapat dijangkau`,
    feedUnreachableMulti: (count) => `${count} feed tidak merespons`,
    headlinesUpdatedToast: 'Berita berhasil diperbarui',
    feedErrorTitle: 'Kesalahan Feed',
    feedErrorBody: 'Terjadi kesalahan tak terduga saat memuat feed RSS.',
    configErrorTitle: 'Kesalahan Konfigurasi',
    configErrorBody: 'Gagal memuat direktori feed RSS.',
  },
};

const EN_MESSAGES: UIMessages = {
  common: {
    close: 'Close',
    share: 'Share',
    refresh: 'Refresh',
    install: 'Install',
    gotIt: 'Got it',
    all: 'All',
    allSources: 'All Sources',
    readBrief: 'Read brief',
    openOriginal: 'Open original article',
    dateUnavailable: 'Date unavailable',
    bookmark: 'Save',
    bookmarked: 'Saved',
    removeBookmark: 'Remove bookmark',
    clearAll: 'Clear all',
  },
  header: {
    homeAria: 'Briefly home',
    searchPlaceholder: 'Search headlines...',
    searchAria: 'Search headlines',
    clearSearch: 'Clear search',
    openSearch: 'Open search',
    closeSearch: 'Close search',
    refreshAria: 'Refresh headlines',
    shareSiteAria: 'Share Briefly',
    libraryLabel: 'Library',
    libraryAria: 'Open Library (Saved, Muted & Pinned)',
    switchToLight: 'Switch to light mode',
    switchToDark: 'Switch to dark mode',
  },
  mobileNav: {
    navAria: 'Mobile primary navigation',
    home: 'Home',
    search: 'Search',
    library: 'Library',
    menu: 'Menu',
    menuTitle: 'More Options',
    closeMenuAria: 'Close menu',
    themeLabel: 'Appearance',
    lightMode: 'Light Mode',
    darkMode: 'Dark Mode',
    refreshHeadlines: 'Refresh Headlines',
    shareSite: 'Share Briefly',
    installApp: 'Install App',
  },
  pwa: {
    installAria: 'Install Briefly app',
    installIOSAria: 'Install on iOS',
    iosModalTitle: 'Install Briefly on iOS',
    iosStep1Prefix: '1. Tap the ',
    iosStep1Highlight: 'Share',
    iosStep1Suffix: " button in Safari's toolbar.",
    iosStep2Prefix: '2. Scroll down and tap ',
    iosStep2Highlight: 'Add to Home Screen',
    closeInstructionsAria: 'Close install instructions',
  },
  filters: {
    sectionAria: 'News filters',
    categoriesAria: 'Categories',
    sourcesAria: 'Sources',
    regionAria: 'News region',
    selectRegionAria: 'Select news region',
    regionIdTitle: 'Indonesia national news feeds',
    regionGlobalTitle: 'Global & international news feeds',
    timezoneAria: 'Display timezone',
  },
  grid: {
    latestHeadlines: 'Latest Headlines',
    filteredHeadlines: 'Filtered Headlines',
    searchResultsTitle: 'Search Results',
    loadingFeeds: 'Loading feeds...',
    loadingAria: 'Loading news headlines',
    pullToRefresh: 'Pull down to refresh',
    releaseToRefresh: 'Release to refresh',
    refreshingHeadlines: 'Refreshing headlines...',
    frontPageSummary: (storyCount, deskCount) =>
      `Latest ${storyCount} highlights · ${deskCount} desks`,
    filteredSummary: (articleCount, sourceCount) =>
      `${articleCount} ${articleCount === 1 ? 'article' : 'articles'} · ${sourceCount} ${sourceCount === 1 ? 'source' : 'sources'}`,
    searchScopeBanner: (resultCount, cachedCategoryCount, regionLabel) =>
      `Showing ${resultCount} ${resultCount === 1 ? 'result' : 'results'} across ${cachedCategoryCount} cached ${cachedCategoryCount === 1 ? 'category' : 'categories'} (${regionLabel})`,
    searchActiveOnlyToggle: 'Current category only',
    searchAllCachedToggle: 'All cached categories',
    mutedHiddenBanner: (hiddenCount) =>
      `${hiddenCount} ${hiddenCount === 1 ? 'story' : 'stories'} hidden from muted sources`,
    manageMutedBtn: 'Manage in Library',
    byCategory: 'By Category',
    fiveLatestPerDesk: '5 latest stories per desk',
    latestCountBadge: (count) => `${count} latest`,
    viewAll: 'View all',
    loadMore: (remaining) => `Load more stories (${remaining} remaining)`,
    emptyTitle: 'No matching headlines',
    emptySearch: (query) =>
      `No articles matched "${query}" in this search scope.`,
    emptySource: 'No articles are currently available from the selected source.',
    emptyMuted:
      'All stories in this view come from publishers you have muted.',
    clearSearch: 'Clear search',
    showAllSources: 'Show all sources',
    retryLoading: 'Retry loading',
    readBadge: 'Read',
  },
  reader: {
    closeAria: 'Close reader mode',
    publishedPrefix: 'Published',
    showAllTimezones: 'All timezones',
    hideAllTimezones: 'Hide timezones',
    allTimezonesAria: 'Published time across timezones',
    shortExcerptNote:
      'This publisher only provides a brief excerpt in its official RSS feed. Visit the original article for the full story.',
    readFullAt: (sourceName) => `Read full article at ${sourceName}`,
  },
  share: {
    shareStoryHeading: 'Share Story',
    shareSiteHeading: 'Share Briefly',
    closeAria: 'Close share sheet',
    linkPreviewLabel: 'Link Preview',
    articleImageBadge: 'Article image',
    defaultCardBadge: 'Default Briefly card',
    shareVia: (channel) => `Share via ${channel}`,
    copyLink: 'Copy Link',
    linkCopied: 'Link Copied',
    linkCopiedToast: 'Share link copied',
    moreApps: 'More Apps',
    siteTitle: 'Briefly — Official RSS News',
    siteDescription:
      'Briefly delivers news through ethical extraction, sourcing exclusively from official RSS feeds to ensure credibility.',
  },
  takeaway: {
    dailyBriefHeading: 'Daily Brief',
    categoryHeading: 'Category Takeaway',
    dailyBriefReadyMeta: 'Cross-desk briefing ready · On-demand',
    categoryReadyMeta: (count) =>
      `${count} latest stories ready · On-demand`,
    offlineMeta: 'Offline · AI summary unavailable without connection',
    dailyBriefCta: 'Generate Daily Brief',
    categoryCta: (count) => `Summarize ${count} Latest`,
    dailyBriefLoading: 'Synthesizing cross-desk Daily Brief...',
    categoryLoading: (categoryName) =>
      `Summarizing latest stories in ${categoryName}...`,
    errorTitle: 'Unable to generate AI summary',
    retryLabel: 'Try again',
    hideLabel: 'Hide',
    showLabel: 'Show',
    cachedNote: 'Cached 30m',
    articlesUnit: 'stories',
    updatedPrefix: 'Updated',
    sourcesLabel: 'Sources:',
    openCitationAria: (sourceName, title) =>
      `Open cited story from ${sourceName}: ${title}`,
  },
  library: {
    title: 'Library',
    closeAria: 'Close Library',
    tabSaved: 'Saved',
    tabMuted: 'Muted Sources',
    tabPinned: 'Categories & History',
    savedEmptyTitle: 'No saved articles yet',
    savedEmptyBody:
      'Tap the save icon on any headline card or in reader mode to bookmark it on this device.',
    clearBookmarks: 'Clear all saved',
    mutedIntro:
      'Hide articles from specific publishers. Preferences are stored locally in this browser.',
    mutedEmpty: 'No muted publishers yet.',
    unmute: 'Unmute',
    mute: 'Mute',
    activePublishersHeading: 'Publishers in Current View',
    mutedPublishersHeading: 'Muted Publishers',
    pinnedIntro:
      'Pin favorite categories to place them first in the navigation bar and front page.',
    pin: 'Pin',
    unpin: 'Unpin',
    readHistoryHeading: 'Reading History',
    readHistoryCount: (count) =>
      `${count} ${count === 1 ? 'article' : 'articles'} marked as read on this device.`,
    resetReadHistory: 'Reset reading history',
    readHistoryClearedToast: 'Reading history cleared',
    bookmarkAddedToast: 'Saved to Library',
    bookmarkRemovedToast: 'Removed from Library',
    publisherMutedToast: (name) => `Muted ${name}`,
    publisherUnmutedToast: (name) => `Unmuted ${name}`,
  },
  footer: {
    tagline:
      'Briefly delivers news through ethical extraction, sourced exclusively from official RSS feeds.',
    stats: (categoryCount, feedCount) =>
      `${categoryCount} categories · ${feedCount} official RSS feeds`,
  },
  offline: {
    indicator: 'Offline mode — showing cached headlines',
    alertTitle: 'Connection Lost',
    alertBody:
      'You appear to be offline. Cached headlines remain visible, and live updates will resume once reconnected.',
  },
  alerts: {
    apiUnavailableTitle: 'Feed Proxy Not Active',
    apiUnavailableBody:
      'The /api/category endpoint returned HTML instead of JSON. When deploying to Cloudflare Pages, deploy via Git or Wrangler CLI so functions/ is included alongside dist/.',
    feedsFailedTitle: 'Unable to Load Feeds',
    feedsFailedCachedBody:
      'Publishers could not be reached right now. Showing previously cached headlines.',
    feedsFailedEmptyBody:
      'None of the publishers in this category responded in time. Please check your connection or try refreshing.',
    feedUnreachableSingle: (name) => `${name} could not be reached`,
    feedUnreachableMulti: (count) => `${count} feeds did not respond`,
    headlinesUpdatedToast: 'Headlines updated',
    feedErrorTitle: 'Feed Error',
    feedErrorBody: 'An unexpected error occurred while fetching RSS headlines.',
    configErrorTitle: 'Configuration Error',
    configErrorBody: 'Unable to load the RSS feed directory.',
  },
};

export function getMessages(region: RegionCode): UIMessages {
  return region === 'ID' ? ID_MESSAGES : EN_MESSAGES;
}
