const CLASSIFICATION_THRESHOLD = 1.25;
const REVIEW_CONFIDENCE_THRESHOLD = 60;
const HIGH_CONFIDENCE_THRESHOLD = 80;

const POSITIVE_TERMS = [
  ["peningkatan kualitas pelayanan", 3.2],
  ["peningkatan kualitas layanan", 3.2],
  ["kualitas pelayanan meningkat", 3.1],
  ["kualitas layanan meningkat", 3.1],
  ["meningkatkan kualitas pelayanan", 3.2],
  ["meningkatkan kualitas layanan", 3.2],
  ["meningkatkan mutu pelayanan", 3.1],
  ["meningkatkan mutu layanan", 3.1],
  ["pelayanan semakin baik", 2.8],
  ["layanan semakin baik", 2.8],
  ["tenaga medis profesional", 2.6],
  ["kompetensi tenaga medis", 2.3],
  ["peningkatan kapasitas sdm", 2.4],
  ["penguatan kapasitas sdm", 2.4],
  ["kerja sama strategis", 2.5],
  ["kolaborasi strategis", 2.4],
  ["memberikan manfaat", 2.1],
  ["bermanfaat bagi masyarakat", 2.3],
  ["rumah sakit rujukan utama", 2.3],
  ["operasi berjalan lancar", 2.7],
  ["penanganan cepat dan tepat", 2.7],
  ["keberhasilan pengobatan", 2.8],
  ["keberhasilan penanganan", 2.7],
  ["keberhasilan operasi", 2.9],
  ["berhasil menyelamatkan", 2.9],
  ["berhasil mengoperasi", 2.8],
  ["berhasil menyembuhkan", 2.8],
  ["berhasil memulihkan", 2.7],
  ["berhasil menangani", 2.7],
  ["sukses menangani", 2.6],
  ["sukses menyelenggarakan", 2.3],
  ["sukses menggelar", 2.2],
  ["berjalan dengan baik", 2.1],
  ["berjalan lancar", 2.0],
  ["tertangani dengan baik", 2.5],
  ["kondisi pasien membaik", 2.3],
  ["kondisi pasien berangsur membaik", 2.8],
  ["pasien berhasil sembuh", 2.7],
  ["berangsur pulih", 2.0],
  ["peningkatan pelayanan", 2.8],
  ["peningkatan layanan", 2.7],
  ["peningkatan kualitas", 2.6],
  ["peningkatan mutu", 2.7],
  ["transformasi layanan", 2.5],
  ["transformasi pelayanan", 2.5],
  ["digitalisasi layanan", 2.2],
  ["modernisasi fasilitas", 2.3],
  ["mendapat penghargaan", 2.9],
  ["meraih penghargaan", 3.1],
  ["menerima penghargaan", 2.9],
  ["raih penghargaan", 3.0],
  ["meraih prestasi", 2.8],
  ["meraih predikat", 2.5],
  ["predikat terbaik", 2.8],
  ["peringkat terbaik", 2.7],
  ["mendapat apresiasi", 2.7],
  ["menuai apresiasi", 2.7],
  ["apresiasi masyarakat", 2.7],
  ["respons positif", 2.4],
  ["sambutan positif", 2.4],
  ["tanggapan positif", 2.3],
  ["testimoni positif", 2.4],
  ["pengembangan fasilitas", 2.4],
  ["penambahan fasilitas", 2.2],
  ["fasilitas baru", 2.2],
  ["fasilitas modern", 2.3],
  ["peralatan medis modern", 2.4],
  ["alat kesehatan modern", 2.4],
  ["inovasi pelayanan", 2.6],
  ["inovasi layanan", 2.5],
  ["inovasi teknologi", 2.3],
  ["pelayanan membaik", 2.7],
  ["layanan membaik", 2.5],
  ["kepuasan pasien", 2.5],
  ["kepuasan masyarakat", 2.5],
  ["pasien puas", 2.4],
  ["merasa puas", 2.2],
  ["layanan unggulan", 2.4],
  ["pelayanan berkualitas", 2.6],
  ["akses layanan lebih mudah", 2.5],
  ["akses pelayanan lebih mudah", 2.5],
  ["waktu tunggu berkurang", 2.8],
  ["waktu tunggu lebih singkat", 2.7],
  ["mempercepat waktu tunggu", 2.7],
  ["pasien tidak perlu menunggu lama", 2.7],
  ["proses pendaftaran lebih mudah", 2.5],
  ["mengurangi waktu tunggu", 2.7],
  ["meningkatkan keselamatan pasien", 2.8],
  ["perawatan sesuai standar", 2.5],
  ["pasien dinyatakan sembuh", 2.7],
  ["pasien kembali pulih", 2.4],
  ["menyelamatkan nyawa pasien", 3.1],
  ["keluarga mengapresiasi", 2.6],
  ["keluarga memuji", 2.5],
  ["dipuji pasien", 2.5],
  ["mendapat pujian", 2.4],
  ["puas dengan pelayanan", 2.7],
  ["sangat terbantu", 2.4],
  ["layanan lebih cepat", 2.4],
  ["pelayanan lebih cepat", 2.5],
  ["akses kesehatan meningkat", 2.2],
  ["layanan terpadu", 2.0],
  ["pelayanan prima", 3.0],
  ["layanan prima", 3.0],
  ["pelayanan terbaik", 2.8],
  ["layanan terbaik", 2.8],
  ["pelayanan ramah", 2.3],
  ["pelayanan cepat", 2.3],
  ["layanan cepat", 2.2],
  ["pelayanan baik", 2.3],
  ["layanan baik", 2.3],
  ["penanganan cepat", 2.3],
  ["sigap menangani", 2.3],
  ["respons cepat", 2.2],
  ["respon cepat", 2.2],
  ["mempermudah pasien", 2.3],
  ["mempermudah akses", 2.2],
  ["mempercepat pelayanan", 2.4],
  ["memperkuat layanan", 2.3],
  ["berkomitmen meningkatkan", 2.2],
  ["komitmen meningkatkan", 2.2],
  ["ucapan terima kasih", 2.1],
  ["terima kasih", 1.8],
  ["berterima kasih", 2.0],
  ["terbantu", 1.8],
  ["akreditasi paripurna", 2.9],
  ["terakreditasi paripurna", 2.9],
  ["lulus akreditasi", 2.6],
  ["meningkatkan kualitas", 2.4],
  ["meningkatkan pelayanan", 2.4],
  ["meningkatkan layanan", 2.3],
  ["meningkatkan mutu", 2.4],
  ["mengalami peningkatan", 2.0],
  ["prestasi gemilang", 2.7],
  ["dedikasi tinggi", 2.2],
  ["mengapresiasi", 2.3],
  ["diapresiasi", 2.3],
  ["akreditasi", 1.9],
  ["penghargaan", 2.1],
  ["prestasi", 2.1],
  ["inovasi", 1.7],
  ["apresiasi", 1.9],
  ["memuaskan", 2.1],
  ["membanggakan", 2.1],
  ["profesional", 1.7],
  ["berkualitas", 1.8],
  ["responsif", 1.7],
  ["unggulan", 1.7],
  ["terpercaya", 1.7],
  ["terdepan", 1.6],
  ["berhasil", 1.8],
  ["optimal", 1.7],
  ["sukses", 1.8],
  ["membaik", 1.8],
  ["terbaik", 2.0],
  ["nyaman", 1.5],
  ["sigap", 1.7],
  ["ramah", 1.6],
  ["bagus", 1.6],
  ["hebat", 1.6],
  ["mantap", 1.5],
  ["positif", 1.5],
  ["efektif", 1.5],
  ["efisien", 1.5],
  ["sembuh", 1.5],
  ["baik", 1.6],
  ["puas", 1.7],
  // --- Konteks positif kesiapan dan layanan rumah sakit (berita SIKOM) ---
  ["ditetapkan sebagai rumah sakit rujukan utama", 3.2],
  ["dipilih sebagai rumah sakit rujukan utama", 3.2],
  ["rumah sakit rujukan utama porprov", 3.2],
  ["ditetapkan sebagai rujukan utama", 3.0],
  ["rumah sakit rujukan", 2.5],
  ["menyiapkan tim medis", 2.6],
  ["menyediakan tenaga medis", 2.6],
  ["tim medis siap", 2.4],
  ["tenaga kesehatan siap", 2.4],
  ["siaga medis", 2.4],
  ["tim gawat darurat", 2.6],
  ["medical emergency team", 2.8],
  ["tim emergensi medis", 2.6],
  ["menyediakan ambulans", 2.6],
  ["ambulans siap 24 jam", 2.8],
  ["ambulans 24 jam", 2.6],
  ["menyediakan fasilitas rawat inap", 2.6],
  ["tempat tidur khusus", 2.4],
  ["tempat tidur igd", 2.4],
  ["menyediakan fasilitas medis", 2.6],
  ["fasilitas medis siap", 2.4],
  ["jalur fast-track", 2.6],
  ["jalur pelayanan khusus", 2.5],
  ["mengirimkan dokter dan perawat", 2.4],
  ["pelayanan medis siap", 2.4],
  ["siaga kesehatan", 2.4],
  ["dukungan pelayanan kesehatan", 2.4],
  ["pelayanan kesehatan masyarakat", 2.4],
  ["siap menyediakan layanan", 2.4],
  ["siap menghadapi", 2.2],
  ["pelayanan kesehatan siap", 2.4],
];

