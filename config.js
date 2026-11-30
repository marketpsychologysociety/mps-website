/* Konfigurasi publik MPS — v4.8.2 release preparation.
   Endpoint is public routing information, not a secret.
   Never put passwords, bot tokens, PINs, or secret API keys in this file. */
window.MPS_CONFIG = {
  brand: {
    name: "Market Psychology Society",
    short: "MPS",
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
  previewMode: true,
  webApp: { endpoint: "https://script.google.com/macros/s/AKfycbxTv22eh7ZMxhWDU9_9MLsvsnw0lAg0cNdB8zy2BsHaLg5s3yxvBItkPHLhRZQVD_It/exec" },
  publicCenter: {
    // Backend currently returns Not Found for publicCenter=1; keep this fail-closed.
    enabled: false
  },
  form: {
    // Registration runs inside the Apps Script Web App, not from the static site.
    endpoint: "",
    fallbackNote: "Portal pendaftaran MPS dibuka melalui aplikasi resmi."
  },
  depositForm: {
    // Deposit and proof submission run inside the Apps Script Web App.
    endpoint: "",
    maxFileSizeMB: 5
  },
  rebate: {
    maxPercent: 70,
    disclaimer: "Rebate maksimal dihitung dari komisi IB yang benar-benar diterima MPS dari broker. Persentase aktual bergantung pada jenis akun, ketentuan program, dan persetujuan broker."
  }
};
