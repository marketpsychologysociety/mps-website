/* Konfigurasi publik GARUDA-X — backend utama Apps Script v4.8.1.
   The endpoint is public routing information, not a secret.
   Never put passwords, bot tokens, PINs, or secret API keys in this file. */
window.MPS_CONFIG = {
  brand: {
    name: "GARUDA-X",
    short: "GARUDA-X",
    tagline: "DISIPLIN DI ATAS IMPULS",
    quote: "Disiplin Dahulu. Bertahan Selalu.",
    year: 2026
  },
  links: {
    telegram: "https://t.me/Ndhisolasi",
    joinTelegram: "https://t.me/Ndhisolasi",
    email: "mailto:ndhisolasi.music@gmail.com",
    exnessReferral: "https://one.toexness.com/a/bdthbxwb2q?platform=mobile"
  },
  partner: {
    broker: "Exness",
    ibCode: "bdthbxwb2q",
    referralUrl: "https://one.toexness.com/a/bdthbxwb2q?platform=mobile"
  },
  webApp: { endpoint: "https://script.google.com/macros/s/AKfycbxTv22eh7ZMxhWDU9_9MLsvsnw0lAg0cNdB8zy2BsHaLg5s3yxvBItkPHLhRZQVD_It/exec" },
  publicCenter: {
    // Public Center is enabled for public-facing market/news data only; member and VIP APIs remain separately gated.
    enabled: true
  },
  form: {
    endpoint: "",
    fallbackNote: "Buka Portal Anggota GARUDA-X untuk melanjutkan pendaftaran melalui aplikasi resmi."
  },
  depositForm: {
    endpoint: "",
    maxFileSizeMB: 5
  },
  rebate: {
    maxPercent: 70,
    disclaimer: "Rebate maksimal dihitung dari komisi IB yang benar-benar diterima GARUDA-X dari broker. Persentase aktual bergantung pada jenis akun, ketentuan program, dan persetujuan broker."
  }
};