const NEGATIVE_TERMS = [
  ["kritik terhadap pelayanan", 3.2],
  ["kritik terhadap manajemen", 3.1],
  ["kritik terhadap kebijakan", 2.9],
  ["keluhan keluarga pasien", 3.1],
  ["ketidakpuasan masyarakat", 3.1],
  ["ketidakpuasan pasien", 3.1],
  ["keterlambatan pelayanan", 3.0],
  ["keterlambatan penanganan", 3.0],
  ["kekurangan tenaga medis", 2.9],
  ["kekurangan fasilitas", 2.7],
  ["keterbatasan fasilitas", 2.5],
  ["fasilitas tidak memadai", 2.8],
  ["alat kesehatan rusak", 2.7],
  ["pelayanan mengecewakan", 3.1],
  ["layanan mengecewakan", 3.1],
  ["kecewa terhadap pelayanan", 3.0],
  ["kecewa dengan pelayanan", 3.0],
  ["mengeluhkan lambatnya", 3.0],
  ["mengeluhkan pelayanan", 2.9],
  ["mengeluhkan layanan", 2.9],
  ["mengeluhkan sikap", 2.7],
  ["mengeluhkan antrean", 2.7],
  ["mengeluhkan antrian", 2.7],
  ["dikeluhkan pasien", 2.9],
  ["dikeluhkan masyarakat", 2.9],
  ["ditolak rumah sakit", 3.4],
  ["menolak rujukan", 2.9],
  ["terlambat ditangani", 2.9],
  ["dinilai lamban", 2.6],
  ["pelayanan lamban", 2.8],
  ["dugaan malapraktik", 3.8],
  ["dugaan malpraktik", 3.8],
  ["dugaan pelanggaran", 3.4],
  ["dugaan penyimpangan", 3.2],
  ["dugaan kelalaian", 3.4],
  ["dugaan korupsi", 3.7],
  ["dugaan pungli", 3.6],
  ["kelalaian medis", 3.8],
  ["kesalahan prosedur", 3.2],
  ["melanggar prosedur", 3.3],
  ["menyalahi prosedur", 3.2],
  ["pelanggaran prosedur", 3.2],
  ["pelanggaran etik", 3.1],
  ["maladministrasi", 3.2],
  ["dilaporkan ke polisi", 3.2],
  ["diperiksa polisi", 2.9],
  ["kasus hukum", 2.8],
  ["gugatan hukum", 2.9],
  ["pasien terlantar", 3.8],
  ["pasien telantar", 3.8],
  ["penolakan pasien", 3.4],
  ["menolak pasien", 3.4],
  ["kritik pelayanan", 3.0],
  ["keluhan pelayanan", 3.1],
  ["keluhan layanan", 3.1],
  ["keluhan pasien", 2.9],
  ["keluhan masyarakat", 2.8],
  ["pelayanan buruk", 3.1],
  ["layanan buruk", 3.1],
  ["masalah pelayanan", 2.8],
  ["gangguan pelayanan", 2.8],
  ["gangguan layanan", 2.7],
  ["pelayanan terganggu", 2.7],
  ["layanan terhenti", 2.8],
  ["layanan poliklinik terhenti", 3.1],
  ["pelayanan poliklinik terganggu", 3.0],
  ["layanan rawat jalan terhenti", 3.0],
  ["pelayanan lambat", 2.7],
  ["layanan lambat", 2.7],
  ["penanganan lambat", 2.7],
  ["berbelit-belit", 2.4],
  ["kekurangan dokter", 2.7],
  ["kekurangan perawat", 2.7],
  ["kekurangan obat", 2.7],
  ["stok obat habis", 2.6],
  ["antrean menumpuk", 2.5],
  ["antrean panjang", 2.4],
  ["antrian panjang", 2.4],
  ["gagal melayani", 3.3],
  ["pelayanan tidak sesuai standar", 3.4],
  ["penanganan tidak sesuai prosedur", 3.5],
  ["ditolak tanpa penjelasan", 3.5],
  ["ditolak tanpa alasan", 3.4],
  ["pasien tidak memperoleh penanganan", 3.4],
  ["keluhan tidak ditanggapi", 3.2],
  ["tidak mendapat penjelasan", 2.8],
  ["tidak mendapat informasi", 2.7],
  ["pasien dirugikan", 3.0],
  ["diperlakukan kasar", 3.0],
  ["kesalahan diagnosis", 3.5],
  ["salah diagnosis", 3.4],
  ["keluarga melaporkan kelalaian", 3.4],
  ["kondisi memburuk akibat keterlambatan", 3.6],
  ["menunggu berjam-jam", 2.7],
  ["berjam-jam tanpa kepastian", 2.8],
  ["layanan lumpuh", 3.0],
  ["layanan terganggu", 2.8],
  ["pelayanan tidak berjalan", 2.8],
  ["obat tidak tersedia", 2.8],
  ["komplain pasien", 2.6],
  ["pengaduan pasien", 2.5],
  ["prosedur dilanggar", 3.2],
  ["gagal menangani", 2.8],
  ["pungutan liar", 3.6],
  ["kinerja buruk", 2.9],
  ["fasilitas rusak", 2.5],
  ["tidak profesional", 2.8],
  ["tidak memadai", 2.3],
  ["kurang memadai", 2.1],
  ["tidak layak", 2.3],
  ["tidak ramah", 2.3],
  ["tidak responsif", 2.4],
  ["sikap kasar", 2.6],
  ["menuai kecaman", 2.8],
  ["menuai kritik", 2.6],
  ["menuai sorotan", 2.2],
  ["menunggu lama", 2.2],
  ["merugikan pasien", 3.0],
  ["kritik keras", 2.7],
  ["kritik tajam", 2.6],
  ["teguran keras", 2.7],
  ["sorotan tajam", 2.3],
  ["aksi protes", 2.6],
  ["unjuk rasa", 2.5],
  ["tidak mengalami peningkatan", 2.2],
  ["belum mengalami peningkatan", 2.0],
  ["tidak ada peningkatan", 2.1],
  ["tidak memuaskan", 2.4],
  ["kurang memuaskan", 2.2],
  ["belum optimal", 1.9],
  ["tidak optimal", 2.1],
  ["kurang optimal", 1.9],
  ["tidak berhasil", 2.1],
  ["kurang baik", 1.9],
  ["kurang puas", 2.0],
  ["obat kosong", 2.5],
  ["diskriminatif", 3.0],
  ["diskriminasi", 3.1],
  ["mengecewakan", 2.3],
  ["mengkhawatirkan", 1.8],
  ["memprihatinkan", 2.1],
  ["mengeluhkan", 2.3],
  ["dikeluhkan", 2.3],
  ["keluhkan", 2.2],
  ["mengeluh", 2.0],
  ["dipolisikan", 3.2],
  ["malapraktik", 3.8],
  ["malpraktik", 3.8],
  ["pelanggaran", 2.7],
  ["terbengkalai", 2.7],
  ["ditelantarkan", 3.5],
  ["diabaikan", 2.5],
  ["mengabaikan", 2.6],
  ["kecerobohan", 2.9],
  ["kelalaian", 2.9],
  ["ceroboh", 2.6],
  ["lalai", 2.7],
  ["terlambat", 1.8],
  ["korupsi", 3.8],
  ["pungli", 3.6],
  ["suap", 3.4],
  ["keluhan", 1.8],
  ["kebocoran", 2.4],
  ["investigasi", 2.0],
  ["diselidiki", 2.0],
  ["kegagalan", 2.5],
  ["kritik", 1.9],
  ["kecaman", 2.4],
  ["somasi", 2.6],
  ["digugat", 2.7],
  ["protes", 2.1],
  ["polemik", 2.0],
  ["kisruh", 2.3],
  ["lamban", 2.2],
  ["lambat", 1.7],
  ["kecewa", 2.0],
  ["gagal", 2.1],
  ["buruk", 1.9],
  ["jelek", 1.7],
  ["parah", 1.9],
  ["bobrok", 2.5],
];

const NEUTRAL_EVENT_PATTERNS = [
  /\bpembukaan program pendidikan\b/i,
  /\bpenerimaan peserta\b/i,
  /\bpenerimaan mahasiswa\b/i,
  /\bpembukaan pendaftaran\b/i,
  /\bmembuka pendaftaran\b/i,
  /\bpenerimaan peserta didik\b/i,
  /\borientasi peserta\b/i,
  /\bkunjungan kerja\b/i,
  /\bmenerima kunjungan\b/i,
  /\baudiensi\b/i,
  /\brapat koordinasi\b/i,
  /\brapat\b/i,
  /\bmenggelar rapat\b/i,
  /\bperesmian\b/i,
  /\bsosialisasi\b/i,
  /\bseminar\b/i,
  /\bsimposium\b/i,
  /\blokakarya\b/i,
  /\bworkshop\b/i,
  /\bwebinar\b/i,
  /\bkegiatan rutin\b/i,
  /\bprogram rutin\b/i,
  /\bpertemuan rutin\b/i,
  /\bkonferensi pers\b/i,
  /\bsiaran pers\b/i,
  /\bpengumuman\b/i,
  /\bpemberitahuan\b/i,
  /\bjadwal pelayanan\b/i,
  /\bjadwal layanan\b/i,
  /\bjadwal poliklinik\b/i,
  /\bjadwal operasi\b/i,
  /\bjam operasional\b/i,
  /\balur pendaftaran\b/i,
  /\bkegiatan edukasi\b/i,
  /\bedukasi kesehatan\b/i,
  /\bpenyuluhan kesehatan\b/i,
  /\bkerja sama\b/i,
  /\binformasi administratif\b/i,
  /\bdonor darah\b/i,
  /\bbakti sosial\b/i,
  /\bapel pagi\b/i,
  /\bnota kesepahaman\b/i,
  /\bserah terima jabatan\b/i,
  /\bpelantikan\b/i,
  /\b(?:tidak ada|tidak ditemukan|belum ditemukan)\s+(?:keluhan|komplain|aduan)\b/i,
  /\b(?:tidak ditemukan|tidak terbukti|belum terbukti)\s+(?:pelanggaran|kelalaian|malpraktik|maladministrasi)\b/i,
  /\b(?:menangani|merawat|memeriksa)\s+pasien\b/i,
  /\bjumlah pasien\b/i,
  /\b(?:membahas|meninjau|menyampaikan|mengumumkan|melaksanakan)\s+(?:agenda|program|kegiatan|jadwal|informasi)\b/i,
];

const NEGATIONS = new Set(["tidak", "tak", "tiada", "bukan", "belum", "tanpa", "nihil"]);
const NEGATION_NON_EXCLUDING = new Set([
  "tidak hanya",
  "tak hanya",
  "bukan hanya",
  "bukan cuma",
  "tidak sekadar",
  "tak sekadar",
  "bukan sekadar",
]);
const INTENSIFIERS = new Set([
  "sangat",
  "amat",
  "sungguh",
  "benar",
  "sekali",
  "terlalu",
  "makin",
  "semakin",
  "kian",
  "paling",
  "begitu",
  "signifikan",
  "drastis",
]);
const DIMINISHERS = new Set(["agak", "sedikit", "relatif", "cukup", "lumayan", "sebagian"]);
const CLEARANCE_TERMS =
  /\b(?:pelanggaran|kelalaian|malpraktik|malapraktik|pungli|pungutan liar|korupsi|diskriminasi|maladministrasi|kesalahan prosedur|keluhan|komplain|aduan)\b/i;
const TARGET_INSTITUTION = /\b(?:rsup|rs|rumah\s*sakit(?:\s+umum\s+pusat)?)\s*(?:\(rs\)\s*)?(?:h[.\s]+)?adam\s+malik\b|\badam\s+malik\s+medan\b/i;
const INSTITUTION_REFERENCE = TARGET_INSTITUTION;
const SPECIFIC_HOSPITAL_TERMS =
  /\b(?:igd|icu|poliklinik|poli|petugas|dokter|perawat|pasien|obat|loket|farmasi|antrean|antrian|pendaftaran|ruang perawatan|tenaga medis|tim medis|instalasi gawat darurat|rawat jalan|rawat inap|rsup|rs|adam malik|rumah sakit|rumahsakit)\b/i;
const HOSPITAL_TARGET_CONTEXT =
  /\b(?:rsup|adam malik|rumah sakit|rumahsakit|manajemen|direktur|pihak rs|pelayanan|layanan|fasilitas|instalasi|igd|icu|poliklinik|poli|tenaga medis|tim medis|dokter|perawat|petugas|loket|antrean|antrian|farmasi|kinerja)\b/i;
const HEALTH_CONTEXT =
  /\b(?:rsup|rumah sakit|rumahsakit|pasien|pelayanan|layanan|dokter|perawat|tenaga kesehatan|medis|adam malik|igd|icu)\b/i;
const DENIAL_CONTEXT =
  /\b(?:membantah|bantah|menepis|tepis|menyangkal|sangkal|bantahan|klarifikasi|mengklarifikasi|meluruskan|luruskan|tidak ditemukan|tidak terbukti|belum terbukti|tidak benar|hoaks|fitnah)\b/i;
const ALLEGATION_HEDGE =
  /\b(?:diduga|disinyalir|ditengarai|berpotensi|masih dalam penyelidikan|dalam penyelidikan|masih diselidiki|tengah diselidiki|dalam pemeriksaan|dituding|diisukan|dugaan)\b/i;
const CONFIRMED_CLAIM =
  /\b(?:terbukti|dipastikan|dikonfirmasi|fakta(?:nya)?|hasil (?:audit|investigasi|pemeriksaan) (?:menemukan|menyimpulkan|membuktikan))\b/i;
const MEDICAL_EVENT_CONTEXT =
  /\b(?:penyakit|kanker|tumor|stroke|jantung|diabetes|infeksi|demam berdarah|dbd|tbc|tuberkulosis|hiv|covid|penyakit menular|wabah|pandemi|pasien kritis|kondisi kritis|ruang icu|icu|igd|operasi|bedah|meninggal|meninggal dunia|wafat|kematian|kecelakaan|laka lantas|keadaan darurat|gawat darurat|bencana|banjir|gempa|longsor|perawatan intensif|rawat inap|rawat jalan|cuci darah)\b/i;
const ATTRIBUTION_CONTEXT =
  /\b(?:menurut|kata|ujar|tutur|ungkap|sebut|mengaku|klaim|menilai|mengatakan|menyatakan)\b/i;
const CONCESSION_MARKERS = /\b(?:meskipun|walaupun|walau|kendati|biarpun)\b/i;
const REVERSAL_MARKERS = /\b(?:tetapi|namun|sebaliknya|melainkan)\b/i;

const TOPIC_TERMS = [
  ["pelayanan", /\b(?:pelayanan|layanan)\b/i],
  ["pasien", /\bpasien\b/i],
  ["tenaga kesehatan", /\b(?:dokter|perawat|tenaga kesehatan|medis|sdm)\b/i],
  ["penghargaan", /\b(?:penghargaan|prestasi|akreditasi)\b/i],
  [
    "kegiatan",
    /\b(?:kegiatan|acara|kunjungan|sosialisasi|rapat|peresmian|edukasi|seminar|pendidikan)\b/i,
  ],
  ["kerja sama", /\b(?:kolaborasi|kerja sama|bekerja sama|mou)\b/i],
  ["fasilitas", /\b(?:fasilitas|gedung|alat kesehatan)\b/i],
  ["kebijakan", /\b(?:kebijakan|aturan|regulasi|pengumuman|jadwal)\b/i],
  ["penyakit", /\b(?:penyakit|kanker|tumor|infeksi|diabetes|demam berdarah|menular|langka)\b/i],
  ["penelitian", /\b(?:penelitian|riset|studi|inovasi|pendidikan)\b/i],
];

const HTML_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "-",
  mdash: "-",
  lsquo: "'",
  rsquo: "'",
  ldquo: '"',
  rdquo: '"',
  hellip: "...",
};

function decodeHtmlEntities(value) {
  return String(value || "").replace(
    /&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|ndash|mdash|lsquo|rsquo|ldquo|rdquo|hellip);/gi,
    (entity, code) => {
      if (code[0] !== "#") {
        return HTML_ENTITIES[code.toLowerCase()] || entity;
      }
      const codePoint =
        code[1].toLowerCase() === "x"
          ? Number.parseInt(code.slice(2), 16)
          : Number.parseInt(code.slice(1), 10);
      return codePoint > 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : " ";
    },
  );
}

function cleanRawText(value) {
  return decodeHtmlEntities(
    String(value || "")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
      .replace(
        /<(?:br|\/p|\/div|\/li|\/h[1-6]|\/section|\/article|\/main|\/blockquote|\/tr)\b[^>]*>/gi,
        "\n",
      )
      .replace(/<[^>]*>/g, " "),
  )
    .replace(/\u00a0/g, " ")
    .normalize("NFKC")
    .replace(/[“”„‟]/g, '"')
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[–—]/g, "-")
    .split(/\r?\n/)
    .map((line) => line.replace(/[^\S\n]+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}

function normalizeInline(value) {
  return cleanRawText(value).toLowerCase().replace(/\s+/g, " ").trim();
}

function splitSentences(rawText) {
  const cleaned = cleanRawText(rawText);
  if (!cleaned) return [];
  const parts = [];
  for (const line of cleaned.split(/\n+/)) {
    const subParts = line
      .split(/(?<=[.!?])\s+|;+\s*/)
      .map((part) => part.toLowerCase().replace(/\s+/g, " ").trim())
      .filter(Boolean);
    parts.push(...subParts);
  }
  return parts;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findQuoteSpans(sentence) {
  const spans = [];
  const doubleQuoteRegex = /"([^"]+)"/g;
  let match;
  while ((match = doubleQuoteRegex.exec(sentence))) {
    spans.push([match.index, match.index + match[0].length]);
  }
  const singleQuoteRegex = /(?:^|[\s([.,:])'([^']+)'(?=$|[\s)\].!?,:;])/g;
  while ((match = singleQuoteRegex.exec(sentence))) {
    const start = sentence.indexOf("'", match.index);
    spans.push([start, match.index + match[0].length]);
  }
  return spans;
}

function isInSpans(start, end, spans) {
  return spans.some(([s, e]) => start >= s && end <= e);
}

function isMedicalCompoundFalsePositive(sentence, match) {
  const after = sentence.slice(match.end).trimStart();
  const before = sentence.slice(0, match.start).trimEnd();
  if (match.phrase === "mengalami peningkatan") {
    return /\b(?:kasus|penyakit|infeksi|kematian|pasien|angka|penderita|dbd|covid|kunjungan)\b/i.test(
      before,
    );
  }
  if (match.phrase === "gagal") {
    return /^(?:ginjal|jantung|napas|nafas|hati|organ|tumbuh|fungsi|multiorgan)\b/.test(after);
  }
  if (match.phrase === "parah") {
    const medicalBefore =
      /\b(?:luka|cedera|kondisi|sakit|penyakit|kecelakaan|tabrakan|banjir|bencana|infeksi|komplikasi|gejala|stadium)\b\s*$/i.test(
        before,
      );
    const medicalAfter = /^(?:di alami|dialami|akibat kecelakaan)\b/.test(after);
    const serviceContext =
      /\b(?:pelayanan|layanan|antrean|antrian|fasilitas|kinerja|kerusakan fasilitas)\b/.test(
        before,
      );
    return (medicalBefore || medicalAfter) && !serviceContext;
  }
  if (match.phrase === "mengkhawatirkan") {
    const medicalSubject = /\b(?:kondisi pasien|penyakit|wabah|kasus|gejala|cuaca|banjir)\b/i.test(
      before,
    );
    const serviceContext = /\b(?:pelayanan|layanan|fasilitas|kinerja|manajemen)\b/.test(
      `${before} ${after}`,
    );
    return medicalSubject && !serviceContext;
  }
  if (match.phrase === "keluhan") {
    const symptomFollows =
      /^(?:nyeri|demam|batuk|sesak|sakit|pusing|mual|gatal|muntah|lemas|diare|kesehatan|fisik)\b/.test(
        after,
      );
    const serviceContext =
      /\b(?:pelayanan|layanan|antrean|antrian|petugas|lambat|buruk|mengeluhkan)\b/.test(
        `${before} ${after}`,
      );
    return symptomFollows && !serviceContext;
  }
  return false;
}

function collectSentenceMatches(sentence) {
  const matches = [];
  for (const [sentiment, entries] of [
    ["positive", POSITIVE_TERMS],
    ["negative", NEGATIVE_TERMS],
  ]) {
    for (const [phrase, weight] of entries) {
      const pattern = new RegExp(`(^|[^a-z0-9])(${escapeRegex(phrase)})(?=$|[^a-z0-9])`, "g");
      let match;
      while ((match = pattern.exec(sentence))) {
        const start = match.index + match[1].length;
        const end = start + match[2].length;
        const candidate = { start, end, sentiment, weight, phrase };
        if (isMedicalCompoundFalsePositive(sentence, candidate)) continue;
        matches.push(candidate);
      }
    }
  }

  matches.sort(
    (left, right) => left.start - right.start || right.end - left.start - (left.end - left.start),
  );
  const nonOverlapping = [];
  let lastEnd = -1;
  for (const match of matches) {
    if (match.start < lastEnd) continue;
    nonOverlapping.push(match);
    lastEnd = match.end;
  }
  return nonOverlapping;
}

function clausePrefixWords(sentence, start) {
  const before = sentence.slice(0, start);
  const boundaryMatches = [
    ...before.matchAll(
      /(?:,|:\s|\(|\b(?:tetapi|namun|melainkan|sedangkan|meski|meskipun|walaupun|walau|padahal|sementara|sebaliknya)\b)/g,
    ),
  ];
  const lastBoundary = boundaryMatches.length
    ? boundaryMatches[boundaryMatches.length - 1].index +
      boundaryMatches[boundaryMatches.length - 1][0].length
    : 0;
  let clause = before.slice(lastBoundary);
  // Stop cross-conjunction bleed (e.g. "pelayanan tidak buruk dan pelayanan baik")
  const danIndex = clause.search(/\b(?:dan|serta)\b(?![^a-z0-9]*$)/);
  if (danIndex >= 0) {
    const afterDan = clause.slice(danIndex).replace(/^\b(?:dan|serta)\b\s*/, "");
    const beforeDan = clause.slice(0, danIndex);
    if (!/\b(?:tidak|tak|bukan|belum|tanpa|kurang)\s*$/.test(beforeDan)) {
      clause = afterDan;
    }
  }
  return (clause.match(/[a-z0-9]+/g) || []).slice(-5);
}

function trailingModifiers(sentence, end) {
  const after = sentence.slice(end).trimStart();
  const words = (after.match(/^[a-z0-9]+(?:\s+[a-z0-9]+)?/) || [""])[0].split(/\s+/);
  return {
    first: words[0] || "",
    pair: words.join(" "),
  };
}

function attributionSource(sentence, matchStart) {
  const prefix = sentence.slice(0, matchStart);
  if (/\b(?:keluarga pasien|keluarga|pasien|pengunjung|warga|masyarakat)\b/i.test(prefix)) {
    return "pasien_atau_masyarakat";
  }
  if (/\b(?:rsup|rumah sakit|pihak rs|manajemen|direktur|humas)\b/i.test(prefix)) {
    return "rumah_sakit";
  }
  if (/\b(?:polisi|penyidik|ombudsman|pengawas|inspektorat|kementerian|dprd)\b/i.test(prefix)) {
    return "otoritas_atau_pengawas";
  }
  return "tidak_teridentifikasi";
}

function contrastMultiplier(sentence, matchStart) {
  const before = sentence.slice(0, matchStart);
  const after = sentence.slice(matchStart);

  // "Meskipun/Walaupun X, Y": X is conceded (0.45x), Y is emphasized (1.1x)
  const concessionIdx = sentence.search(CONCESSION_MARKERS);
  if (concessionIdx >= 0) {
    const commaAfterConcession = sentence.indexOf(",", concessionIdx);
    if (commaAfterConcession > concessionIdx) {
      if (matchStart > concessionIdx && matchStart < commaAfterConcession) return 0.45;
      if (matchStart > commaAfterConcession) return 1.1;
    }
  }

  // "X, tetapi/namun/sebaliknya Y": X is background (0.75x), Y is main evaluation (1.1x)
  const reversalMatch = sentence.match(REVERSAL_MARKERS);
  if (reversalMatch && reversalMatch.index != null) {
    if (matchStart < reversalMatch.index) return 0.75;
    if (matchStart > reversalMatch.index) return 1.1;
  }

  // Fallback if contrast marker appears directly before or after
  if (CONCESSION_MARKERS.test(before) && !after.includes(",")) return 0.65;
  return 1;
}

function scoreSentences(rawText, scale, phraseCounts, uniqueSignals, evidenceItems) {
  const sentences = splitSentences(rawText);
  let positive = 0;
  let negative = 0;
  let neutralEventCount = 0;
  const neutralSignals = [];
  let hospitalTargetSentences = 0;
  let medicalContextSentences = 0;
  let hedgeOnlyCount = 0;
  let nonHedgedNegativeCount = 0;
  let posSentences = 0;
  let negSentences = 0;
  let neuSentences = 0;
  let unquotedNegSentences = 0;
  let quotedOnlyNegSentences = 0;
  let unquotedPosSentences = 0;
  let quotedOnlyPosSentences = 0;
  let denialCount = 0;

  for (const sentence of sentences) {
    const quoteSpans = findQuoteSpans(sentence);
    const hasDenial = DENIAL_CONTEXT.test(sentence);
    const denialIndex = sentence.search(DENIAL_CONTEXT);
    const hasHedge = ALLEGATION_HEDGE.test(sentence) && !CONFIRMED_CLAIM.test(sentence);
    const hasMedical = MEDICAL_EVENT_CONTEXT.test(sentence);
    const hasHealthContext = HEALTH_CONTEXT.test(sentence);
    const hasHospitalTarget = HOSPITAL_TARGET_CONTEXT.test(sentence);
    const matchedNeutralPatterns = NEUTRAL_EVENT_PATTERNS.filter((pattern) =>
      pattern.test(sentence),
    );
    const hasNeutralEvent = matchedNeutralPatterns.length > 0;

    if (hasNeutralEvent) {
      neutralEventCount += 1;
      neutralSignals.push(
        ...matchedNeutralPatterns.map((p) => sentence.match(p)?.[0]).filter(Boolean),
      );
    }
    if (hasMedical) medicalContextSentences += 1;
    if (hasHospitalTarget) hospitalTargetSentences += 1;
    if (hasDenial) denialCount += 1;

    const otherHospital = /\b(?:rumah sakit lain|(?:rsup|rs|rumah sakit)\s+(?:bunda|siloam|citra|sejahtera|sardjito|harapan kita|sanglah|cipt[o a]|mitra))\b/i.test(sentence);
    const matches = otherHospital && !TARGET_INSTITUTION.test(sentence) ? [] : collectSentenceMatches(sentence);

    if (matches.length === 0) {
      neuSentences += 1;
      continue;
    }

    let sentPos = 0;
    let sentNeg = 0;
    let sentHasUnquotedNeg = false;
    let sentHasUnquotedPos = false;
    let sentHasQuotedNeg = false;
    let sentHasQuotedPos = false;

    for (const match of matches) {
      const words = clausePrefixWords(sentence, match.start);
      const phraseBefore = words.join(" ");
      const trailing = trailingModifiers(sentence, match.end);

      const nonExcludingNeg = [...NEGATION_NON_EXCLUDING].some((expr) =>
        phraseBefore.endsWith(expr),
      );
      const hasStandardNegation = !nonExcludingNeg && words.some((word) => NEGATIONS.has(word));
      const hasKurangBeforePositive =
        match.sentiment === "positive" && !nonExcludingNeg && words.includes("kurang");
      const negated = hasStandardNegation || hasKurangBeforePositive;

      const intensified =
        words.some((word) => INTENSIFIERS.has(word)) ||
        trailing.first === "sekali" ||
        trailing.first === "signifikan" ||
        trailing.pair === "secara signifikan";
      const diminished = !negated && words.some((word) => DIMINISHERS.has(word));

      const inQuote = isInSpans(match.start, match.end, quoteSpans);
      const reversalAfterDenial =
        hasDenial &&
        denialIndex >= 0 &&
        match.start > denialIndex &&
        REVERSAL_MARKERS.test(sentence.slice(denialIndex, match.start));
      const afterDenial =
        hasDenial && denialIndex >= 0 && match.start > denialIndex && !reversalAfterDenial;
      const deniedClaim = hasDenial && (inQuote || afterDenial) && match.sentiment === "negative";
      const attributionWindow = sentence.slice(
        Math.max(0, match.start - 90),
        Math.min(sentence.length, match.end + 45),
      );
      const hasNearbyAttribution = ATTRIBUTION_CONTEXT.test(attributionWindow);

      let effectiveSentiment = match.sentiment;
      let weight = match.weight * scale;

      if (negated) {
        if (match.sentiment === "positive") {
          effectiveSentiment = "negative";
          weight *= 0.9;
        } else {
          if (CLEARANCE_TERMS.test(match.phrase)) {
            effectiveSentiment = "positive";
            weight = Math.min(weight * 0.15, 0.4);
          } else {
            effectiveSentiment = "positive";
            weight = Math.min(weight * 0.2, 0.45);
          }
        }
      }

      if (intensified) weight *= 1.35;
      if (diminished) weight *= 0.55;

      // Apply rhetorical contrast weighting (meskipun/tetapi/namun)
      weight *= contrastMultiplier(sentence, match.start);

      // Institutional focus vs external non-hospital emotional context
      const nearbyTarget = sentence.slice(
        Math.max(0, match.start - 70),
        Math.min(sentence.length, match.end + 70),
      );
      if (HOSPITAL_TARGET_CONTEXT.test(nearbyTarget)) {
        weight *= 1.05;
      } else if (hasHospitalTarget || hasHealthContext) {
        weight *= 0.78;
      } else {
        weight *= 0.62;
      }
      if (!hasHospitalTarget && hasMedical && effectiveSentiment === "negative") {
        weight *= 0.55;
      }

      if (deniedClaim && !negated) {
        weight *= 0.15;
      } else if (
        inQuote ||
        (hasNearbyAttribution && match.sentiment === "negative" && !hasDenial)
      ) {
        weight *= inQuote ? 0.7 : 0.85;
      }

      if (hasHedge && effectiveSentiment === "negative" && !deniedClaim && !negated) {
        const explicitAllegation = /^dugaan\b/.test(match.phrase);
        if (!explicitAllegation) {
          weight *= 0.85;
        }
        hedgeOnlyCount += 1;
      } else if (weight >= 0.4 && !deniedClaim && effectiveSentiment === "negative") {
        nonHedgedNegativeCount += 1;
      }

      // Diminishing returns for repeated identical phrases across the article
      const signalKey = `${effectiveSentiment}:${match.phrase}`;
      const priorCount = phraseCounts.get(signalKey) || 0;
      phraseCounts.set(signalKey, priorCount + 1);
      const repeatFactor =
        priorCount === 0 ? 1 : priorCount === 1 ? 0.45 : priorCount === 2 ? 0.2 : 0.05;
      weight *= repeatFactor;

      if (weight <= 0.05) continue;

      if (!deniedClaim) {
        uniqueSignals.add(signalKey);
        evidenceItems.push({
          phrase: match.phrase,
          sentiment: effectiveSentiment,
          weight: Number(weight.toFixed(2)),
          negated,
          quoted: inQuote,
          hedged: hasHedge && effectiveSentiment === "negative",
          source:
            inQuote || hasNearbyAttribution
              ? attributionSource(sentence, match.start)
              : "narasi_berita",
        });
      }

      if (effectiveSentiment === "positive") {
        sentPos += weight;
        if (inQuote) sentHasQuotedPos = true;
        else sentHasUnquotedPos = true;
      } else {
        sentNeg += weight;
        if (inQuote) sentHasQuotedNeg = true;
        else sentHasUnquotedNeg = true;
      }
    }

    positive += sentPos;
    negative += sentNeg;

    if (sentPos > sentNeg + 0.3) {
      posSentences += 1;
      if (sentHasUnquotedPos) unquotedPosSentences += 1;
      else if (sentHasQuotedPos) quotedOnlyPosSentences += 1;
    } else if (sentNeg > sentPos + 0.3) {
      negSentences += 1;
      if (sentHasUnquotedNeg) unquotedNegSentences += 1;
      else if (sentHasQuotedNeg) quotedOnlyNegSentences += 1;
    } else {
      neuSentences += 1;
    }
  }

  return {
    positive,
    negative,
    neutralEventCount,
    neutralSignals: [...new Set(neutralSignals)].slice(0, 5),
    hospitalTargetSentences,
    medicalContextSentences,
    hedgeOnlyCount,
    nonHedgedNegativeCount,
    denialCount,
    posSentences,
    negSentences,
    neuSentences,
    unquotedNegSentences,
    quotedOnlyNegSentences,
    unquotedPosSentences,
    quotedOnlyPosSentences,
    sentenceCount: sentences.length,
  };
}

function extractiveSummary(rawContent) {
  const cleaned = cleanRawText(rawContent).replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  return cleaned.split(/\s+/).slice(0, 70).join(" ").slice(0, 600);
}

function extractTopics(text, existingTopics) {
  if (Array.isArray(existingTopics) && existingTopics.length) return existingTopics.slice(0, 3);
  return TOPIC_TERMS.filter(([, pattern]) => pattern.test(text))
    .map(([topic]) => topic)
    .slice(0, 3);
}

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function confidenceTierFor(score) {
  if (score == null) return "Low";
  if (score >= HIGH_CONFIDENCE_THRESHOLD) return "High";
  if (score >= 60) return "Medium";
  return "Low";
}

function confidenceFor({
  tone,
  netScore,
  positive,
  negative,
  evidence,
  balance,
  uniqueSignalCount,
  hasHealthContext,
  hasHospitalTarget,
  limitedInfo,
  wordCount,
  neutralEventCount,
  medicalContextSentences,
  denialCount,
  posSentences,
  negSentences,
  onlyHedged,
  quotedOnlySentences,
  titleConflict,
}) {
  if (!tone) return Math.round(clamp(26 + Math.min(wordCount, 12), 22, 38));

  if (tone === "Neutral") {
    const hasConflict = positive >= 0.9 && negative >= 0.9;
    if (hasConflict) {
      return Math.round(clamp(48 - Math.min(evidence, 6) * 2 - balance * 10, 28, 55));
    }

    if (limitedInfo || wordCount < 6) {
      const base = 30 + (neutralEventCount > 0 ? 8 : 0) + (hasHealthContext ? 5 : 0);
      return Math.round(clamp(base, 22, 52));
    }

    if (denialCount > 0 && hasHospitalTarget && wordCount >= 12) {
      return Math.round(clamp(61 + (neutralEventCount > 0 ? 4 : 0), 58, 70));
    }

    if (neutralEventCount > 0 && (hasHospitalTarget || hasHealthContext) && wordCount >= 12) {
      return Math.round(clamp(60 + Math.min(neutralEventCount, 3) * 4, 60, 74));
    }

    if (medicalContextSentences > 0 && hasHealthContext && wordCount >= 12 && evidence <= 0.6) {
      return Math.round(clamp(60 + Math.min(medicalContextSentences, 2) * 3, 60, 69));
    }

    if (evidence === 0) {
      const base =
        32 + (hasHospitalTarget ? 12 : hasHealthContext ? 7 : 0) + (wordCount >= 18 ? 6 : 0);
      return Math.round(clamp(base, 24, 54));
    }

    return Math.round(clamp(54 - Math.min(evidence, 5) * 3, 25, 55));
  }

  const boundedDirectionalEvidence = Math.min(Math.abs(netScore), uniqueSignalCount * 2.5);
  const strength = Math.min(boundedDirectionalEvidence / 6, 1);
  const diversityFactor = Math.min(uniqueSignalCount / 3, 1);
  const contextAdjustment = hasHospitalTarget ? 12 : hasHealthContext ? 5 : -8;

  const totalSentSentences = posSentences + negSentences;
  let consistencyAdjustment = 0;
  if (totalSentSentences >= 2) {
    const majority = tone === "Positive" ? posSentences : negSentences;
    const ratio = majority / totalSentSentences;
    if (ratio >= 0.8) consistencyAdjustment = 6;
    else if (ratio < 0.65) consistencyAdjustment = -10;
  }

  let score =
    25 +
    strength * 20 +
    balance * 16 +
    diversityFactor * 18 +
    Math.min(totalSentSentences, 3) * 2 +
    contextAdjustment +
    consistencyAdjustment;

  if (limitedInfo) {
    score = Math.min(score, 52);
  } else if (wordCount < 5) {
    score = Math.min(score, 42);
  } else if (wordCount < 10) {
    score = Math.min(score, 58);
  } else if (wordCount < 15) {
    score = Math.min(score, 74);
  }

  if (onlyHedged) score = Math.min(score - 15, 54);
  if (quotedOnlySentences > 0) score -= Math.min(quotedOnlySentences, 2) * 7;
  if (titleConflict) score -= 12;
  if (uniqueSignalCount < 2) {
    score = Math.min(score, wordCount < 7 ? 42 : 60);
  }

  if (
    score >= HIGH_CONFIDENCE_THRESHOLD &&
    (uniqueSignalCount < 2 ||
      Math.abs(netScore) < 3.6 ||
      balance < 0.72 ||
      onlyHedged ||
      wordCount < 15 ||
      titleConflict)
  ) {
    score = HIGH_CONFIDENCE_THRESHOLD - 1;
  }

  return Math.round(clamp(score, 22, 94));
}

export function classifyNewsTone(article = {}) {
  const rawContent = cleanRawText(article.isi);
  const rawTitle = cleanRawText(article.judul);
  const rawSummary = cleanRawText(article.ringkasan || article.summary || article.deskripsi || "");

  const content = normalizeInline(rawContent);
  const title = normalizeInline(rawTitle);
  const summary = normalizeInline(rawSummary);

  if (!content && !title && !summary) {
    const reason = "Isi dan judul tidak tersedia untuk dianalisis.";
    return {
      status: "no_content",
      tone: null,
      confidence_score: null,
      analisis_isi: "",
      topik: extractTopics("", article.topik),
      needs_review: true,
      reason,
      ai_raw_result: {
        classifier: "local_rules_v1",
        algorithm_version: "v3",
        status: "no_content",
        source_mode: "empty",
        limited_info: true,
        positive_score: 0,
        negative_score: 0,
        net_score: 0,
        evidence_count: 0,
        unique_signal_count: 0,
        confidence_tier: "Low",
        confidence_reason: reason,
        institutional_context: false,
        institution_reference: false,
        has_unconfirmed_allegation: false,
        sentiment_direction: "none",
        key_evidence: [],
        needs_review: true,
        reason,
      },
    };
  }

  const hasContent = Boolean(content);
  const limitedInfo = !hasContent;
  const sourceMode = hasContent
    ? title
      ? "content_and_title"
      : "content_only"
    : title && summary
      ? "title_and_summary"
      : title
        ? "title_only"
        : "summary_only";

  const contentWordCount = content ? content.split(/\s+/).filter(Boolean).length : 0;
  const effectiveWordCount = (hasContent ? content : `${title} ${summary}`)
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  const phraseCounts = new Map();
  const uniqueSignals = new Set();
  const evidenceItems = [];
  let titleConflictsBody = false;

  let bodyStats = scoreSentences("", 1, phraseCounts, uniqueSignals, evidenceItems);
  let titleStats = scoreSentences("", 1, phraseCounts, uniqueSignals, evidenceItems);
  let summaryStats = scoreSentences("", 1, phraseCounts, uniqueSignals, evidenceItems);

  if (hasContent) {
    bodyStats = scoreSentences(rawContent, 1, phraseCounts, uniqueSignals, evidenceItems);
    const titleAlreadyInContent = Boolean(title) && content.includes(title);
    if (title && !titleAlreadyInContent) {
      // Check if title direction conflicts with body direction
      const bodyNet = bodyStats.positive - bodyStats.negative;
      const probeTitle = scoreSentences(rawTitle, 1, new Map(), new Set(), []);
      const titleNet = probeTitle.positive - probeTitle.negative;
      const conflictsBody =
        (bodyNet > 0.6 && titleNet < -0.6) || (bodyNet < -0.6 && titleNet > 0.6);
      titleConflictsBody = conflictsBody;
      const titleScale = conflictsBody ? 0.5 : contentWordCount < 8 ? 0.8 : 0.72;
      titleStats = scoreSentences(rawTitle, titleScale, phraseCounts, uniqueSignals, evidenceItems);
    }
  } else {
    if (title) {
      titleStats = scoreSentences(rawTitle, 1, phraseCounts, uniqueSignals, evidenceItems);
    }
    const summaryOverlapsTitle =
      Boolean(summary) && Boolean(title) && (title.includes(summary) || summary.includes(title));
    if (summary && !summaryOverlapsTitle) {
      summaryStats = scoreSentences(rawSummary, 0.9, phraseCounts, uniqueSignals, evidenceItems);
    }
  }

  let positive = bodyStats.positive + titleStats.positive + summaryStats.positive;
  let negative = bodyStats.negative + titleStats.negative + summaryStats.negative;

  const totalNeutralContext =
    bodyStats.neutralEventCount + titleStats.neutralEventCount + summaryStats.neutralEventCount;
  const totalNeuSentences =
    bodyStats.neuSentences + titleStats.neuSentences + summaryStats.neuSentences;
  const totalPosSentences =
    bodyStats.posSentences + titleStats.posSentences + summaryStats.posSentences;
  const totalNegSentences =
    bodyStats.negSentences + titleStats.negSentences + summaryStats.negSentences;

  // Single-source quoted criticism protection
  if (
    hasContent &&
    bodyStats.negSentences === 1 &&
    bodyStats.unquotedNegSentences === 0 &&
    bodyStats.quotedOnlyNegSentences === 1 &&
    titleStats.negative === 0 &&
    (bodyStats.posSentences >= 1 || totalNeuSentences >= 2 || totalNeutralContext >= 1)
  ) {
    negative *= 0.45;
  }

  if (
    hasContent &&
    bodyStats.posSentences === 1 &&
    bodyStats.unquotedPosSentences === 0 &&
    bodyStats.quotedOnlyPosSentences === 1 &&
    titleStats.positive === 0 &&
    bodyStats.unquotedNegSentences >= 2
  ) {
    positive *= 0.45;
  }

  const netScore = positive - negative;
  const evidence = positive + negative;
  const balance = evidence ? Math.abs(netScore) / evidence : 0;
  const combinedText = `${content} ${title} ${summary}`.trim();
  const hasHealthContext = HEALTH_CONTEXT.test(combinedText);
  const hasInstitutionReference = INSTITUTION_REFERENCE.test(combinedText);
  const hasHospitalTarget =
    HOSPITAL_TARGET_CONTEXT.test(combinedText) ||
    bodyStats.hospitalTargetSentences + titleStats.hospitalTargetSentences > 0;
  const onlyHedged =
    bodyStats.hedgeOnlyCount + titleStats.hedgeOnlyCount + summaryStats.hedgeOnlyCount > 0 &&
    bodyStats.nonHedgedNegativeCount +
      titleStats.nonHedgedNegativeCount +
      summaryStats.nonHedgedNegativeCount ===
      0;
  const totalDenials = bodyStats.denialCount + titleStats.denialCount + summaryStats.denialCount;
  const totalMedicalSentences =
    bodyStats.medicalContextSentences +
    titleStats.medicalContextSentences +
    summaryStats.medicalContextSentences;
  const hasSpecificHospitalReference = SPECIFIC_HOSPITAL_TERMS.test(combinedText);
  const hasInstitutionalContext =
  hasInstitutionReference ||
  /\b(?:igd|icu|poliklinik|poli|petugas|dokter|perawat|pasien|obat|loket|farmasi|antrean|antrian|pendaftaran|ruang perawatan|tenaga medis|tim medis|instalasi gawat darurat|rawat jalan|rawat inap|rsup|rs|rumah sakit|rumahsakit)\b/i.test(
    combinedText,
  );
  const hasNeutralEvidence =
    (totalNeutralContext > 0 &&
      hasInstitutionalContext &&
      (hasHospitalTarget || hasHealthContext)) ||
    (totalMedicalSentences > 0 && hasInstitutionalContext && hasHealthContext) ||
    (totalDenials > 0 && hasInstitutionalContext);

  let tone = null;
  const minBalance = positive > 0.7 && negative > 0.7 ? 0.4 : 0.3;
  if (
    hasInstitutionalContext &&
    netScore >= CLASSIFICATION_THRESHOLD &&
    positive > negative &&
    balance >= minBalance
  ) {
    tone = "Positive";
  } else if (
    hasInstitutionalContext &&
    netScore <= -CLASSIFICATION_THRESHOLD &&
    negative > positive &&
    balance >= minBalance
  ) {
    tone = "Negative";
  } else if (hasInstitutionalContext && (hasNeutralEvidence || (hasContent && effectiveWordCount >= 12) || (positive >= 0.9 && negative >= 0.9 && balance < minBalance))) {
    tone = "Neutral";
  }

  const uniqueSignalCount = uniqueSignals.size;
  const quotedOnlySentences =
    bodyStats.quotedOnlyNegSentences +
    titleStats.quotedOnlyNegSentences +
    summaryStats.quotedOnlyNegSentences +
    bodyStats.quotedOnlyPosSentences +
    titleStats.quotedOnlyPosSentences +
    summaryStats.quotedOnlyPosSentences;
  const confidence_score = confidenceFor({
    tone,
    netScore,
    positive,
    negative,
    evidence,
    balance,
    uniqueSignalCount,
    hasHealthContext,
    hasHospitalTarget,
    limitedInfo,
    wordCount: effectiveWordCount,
    neutralEventCount: totalNeutralContext,
    medicalContextSentences: totalMedicalSentences,
    denialCount: totalDenials,
    posSentences: totalPosSentences,
    negSentences: totalNegSentences,
    onlyHedged,
    quotedOnlySentences,
    titleConflict: titleConflictsBody,
  });

  const confidence_tier = confidenceTierFor(confidence_score);
  const hasMixedNeutralConflict = tone === "Neutral" && positive >= 0.9 && negative >= 0.9;
  const needs_review =
    !tone ||
    limitedInfo ||
    confidence_score < REVIEW_CONFIDENCE_THRESHOLD ||
    hasMixedNeutralConflict;

  const topEvidence = [...evidenceItems].sort((a, b) => b.weight - a.weight).slice(0, 5);
  const neutralSignals = [
    ...new Set([
      ...bodyStats.neutralSignals,
      ...titleStats.neutralSignals,
      ...summaryStats.neutralSignals,
    ]),
  ].slice(0, 4);

  const keyEvidenceLabels = topEvidence.map((item) =>
    item.negated ? `negasi(${item.phrase})` : item.phrase,
  );
  const evidenceSummaryText = keyEvidenceLabels.length
    ? keyEvidenceLabels.join(", ")
    : neutralSignals.length
      ? neutralSignals.join(", ")
      : "tidak ada frasa sentimen dominan";

  let confidenceReason = "";
  if (!tone) {
    confidenceReason =
      "Tidak ditemukan bukti sentimen yang cukup spesifik terhadap rumah sakit; klasifikasi tidak dipaksakan.";
  } else if (limitedInfo) {
    confidenceReason = "Bukti terbatas karena isi artikel tidak tersedia.";
  } else if (effectiveWordCount < 10) {
    confidenceReason = "Teks sangat singkat sehingga konteks terbatas.";
  } else if (hasMixedNeutralConflict) {
    confidenceReason = "Terdapat sinyal positif dan negatif yang saling berimbang.";
  } else if (onlyHedged) {
    confidenceReason = "Sentimen didominasi pernyataan dugaan yang belum terkonfirmasi.";
  } else if (confidence_tier === "High") {
    confidenceReason = "Bukti sentimen kuat, beragam, dan konsisten dalam konteks rumah sakit.";
  } else if (confidence_tier === "Medium") {
    confidenceReason =
      tone === "Neutral"
        ? "Konteks berita informatif/administratif atau medis faktual tanpa evaluasi negatif/positif."
        : "Arah sentimen jelas dalam konteks rumah sakit dengan kekuatan bukti menengah.";
  } else {
    confidenceReason = "Bukti sentimen lemah atau konteks kurang spesifik.";
  }

  const toneLabel =
    tone === "Positive"
      ? "Positif"
      : tone === "Negative"
        ? "Negatif"
        : tone === "Neutral"
          ? "Netral"
          : "Belum terklasifikasi";
  let reason = tone
    ? `Berhasil dianalisis (${toneLabel}; bukti: ${evidenceSummaryText}).`
    : `Belum terklasifikasi (${confidenceReason} Bukti: ${evidenceSummaryText}).`;
  if (limitedInfo && tone) {
    reason = `Dianalisis dengan informasi terbatas (${toneLabel}; bukti: ${evidenceSummaryText}); perlu ditinjau.`;
  } else if (needs_review) {
    reason = tone
      ? `Perlu review (${confidenceReason} Bukti: ${evidenceSummaryText}).`
      : `Belum terklasifikasi (${confidenceReason} Bukti: ${evidenceSummaryText}).`;
  }

  const titleDirection =
    titleStats.positive > titleStats.negative + 0.3
      ? "Positive"
      : titleStats.negative > titleStats.positive + 0.3
        ? "Negative"
        : "Neutral";
  const bodyDirection =
    bodyStats.positive > bodyStats.negative + 0.3
      ? "Positive"
      : bodyStats.negative > bodyStats.positive + 0.3
        ? "Negative"
        : "Neutral";
  const titleAlignment = !hasContent
    ? "title_only"
    : !title
      ? "body_only"
      : titleDirection === bodyDirection
        ? "reinforcing"
        : titleDirection === "Neutral" || bodyDirection === "Neutral"
          ? "complementary"
          : "conflicting";

  if (!tone && !hasContent) reason = "Isi berita tidak tersedia; judul saja tidak memberikan bukti sentimen yang memadai. Lengkapi isi lalu analisis ulang.";
  const ai_raw_result = {
    classifier: "local_rules_v1",
    algorithm_version: "v5",
    source_mode: sourceMode,
    limited_info: limitedInfo,
    positive_score: Number(positive.toFixed(2)),
    negative_score: Number(negative.toFixed(2)),
    net_score: Number(netScore.toFixed(2)),
    evidence_count: uniqueSignalCount,
    unique_signal_count: uniqueSignalCount,
    word_count: effectiveWordCount,
    confidence_tier,
    confidence_reason: confidenceReason,
    institutional_context: hasInstitutionReference && hasHospitalTarget,
    institution_reference: hasInstitutionReference,
    service_context: hasHospitalTarget,
    sentiment_direction: tone || "unclassified",
    title_alignment: titleAlignment,
    has_unconfirmed_allegation: onlyHedged,
    key_evidence: topEvidence,
    neutral_signals: neutralSignals,
    needs_review,
    reason,
  };

  return {
    status: tone ? (needs_review ? "needs_review" : "classified") : !hasContent ? "no_content" : "unclassified",
    tone,
    confidence_score,
    analisis_isi: extractiveSummary(rawContent),
    topik: extractTopics(combinedText, article.topik),
    needs_review,
    reason,
    ai_raw_result,
  };
}
