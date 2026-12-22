import { describe, expect, it } from "vitest";
import { classifyNewsTone } from "@/lib/local-tone-classifier.server";
const NEUTRAL_FILLER = "Informasi ini menjelaskan kegiatan yang berlangsung pada hari Selasa di lingkungan rumah sakit.";
function article(content, title = "RSUP H. Adam Malik") {
    return {
        judul: title,
        isi: `${content} ${NEUTRAL_FILLER} ${NEUTRAL_FILLER}`,
    };
}
const LABELED_HOSPITAL_DATASET = [
    // --- POSITIVE (13) ---
    {
        id: "pos-1",
        category: "prestasi dan penghargaan",
        expected: "Positive",
        judul: "RSUP H. Adam Malik Raih Penghargaan Nasional Pelayanan Publik",
        isi: "RSUP H. Adam Malik Medan berhasil meraih penghargaan tingkat nasional atas komitmen meningkatkan kualitas pelayanan publik dan kepuasan pasien sepanjang tahun ini.",
    },
    {
        id: "pos-2",
        category: "prestasi dan penghargaan",
        expected: "Positive",
        judul: "RS Adam Malik Pertahankan Predikat Akreditasi Paripurna",
        isi: "Komisi akreditasi menyatakan RSUP H. Adam Malik lulus akreditasi paripurna dengan predikat terbaik berkat standar keselamatan pasien dan layanan unggulan yang terjaga.",
    },
    {
        id: "pos-3",
        category: "peningkatan mutu pelayanan",
        expected: "Positive",
        judul: "Transformasi Layanan Rawat Jalan RSUP H. Adam Malik",
        isi: "Manajemen RSUP H. Adam Malik melakukan digitalisasi layanan dan peningkatan mutu pelayanan untuk mempermudah akses pasien serta mempercepat pelayanan poliklinik.",
    },
    {
        id: "pos-4",
        category: "peningkatan mutu pelayanan",
        expected: "Positive",
        judul: "Peningkatan Kapasitas SDM Tenaga Medis",
        isi: "RSUP H. Adam Malik memperkuat layanan melalui peningkatan kapasitas SDM dan kompetensi tenaga medis profesional sehingga pelayanan semakin baik dan responsif.",
    },
    {
        id: "pos-5",
        category: "keberhasilan pengobatan",
        expected: "Positive",
        judul: "Tim Dokter RSUP H. Adam Malik Berhasil Tangani Penyakit Langka",
        isi: "Tim medis RSUP H. Adam Malik berhasil menangani pasien dengan penyakit langka melalui tindakan operasi yang berjalan lancar hingga pasien berangsur pulih.",
    },
    {
        id: "pos-6",
        category: "keberhasilan pengobatan",
        expected: "Positive",
        judul: "Keberhasilan Operasi Jantung Kompleks di RS Adam Malik",
        isi: "Dokter spesialis RSUP H. Adam Malik sukses menangani kasus kompleks pasien kritis dengan keberhasilan operasi yang membanggakan.",
    },
    {
        id: "pos-7",
        category: "apresiasi pasien",
        expected: "Positive",
        judul: "Pasien Sampaikan Terima Kasih atas Pelayanan Cepat IGD",
        isi: "Keluarga pasien mengaku sangat puas dan berterima kasih karena tenaga medis di IGD RSUP H. Adam Malik sigap menangani pasien dengan pelayanan ramah.",
    },
    {
        id: "pos-8",
        category: "fasilitas dan kerja sama strategis",
        expected: "Positive",
        judul: "RSUP H. Adam Malik Resmikan Gedung Baru dan Kerja Sama Strategis",
        isi: "RSUP H. Adam Malik menghadirkan fasilitas modern dengan peralatan medis modern serta menjalin kerja sama strategis yang memberikan manfaat bagi masyarakat Sumatera Utara.",
    },
    {
        id: "pos-9",
        category: "kontras mendukung positif",
        expected: "Positive",
        judul: "Inovasi Pelayanan Kurangi Antrean di RSUP H. Adam Malik",
        isi: "Meskipun sempat terkendala antrean panjang pada jam sibuk, RSUP H. Adam Malik berhasil meningkatkan kualitas pelayanan secara signifikan dan menuai apresiasi masyarakat.",
    },
    {
        id: "pos-10",
        category: "judul positif dengan isi singkat faktual",
        expected: "Positive",
        judul: "Kinerja Pelayanan RSUP H. Adam Malik Diapresiasi Kementerian Kesehatan",
        isi: "Penilaian dilakukan dalam evaluasi tahunan layanan rujukan di Kota Medan pada hari Kamis.",
    },
    {
        id: "pos-11",
        category: "kutipan positif",
        expected: "Positive",
        judul: "Warga Rasakan Pelayanan Membaik di RS Adam Malik",
        isi: 'Seorang pasien mengatakan, "Pelayanannya sangat ramah dan cepat, kami merasa terbantu dengan layanan pendaftaran baru di rumah sakit ini."',
    },
    {
        id: "pos-12",
        category: "judul tanpa isi positif",
        expected: "Positive",
        judul: "RSUP H. Adam Malik raih penghargaan pelayanan prima",
        isi: "",
    },
    {
        id: "pos-13",
        category: "isi tanpa judul positif",
        expected: "Positive",
        judul: "",
        isi: "Pelayanan RSUP H. Adam Malik semakin baik dan mendapat apresiasi masyarakat berkat inovasi layanan unggulan.",
    },
    // --- NEGATIVE (12) ---
    {
        id: "neg-1",
        category: "keluhan pasien",
        expected: "Negative",
        judul: "Pasien Keluhkan Antrean Panjang di Loket Pendaftaran",
        isi: "Sejumlah pasien mengeluhkan lambatnya pelayanan pendaftaran di RSUP H. Adam Malik karena antrean menumpuk dan pasien harus menunggu lama sejak pagi.",
    },
    {
        id: "neg-2",
        category: "keluhan pasien",
        expected: "Negative",
        judul: "Keluarga Pasien Kecewa Penanganan Lambat di Ruang Perawatan",
        isi: "Keluarga pasien menyampaikan keluhan pelayanan karena merasa kecewa dengan keterlambatan penanganan dan sikap petugas yang dinilai tidak ramah.",
    },
    {
        id: "neg-3",
        category: "dugaan kelalaian",
        expected: "Negative",
        judul: "Keluarga Laporkan Dugaan Kelalaian Medis ke Kepolisian",
        isi: "Pihak keluarga pasien melaporkan dugaan kelalaian medis yang terjadi saat penanganan di rumah sakit dan menuntut investigasi menyeluruh atas kesalahan prosedur.",
    },
    {
        id: "neg-4",
        category: "dugaan malpraktik",
        expected: "Negative",
        judul: "Ombudsman Selidiki Dugaan Malpraktik di Rumah Sakit",
        isi: "Tim pengawas melakukan investigasi terkait dugaan malpraktik dan pelanggaran prosedur pelayanan yang dikeluhkan keluarga pasien.",
    },
    {
        id: "neg-5",
        category: "masalah fasilitas dan obat",
        expected: "Negative",
        judul: "Layanan Terganggu Akibat Fasilitas Rusak dan Kekurangan Obat",
        isi: "Pelayanan terganggu di beberapa poli karena fasilitas rusak serta kekurangan obat yang membuat pasien tidak puas dan kecewa.",
    },
    {
        id: "neg-6",
        category: "kritik manajemen",
        expected: "Negative",
        judul: "DPRD Beri Kritik Keras Terhadap Manajemen RS Adam Malik",
        isi: "Anggota dewan melontarkan kritik terhadap manajemen rumah sakit terkait pelayanan buruk, antrean panjang, dan sistem administrasi yang berbelit-belit.",
    },
    {
        id: "neg-7",
        category: "penolakan dan diskriminasi",
        expected: "Negative",
        judul: "Warga Protes Dugaan Penolakan Pasien Kurang Mampu",
        isi: "Sejumlah aktivis menggelar aksi protes menyoroti dugaan penolakan pasien serta perlakuan diskriminatif di instalasi gawat darurat.",
    },
    {
        id: "neg-8",
        category: "negasi positif",
        expected: "Negative",
        judul: "Evaluasi Pelayanan RS Dinilai Belum Optimal",
        isi: "Laporan pemantauan menunjukkan kinerja unit pelayanan belum optimal dan tidak mengalami peningkatan sesuai target yang ditetapkan.",
    },
    {
        id: "neg-9",
        category: "kontras mendukung negatif",
        expected: "Negative",
        judul: "Gedung Baru Beroperasi, Namun Keluhan Pelayanan Masih Muncul",
        isi: "Fasilitas gedung memang sudah cukup baik, tetapi pasien masih mengeluhkan keterlambatan pelayanan dan kekurangan tenaga medis di ruang perawatan.",
    },
    {
        id: "neg-10",
        category: "artikel sangat pendek negatif",
        expected: "Negative",
        judul: "Pelayanan RS",
        isi: "Pelayanan buruk dan mengecewakan",
    },
    {
        id: "neg-11",
        category: "judul tanpa isi negatif",
        expected: "Negative",
        judul: "Pasien mengeluhkan keterlambatan pelayanan di RSUP H. Adam Malik",
        isi: "",
    },
    {
        id: "neg-12",
        category: "kasus hukum dan pungli",
        expected: "Negative",
        judul: "Dugaan Pungli di Lingkungan Parkir dan Layanan Administrasi Disorot",
        isi: "Warga melaporkan dugaan pungutan liar serta kinerja buruk petugas administrasi sehingga memicu sorotan tajam masyarakat.",
    },
    // --- NEUTRAL (13) ---
    {
        id: "neu-1",
        category: "kegiatan rutin",
        expected: "Neutral",
        judul: "RSUP H. Adam Malik Gelar Rapat Koordinasi dan Kegiatan Donor Darah",
        isi: "Manajemen RSUP H. Adam Malik melaksanakan rapat koordinasi bulanan serta kegiatan rutin donor darah bersama pegawai di aula rumah sakit.",
    },
    {
        id: "neu-2",
        category: "pembukaan program pendidikan",
        expected: "Neutral",
        judul: "RSUP H. Adam Malik Buka Program Pendidikan Dokter Spesialis",
        isi: "RSUP H. Adam Malik mengumumkan pembukaan program pendidikan dan orientasi peserta didik klinis periode semester baru di ruang pertemuan utama.",
    },
    {
        id: "neu-3",
        category: "informasi jadwal layanan",
        expected: "Neutral",
        judul: "Pengumuman Jadwal Pelayanan Poliklinik Selama Libur Nasional",
        isi: "RSUP H. Adam Malik menyampaikan pengumuman jadwal pelayanan poliklinik rawat jalan dan jam operasional instalasi selama pekan libur nasional.",
    },
    {
        id: "neu-4",
        category: "seminar dan sosialisasi",
        expected: "Neutral",
        judul: "Seminar Edukasi Kesehatan dan Sosialisasi Alur Pendaftaran",
        isi: "Tim promosi kesehatan RSUP H. Adam Malik mengadakan seminar edukasi kesehatan serta sosialisasi alur pendaftaran bagi pengunjung rumah sakit.",
    },
    {
        id: "neu-5",
        category: "kunjungan kerja",
        expected: "Neutral",
        judul: "RSUP H. Adam Malik Terima Kunjungan Kerja Pejabat Pusat",
        isi: "Direksi RSUP H. Adam Malik menerima kunjungan kerja delegasi kementerian untuk meninjau agenda kerja sama dan penandatanganan nota kesepahaman.",
    },
    {
        id: "neu-6",
        category: "klarifikasi dan bantahan",
        expected: "Neutral",
        judul: "RSUP H. Adam Malik Bantah Isu Kelalaian Pelayanan IGD",
        isi: 'Pihak manajemen RSUP H. Adam Malik membantah tudingan "pelayanan buruk" yang beredar di media sosial dan menyampaikan klarifikasi resmi dalam konferensi pers.',
    },
    {
        id: "neu-7",
        category: "klarifikasi dan bantahan",
        expected: "Neutral",
        judul: "Hasil Pemeriksaan Tidak Temukan Pelanggaran di RS Adam Malik",
        isi: "Tim pengawas menyampaikan hasil audit administratif bahwa tidak ditemukan pelanggaran maupun kelalaian dalam prosedur layanan yang diperiksa.",
    },
    {
        id: "neu-8",
        category: "kematian pasien tanpa indikasi kesalahan RS",
        expected: "Neutral",
        judul: "Pasien Penyakit Berat Meninggal Dunia Setelah Perawatan di ICU",
        isi: "Seorang pasien dengan penyakit komplikasi berat meninggal dunia setelah mendapatkan perawatan intensif selama lima hari di ruang ICU RSUP H. Adam Malik.",
    },
    {
        id: "neu-9",
        category: "peristiwa medis informatif",
        expected: "Neutral",
        judul: "RSUP H. Adam Malik Tangani Pasien Penyakit Langka dan Korban Kecelakaan",
        isi: "Rumah sakit menangani pasien penyakit langka serta korban kecelakaan lalu lintas dengan luka parah yang dirujuk ke instalasi gawat darurat.",
    },
    {
        id: "neu-10",
        category: "peningkatan jumlah pasien non-evaluatif",
        expected: "Neutral",
        judul: "Jumlah Pasien Demam Berdarah Mengalami Peningkatan di RS Adam Malik",
        isi: "Jumlah pasien penyakit menular demam berdarah mengalami peningkatan seiring musim hujan, dan pihak rumah sakit menyiapkan ruang rawat inap tambahan.",
    },
    {
        id: "neu-11",
        category: "berita berimbang",
        expected: "Neutral",
        judul: "Pelayanan RS Adam Malik Dapat Apresiasi Sekaligus Catatan Antrean",
        isi: "Sebagian masyarakat mengapresiasi keramahan tenaga medis dan fasilitas baru di RSUP H. Adam Malik, sementara sebagian pasien lainnya menyampaikan keluhan mengenai antrean panjang di loket farmasi.",
    },
    {
        id: "neu-12",
        category: "negasi netral",
        expected: "Neutral",
        judul: "Survei Kepuasan Tidak Menemukan Keluhan Pasien di Poli Anak",
        isi: "Hasil pemantauan rutin menunjukkan tidak ada keluhan pasien selama pelaksanaan layanan poliklinik anak minggu ini.",
    },
    {
        id: "neu-13",
        category: "artikel panjang konteks campuran",
        expected: "Neutral",
        judul: "Evaluasi Tahunan Layanan RSUP H. Adam Malik",
        isi: [
            "RSUP H. Adam Malik menggelar rapat koordinasi evaluasi layanan tahunan pada hari Selasa di Medan.",
            "Dalam laporan dipaparkan inovasi pelayanan digital serta pengembangan fasilitas baru yang mendukung kenyamanan pengunjung.",
            "Namun di sisi lain, tim evaluasi juga mencatat masih adanya keluhan antrean panjang dan keterlambatan pelayanan pada jam padat.",
            "Manajemen menyampaikan informasi jadwal pelayanan baru yang akan disosialisasikan kepada masyarakat bulan depan.",
        ].join(" "),
    },
    {
        id: "pos-14",
        category: "akses pelayanan",
        expected: "Positive",
        judul: "Antrean Pasien RSUP H. Adam Malik Kini Lebih Singkat",
        isi: "Penerapan pendaftaran daring mempercepat waktu tunggu dan mempermudah akses layanan rawat jalan bagi pasien.",
    },
    {
        id: "pos-15",
        category: "apresiasi keluarga",
        expected: "Positive",
        judul: "Keluarga Apresiasi Pelayanan RSUP H. Adam Malik",
        isi: "Keluarga pasien mengapresiasi pelayanan ramah dan menyebut proses perawatan sangat membantu pemulihan pasien.",
    },
    {
        id: "pos-16",
        category: "keberhasilan tindakan medis",
        expected: "Positive",
        judul: "Tim Medis RSUP H. Adam Malik Selamatkan Nyawa Pasien",
        isi: "Dokter berhasil menyelamatkan nyawa pasien setelah tindakan darurat dan kondisi pasien berangsur pulih.",
    },
    {
        id: "pos-17",
        category: "keselamatan pasien",
        expected: "Positive",
        judul: "Keselamatan Pasien Jadi Fokus Pelayanan RS Adam Malik",
        isi: "Rumah sakit meningkatkan keselamatan pasien melalui pelatihan tenaga medis dan penerapan prosedur perawatan sesuai standar.",
    },
    {
        id: "pos-18",
        category: "perbaikan mutu",
        expected: "Positive",
        judul: "Mutu Pelayanan Poliklinik Terus Ditingkatkan",
        isi: "Evaluasi menunjukkan kualitas pelayanan meningkat dan pasien mendapat akses pelayanan yang lebih mudah di RSUP H. Adam Malik.",
    },
    {
        id: "pos-19",
        category: "pujian pasien",
        expected: "Positive",
        judul: "Pasien Puas dengan Layanan Rawat Jalan",
        isi: "Pasien menyampaikan sangat puas dengan pelayanan cepat dan petugas yang ramah di RSUP H. Adam Malik.",
    },
    {
        id: "pos-20",
        category: "pemulihan pasien",
        expected: "Positive",
        judul: "Pasien Penyakit Langka Berangsur Pulih",
        isi: "Setelah menjalani perawatan, pasien penyakit langka dinyatakan sembuh oleh tim dokter RSUP H. Adam Malik.",
    },
    {
        id: "neg-13",
        category: "prosedur layanan tidak sesuai",
        expected: "Negative",
        judul: "Audit Temukan Prosedur Pelayanan Tidak Sesuai Standar",
        isi: "Hasil pemeriksaan memastikan prosedur layanan di salah satu unit rumah sakit dilanggar dan manajemen diminta menindaklanjuti.",
    },
    {
        id: "neg-14",
        category: "antrean tanpa kepastian",
        expected: "Negative",
        judul: "Pasien Menunggu Berjam-jam di IGD",
        isi: "Keluarga pasien mengeluhkan pasien harus menunggu berjam-jam tanpa kepastian penanganan di instalasi gawat darurat.",
    },
    {
        id: "neg-15",
        category: "pengaduan tidak ditanggapi",
        expected: "Negative",
        judul: "Pengaduan Pasien Belum Ditanggapi Rumah Sakit",
        isi: "Keluarga menyatakan keluhan tidak ditanggapi setelah beberapa kali melapor kepada petugas layanan RSUP H. Adam Malik.",
    },
    {
        id: "neg-16",
        category: "layanan terhenti",
        expected: "Negative",
        judul: "Gangguan Listrik Hentikan Layanan Poliklinik",
        isi: "Gangguan listrik membuat layanan poliklinik terhenti selama beberapa jam dan pasien terpaksa menunggu tanpa kepastian.",
    },
    {
        id: "neg-17",
        category: "bantahan diikuti keluhan baru",
        expected: "Negative",
        judul: "RS Bantah Tudingan, Pasien Tetap Keluhkan Layanan",
        isi: "Manajemen membantah tudingan kelalaian. Namun sejumlah pasien tetap mengeluhkan keterlambatan penanganan dan pelayanan yang buruk.",
    },
    {
        id: "neg-18",
        category: "dampak keluhan pasien",
        expected: "Negative",
        judul: "Keluarga Sebut Pasien Dirugikan oleh Keterlambatan",
        isi: "Keluarga pasien merasa dirugikan karena keterlambatan pelayanan dan melaporkan masalah tersebut kepada pengawas rumah sakit.",
    },
    {
        id: "neg-19",
        category: "dugaan pelanggaran",
        expected: "Negative",
        judul: "Petugas Diduga Meminta Pungutan di Area Rumah Sakit",
        isi: "Warga melaporkan dugaan pungutan liar yang dilakukan petugas administrasi dan meminta aparat melakukan pemeriksaan.",
    },
    {
        id: "neg-20",
        category: "ketidakpuasan pelayanan",
        expected: "Negative",
        judul: "Pasien Kecewa dengan Pelayanan Pendaftaran",
        isi: "Pasien menyebut pelayanan pendaftaran lambat, antrean panjang, dan keluhan mereka tidak mendapat tanggapan dari petugas.",
    },
    {
        id: "neu-14",
        category: "pengumuman layanan",
        expected: "Neutral",
        judul: "RSUP H. Adam Malik Umumkan Jadwal Layanan Akhir Tahun",
        isi: "Rumah sakit menyampaikan informasi jadwal poliklinik dan jam operasional selama libur akhir tahun kepada masyarakat.",
    },
    {
        id: "neu-15",
        category: "pendaftaran pendidikan",
        expected: "Neutral",
        judul: "Pendaftaran Program Pendidikan Dokter Spesialis Dibuka",
        isi: "RSUP H. Adam Malik membuka pendaftaran program pendidikan dokter spesialis untuk periode akademik mendatang.",
    },
    {
        id: "neu-16",
        category: "kondisi medis pasien",
        expected: "Neutral",
        judul: "Pasien Kritis Dirujuk ke RSUP H. Adam Malik",
        isi: "Seorang pasien dengan kondisi kritis dirujuk ke rumah sakit dan menjalani perawatan intensif di ruang ICU.",
    },
    {
        id: "neu-17",
        category: "penyakit tanpa evaluasi pelayanan",
        expected: "Neutral",
        judul: "Pasien Menjalani Perawatan Penyakit Jantung",
        isi: "Tim medis RSUP H. Adam Malik merawat pasien penyakit jantung dan melakukan pemeriksaan lanjutan sesuai jadwal.",
    },
    {
        id: "neu-18",
        category: "kegiatan edukasi",
        expected: "Neutral",
        judul: "Rumah Sakit Gelar Edukasi Kesehatan bagi Pengunjung",
        isi: "Kegiatan edukasi kesehatan dan sosialisasi pendaftaran dilaksanakan di aula RSUP H. Adam Malik pada hari Selasa.",
    },
    {
        id: "neu-19",
        category: "tidak ditemukan keluhan",
        expected: "Neutral",
        judul: "Pemantauan Rutin Tidak Temukan Keluhan Pasien",
        isi: "Hasil pemantauan rutin menyatakan tidak ada keluhan pasien selama pelayanan poliklinik anak minggu ini.",
    },
    {
        id: "neu-20",
        category: "dua sisi seimbang",
        expected: "Neutral",
        judul: "Layanan RSUP Dinilai Ramah, Antrean Masih Menjadi Catatan",
        isi: "Pasien mengapresiasi sikap ramah tenaga medis dan fasilitas yang nyaman, sementara beberapa keluarga mengeluhkan antrean panjang di loket.",
    },
    {
        id: "pos-21",
        category: "rumah sakit rujukan utama - lensa medan",
        expected: "Positive",
        judul: "Jadi RS Rujukan Utama Porprov Sumut XII 2026, RS Adam Malik Siagakan Layanan Medis",
        isi: "RS Adam Malik ditetapkan sebagai rumah sakit rujukan utama Porprov Sumut XII 2026. Menyiapkan tim medis dan fasilitas untuk atlet serta ofisial. Menyediakan tempat tidur khusus di IGD. Menyediakan jalur fast-track atau pelayanan cepat. Menyiapkan Medical Emergency Team. Menyediakan ambulans selama 24 jam. Menyiapkan fasilitas rawat inap. Mengirimkan dokter dan perawat ke lokasi pertandingan.",
    },
    {
        id: "pos-22",
        category: "rumah sakit rujukan utama - variasi",
        expected: "Positive",
        judul: "RS Adam Malik Jadi Rumah Sakit Rujukan Utama Porprov XII",
        isi: "RSUP H. Adam Malik ditetapkan sebagai rumah sakit rujukan utama Porprov Sumut XII 2026 dan menyediakan tenaga medis serta ambulans siap 24 jam untuk atlet dan ofisial.",
    },
    {
        id: "pos-23",
        category: "rumah sakit rujukan utama - frasa lengkap",
        expected: "Positive",
        judul: "Rumah Sakit Rujukan Utama Porprov Sumut XII",
        isi: "Rumah Sakit Rujukan Utama Porprov Sumut XII 2026 adalah RS Adam Malik Medan yang telah menyiapkan tim medis, fasilitas rawat inap, dan jalur pelayanan cepat untuk menyediakan dukungan pelayanan kesehatan terhadap kegiatan masyarakat.",
    },
    {
        id: "neg-21",
        category: "negasi kesiapan tenaga medis",
        expected: "Negative",
        judul: "RS Adam Malik Gagal Menyiapkan Tenaga Medis",
        isi: "RS Adam Malik gagal menyiapkan tenaga medis dan ambulans untuk Porprov Sumut XII 2026. Fasilitas IGD tidak siap dan tidak ada jalur pelayanan cepat.",
    },
];
describe("local Indonesian tone classifier", () => {
    describe("length independence & limited information", () => {
        it("classifies very short clear titles without imposing a body-length minimum", () => {
            const pos = classifyNewsTone({ judul: "Pelayanan RSUP H. Adam Malik bagus", isi: "" });
            const neg = classifyNewsTone({ judul: "Pelayanan RSUP H. Adam Malik buruk", isi: "" });
            const neu = classifyNewsTone({ judul: "RSUP H. Adam Malik gelar rapat", isi: "" });
            expect(pos.tone).toBe("Positive");
            expect(pos.confidence_score).toBeLessThan(60);
            expect(pos.needs_review).toBe(true);
            expect(neg.tone).toBe("Negative");
            expect(neg.confidence_score).toBeLessThan(60);
            expect(neg.needs_review).toBe(true);
            expect(neu.tone).toBe("Neutral");
            expect(neu.confidence_score).toBeLessThan(60);
            expect(neu.needs_review).toBe(true);
        });
        it("classifies 2-5 word content and single short sentences", () => {
            const twoToFive = classifyNewsTone({
                judul: "Berita pelayanan RSUP H. Adam Malik",
                isi: "Pelayanan sangat memuaskan pasien",
            });
            expect(twoToFive.tone).toBe("Positive");
            expect(twoToFive.confidence_score).toBeLessThan(60);
            const oneSentencePos = classifyNewsTone({
                judul: "RSUP H. Adam Malik",
                isi: "RSUP H. Adam Malik meningkatkan kualitas pelayanan pasien.",
            });
            expect(oneSentencePos.tone).toBe("Positive");
            const oneSentenceNeg = classifyNewsTone({
                judul: "RSUP H. Adam Malik",
                isi: "Pasien mengeluhkan lambatnya pelayanan rumah sakit.",
            });
            expect(oneSentenceNeg.tone).toBe("Negative");
        });
        it("classifies one-paragraph and long multi-paragraph articles", () => {
            const paragraph = classifyNewsTone({
                judul: "Transformasi Layanan RSUP H. Adam Malik",
                isi: "RSUP H. Adam Malik terus melakukan peningkatan kualitas pelayanan dan inovasi layanan bagi masyarakat. Kepuasan pasien meningkat seiring hadirnya fasilitas baru dan tenaga medis profesional di poli rawat jalan.",
            });
            expect(paragraph.tone).toBe("Positive");
            expect(paragraph.confidence_score).toBeGreaterThanOrEqual(60);
            const longArticle = classifyNewsTone({
                judul: "Laporan Pelayanan RSUP H. Adam Malik",
                isi: [
                    "RSUP H. Adam Malik meraih penghargaan atas inovasi pelayanan dan peningkatan mutu rumah sakit.",
                    "Manajemen menghadirkan fasilitas baru serta memperkuat layanan unggulan untuk kepuasan pasien.",
                    "Kegiatan rapat koordinasi dan sosialisasi jadwal pelayanan juga diikuti seluruh unit kerja pada hari Selasa.",
                    "Apresiasi masyarakat terhadap pelayanan prima rumah sakit disampaikan dalam forum evaluasi tahunan.",
                ]
                    .join(" ")
                    .repeat(3),
            });
            expect(longArticle.tone).toBe("Positive");
            expect(longArticle.confidence_score).toBeGreaterThanOrEqual(80);
            expect(longArticle.ai_raw_result.confidence_tier).toBe("High");
        });
        it("uses title as fallback when content is empty and marks limited info with low confidence", () => {
            const positiveTitle = classifyNewsTone({
                judul: "RSUP H. Adam Malik raih penghargaan pelayanan prima",
                isi: "",
            });
            expect(positiveTitle.tone).toBe("Positive");
            expect(positiveTitle.needs_review).toBe(true);
            expect(positiveTitle.confidence_score).toBeLessThan(60);
            expect(positiveTitle.analisis_isi).toBe("");
            expect(positiveTitle.ai_raw_result.limited_info).toBe(true);
            expect(positiveTitle.reason.toLowerCase()).toContain("informasi terbatas");
            const factualTitle = classifyNewsTone({
                judul: "Berita tentang rumah sakit",
                isi: "",
            });
            expect(factualTitle.tone).toBeNull();
            expect(factualTitle.status).toBe("no_content");
            expect(factualTitle.needs_review).toBe(true);
            expect(factualTitle.confidence_score).toBeLessThan(60);
        });
        it("handles completely empty content and title without throwing errors", () => {
            const result = classifyNewsTone({ judul: "", isi: "" });
            expect(result).toMatchObject({
                status: "no_content",
                tone: null,
                confidence_score: null,
                analisis_isi: "",
                needs_review: true,
            });
            expect(result.reason).toContain("tidak tersedia");
        });
    });
    describe("positive, negative, and informational neutral hospital coverage", () => {
        it.each([
            [
                "peningkatan kualitas pelayanan",
                "RSUP H. Adam Malik meningkatkan kualitas pelayanan pasien.",
            ],
            [
                "prestasi rumah sakit",
                "RSUP H. Adam Malik meraih penghargaan dan prestasi gemilang tingkat nasional.",
            ],
            [
                "keberhasilan tindakan medis",
                "Tim dokter rumah sakit berhasil menangani pasien kritis melalui keberhasilan operasi.",
            ],
            [
                "apresiasi pasien",
                "Pelayanan RSUP H. Adam Malik mendapat apresiasi masyarakat dan kepuasan pasien.",
            ],
            [
                "pengembangan fasilitas",
                "RSUP H. Adam Malik meresmikan pengembangan fasilitas baru untuk layanan unggulan.",
            ],
        ])("classifies %s as Positive", (_label, text) => {
            const result = classifyNewsTone(article(text));
            expect(result.tone).toBe("Positive");
            expect(result.status).toBe("classified");
            expect(result.confidence_score).toBeGreaterThanOrEqual(60);
        });
        it.each([
            ["keluhan pasien", "Pasien menyampaikan keluhan pelayanan yang buruk di loket pendaftaran."],
            ["dugaan malpraktik", "Keluarga melaporkan dugaan malpraktik yang terjadi di rumah sakit."],
            [
                "kritik pelayanan",
                "Kritik terhadap pelayanan muncul setelah keluhan pasien tentang antrean panjang.",
            ],
            [
                "keterlambatan pelayanan",
                "Keterlambatan pelayanan membuat pasien menunggu lama tanpa kepastian.",
            ],
            [
                "dugaan kelalaian",
                "Pihak keluarga menyoroti dugaan kelalaian medis saat penanganan pasien.",
            ],
        ])("classifies %s as Negative while preserving allegation uncertainty", (_label, text) => {
            const result = classifyNewsTone(article(text));
            expect(result.tone).toBe("Negative");
            if (text.toLowerCase().includes("dugaan")) {
                expect(result.confidence_score).toBeLessThan(60);
                expect(result.needs_review).toBe(true);
                expect(result.ai_raw_result.has_unconfirmed_allegation).toBe(true);
            }
            else {
                expect(result.confidence_score).toBeGreaterThanOrEqual(60);
            }
        });
        it.each([
            [
                "kunjungan kerja",
                "RSUP H. Adam Malik menerima kunjungan kerja pejabat Kementerian Kesehatan.",
            ],
            [
                "rapat koordinasi",
                "Manajemen rumah sakit menggelar rapat koordinasi bersama kepala instalasi.",
            ],
            [
                "informasi jadwal pelayanan",
                "Berikut pengumuman jadwal pelayanan poliklinik selama pekan depan.",
            ],
            [
                "kegiatan rutin rumah sakit",
                "Rumah sakit mengadakan pertemuan rutin dan kegiatan donor darah.",
            ],
            [
                "pengumuman administratif",
                "Rumah sakit menyampaikan informasi administratif terkait alur pendaftaran.",
            ],
        ])("keeps clear informational %s Neutral with Medium confidence", (_label, text) => {
            const result = classifyNewsTone(article(text));
            expect(result.tone).toBe("Neutral");
            expect(result.confidence_score).toBeGreaterThanOrEqual(60);
            expect(result.confidence_score).toBeLessThan(80);
            expect(result.ai_raw_result.confidence_tier).toBe("Medium");
        });
        it("classifies Lensa Medan hospital readiness article as Positive with readiness evidence", () => {
            const result = classifyNewsTone({
                judul: "Jadi RS Rujukan Utama Porprov Sumut XII 2026, RS Adam Malik Siagakan Layanan Medis",
                isi: "RS Adam Malik ditetapkan sebagai rumah sakit rujukan utama Porprov Sumut XII 2026. Menyiapkan tim medis dan fasilitas untuk atlet serta ofisial. Menyediakan tempat tidur khusus di IGD. Menyediakan jalur fast-track atau pelayanan cepat. Menyiapkan Medical Emergency Team. Menyediakan ambulans selama 24 jam. Menyiapkan fasilitas rawat inap. Mengirimkan dokter dan perawat ke lokasi pertandingan.",
            });
            expect(result.tone).toBe("Positive");
            expect(result.status).toBe("classified");
            expect(result.confidence_score).toBeGreaterThanOrEqual(60);
            expect(result.ai_raw_result.sentiment_direction).toBe("Positive");
            expect(result.ai_raw_result.key_evidence.length).toBeGreaterThan(0);
            const evidenceText = result.ai_raw_result.key_evidence.map((e) => e.phrase).join(" ");
            expect(/rujukan utama|tim medis|ambulans|igd|pelayanan cepat|fasilitas/.test(evidenceText)).toBe(true);
        });
        it("classifies RS Rujukan Utama phrase variation as Positive", () => {
            const result = classifyNewsTone({
                judul: "RS Adam Malik Jadi Rumah Sakit Rujukan Utama Porprov XII",
                isi: "RSUP H. Adam Malik ditetapkan sebagai rumah sakit rujukan utama Porprov Sumut XII 2026 dan menyediakan tenaga medis serta ambulans siap 24 jam untuk atlet dan ofisial.",
            });
            expect(result.tone).toBe("Positive");
            expect(result.status).toBe("classified");
            expect(result.confidence_score).toBeGreaterThanOrEqual(60);
        });
        it("classifies Rumah Sakit Rujukan Utama full phrase as Positive", () => {
            const result = classifyNewsTone({
                judul: "Rumah Sakit Rujukan Utama Porprov Sumut XII",
                isi: "Rumah Sakit Rujukan Utama Porprov Sumut XII 2026 adalah RS Adam Malik Medan yang telah menyiapkan tim medis, fasilitas rawat inap, dan jalur pelayanan cepat untuk menyediakan dukungan pelayanan kesehatan terhadap kegiatan masyarakat.",
            });
            expect(result.tone).toBe("Positive");
            expect(result.status).toBe("classified");
            expect(result.confidence_score).toBeGreaterThanOrEqual(60);
        });
        it("does not classify negated readiness phrases as Positive", () => {
            const result = classifyNewsTone({
                judul: "RS Adam Malik Gagal Menyiapkan Tenaga Medis",
                isi: "RS Adam Malik gagal menyiapkan tenaga medis dan ambulans untuk Porprov Sumut XII 2026. Fasilitas IGD tidak siap dan tidak ada jalur pelayanan cepat.",
            });
            expect(result.tone).toBe("Negative");
            expect(result.status).toBe("classified");
            expect(result.confidence_score).toBeGreaterThanOrEqual(60);
        });
        it("does not default unrecognized, unrelated text to Neutral", () => {
            const ambiguous = classifyNewsTone({
                judul: "Catatan Harian",
                isi: "Kegiatan berlangsung di lokasi pada hari Rabu sore.",
            });
            expect(ambiguous.tone).toBeNull();
            expect(ambiguous.status).toBe("unclassified");
            expect(ambiguous.confidence_score).toBeLessThan(60);
            expect(ambiguous.needs_review).toBe(true);
            expect(ambiguous.ai_raw_result.confidence_tier).toBe("Low");
            expect(ambiguous.reason).toContain("tidak dipaksakan");
        });
        it("does not assign hospital sentiment when the article does not identify the institution", () => {
            const unrelatedServiceReport = classifyNewsTone({
                judul: "Pelayanan dinilai buruk",
                isi: "Sejumlah pengunjung mengeluhkan pelayanan di sebuah fasilitas.",
            });
            expect(unrelatedServiceReport.tone).toBeNull();
            expect(unrelatedServiceReport.status).toBe("unclassified");
            expect(unrelatedServiceReport.ai_raw_result.institution_reference).toBe(false);
        });
    });
    describe("context, negation, contrast, medical guards, and traceability", () => {
        it("handles negated negative phrases without classifying them as negative", () => {
            const noComplaints = classifyNewsTone(article("Survei menunjukkan tidak ada keluhan pasien di instalasi rawat jalan."));
            expect(noComplaints.tone).not.toBe("Negative");
            const noViolation = classifyNewsTone(article("Hasil pemeriksaan menyatakan tidak ditemukan pelanggaran di RSUP H. Adam Malik."));
            expect(noViolation.tone).toBe("Neutral");
            const notBad = classifyNewsTone(article("Pelayanan tidak buruk dan pasien menyatakan pelayanan baik."));
            expect(notBad.tone).toBe("Positive");
        });
        it("handles negated positive phrases as negative", () => {
            expect(classifyNewsTone(article("Pelayanan dinilai belum optimal oleh pengawas.")).tone).toBe("Negative");
            expect(classifyNewsTone(article("Tim rumah sakit tidak berhasil mencapai target.")).tone).toBe("Negative");
            expect(classifyNewsTone(article("Kinerja unit layanan tidak mengalami peningkatan tahun ini."))
                .tone).toBe("Negative");
            expect(classifyNewsTone(article("Pelayanan di loket dinilai kurang baik.")).tone).toBe("Negative");
        });
        it("adjusts score and confidence for intensifiers and diminishers", () => {
            const plain = classifyNewsTone(article("Baik bagi pasien."));
            const intensified = classifyNewsTone(article("Sangat baik bagi pasien."));
            expect(intensified.ai_raw_result.positive_score).toBeGreaterThan(plain.ai_raw_result.positive_score);
            expect(intensified.confidence_score).toBeGreaterThan(plain.confidence_score);
            const diminishedAgak = classifyNewsTone(article("Pelayanan agak baik bagi pasien."));
            const diminishedCukup = classifyNewsTone(article("Pelayanan cukup baik bagi pasien."));
            expect(diminishedAgak.tone).toBe("Neutral");
            expect(diminishedAgak.needs_review).toBe(true);
            expect(diminishedCukup.tone).toBe("Neutral");
            expect(diminishedCukup.needs_review).toBe(true);
        });
        it("handles contrast clauses (meskipun/namun/tetapi) accurately", () => {
            const positiveAfterConcession = classifyNewsTone(article("Meskipun sempat terjadi antrean panjang, RSUP H. Adam Malik berhasil meningkatkan kualitas pelayanan secara signifikan."));
            expect(positiveAfterConcession.tone).toBe("Positive");
            const negativeAfterContrast = classifyNewsTone(article("Pelayanan pendaftaran cukup baik, namun pasien mengeluhkan keterlambatan pelayanan di instalasi farmasi."));
            expect(negativeAfterContrast.tone).toBe("Negative");
        });
        it("handles denials and medical events without misclassifying them as negative", () => {
            const deniedAllegation = classifyNewsTone(article("Rumah sakit membantah dugaan kelalaian dan memberikan klarifikasi resmi."));
            expect(deniedAllegation.tone).toBe("Neutral");
            const deniedQuote = classifyNewsTone(article('Rumah sakit membantah tudingan "pelayanan buruk" dan menyampaikan klarifikasi.'));
            expect(deniedQuote.tone).toBe("Neutral");
            const deathMedical = classifyNewsTone(article("Pasien meninggal dunia setelah mendapatkan perawatan intensif di ruang ICU rumah sakit."));
            expect(deathMedical.tone).toBe("Neutral");
            const illness = classifyNewsTone(article("Pasien kanker dan gagal ginjal menjalani perawatan lanjutan di rumah sakit."));
            expect(illness.tone).toBe("Neutral");
            const accidentSeverity = classifyNewsTone(article("Korban kecelakaan lalu lintas dengan luka parah dirawat di IGD RSUP H. Adam Malik."));
            expect(accidentSeverity.tone).toBe("Neutral");
        });
        it("classifies mixed balanced sentiment as Neutral needing review", () => {
            const mixed = classifyNewsTone(article("RSUP H. Adam Malik meraih penghargaan inovasi pelayanan, namun sejumlah pasien mengeluhkan antrean panjang dan keterlambatan pelayanan."));
            expect(mixed.tone).toBe("Neutral");
            expect(mixed.needs_review).toBe(true);
            expect(mixed.confidence_score).toBeLessThan(60);
        });
        it("does not classify an entire factual/positive article as negative from a single critical quote", () => {
            const singleQuote = classifyNewsTone({
                judul: "RSUP H. Adam Malik Benahi Layanan Rawat Jalan",
                isi: [
                    "RSUP H. Adam Malik meningkatkan kualitas pelayanan dan meresmikan fasilitas baru di poli rawat jalan.",
                    "Kegiatan sosialisasi jadwal pelayanan juga digelar bersama tenaga medis profesional pada hari Selasa.",
                    'Seorang pengunjung sempat mengatakan "antrean panjang" sebelum sistem pendaftaran daring diterapkan.',
                ].join(" "),
            });
            expect(singleQuote.tone).not.toBe("Negative");
        });
        it("does not inflate confidence merely from repeating the same word", () => {
            const single = classifyNewsTone({ judul: "RS Adam Malik", isi: "Pelayanan baik." });
            const repeated = classifyNewsTone({
                judul: "RS Adam Malik",
                isi: "Baik baik baik baik baik baik.",
            });
            expect(repeated.ai_raw_result.unique_signal_count).toBe(1);
            expect(repeated.confidence_score).toBeLessThan(60);
            expect(repeated.confidence_score - single.confidence_score).toBeLessThanOrEqual(10);
        });
        it("normalizes HTML tags/entities and avoids double-counting a title embedded in content", () => {
            const title = "RSUP H. Adam Malik meningkatkan kualitas pelayanan";
            const embedded = classifyNewsTone({
                judul: title,
                isi: `<p>${title} &amp; fasilitas baru rumah sakit.</p>`,
            });
            const withoutTitleRepeat = classifyNewsTone({
                judul: "",
                isi: `${title} & fasilitas baru rumah sakit.`,
            });
            expect(embedded.ai_raw_result.positive_score).toBe(withoutTitleRepeat.ai_raw_result.positive_score);
        });
        it("provides traceable evidence, institutional context, and confidence reasoning", () => {
            const result = classifyNewsTone(article("RSUP H. Adam Malik meraih penghargaan atas inovasi pelayanan dan kepuasan pasien."));
            expect(result.ai_raw_result).toMatchObject({
                institutional_context: true,
                sentiment_direction: "Positive",
                confidence_tier: expect.stringMatching(/^(Low|Medium|High)$/),
                confidence_reason: expect.any(String),
            });
            expect(result.ai_raw_result.key_evidence.length).toBeGreaterThan(0);
            expect(result.reason).toContain("bukti:");
        });
        it("stores an extractive summary rather than generating unsupported article text", () => {
            const content = `Pasien mendapat pelayanan di rumah sakit. ${NEUTRAL_FILLER} `.repeat(4);
            const result = classifyNewsTone(article(content));
            expect(content).toContain(result.analisis_isi);
        });
    });
    describe("labeled Indonesian hospital dataset evaluation", () => {
        it("meets accuracy, per-class precision/recall/F1, and confidence tier calibration on labeled news", () => {
            const classes = ["Positive", "Neutral", "Negative"];
            const matrix = {
                Positive: { Positive: 0, Neutral: 0, Negative: 0 },
                Neutral: { Positive: 0, Neutral: 0, Negative: 0 },
                Negative: { Positive: 0, Neutral: 0, Negative: 0 },
            };
            const tierCounts = { Low: 0, Medium: 0, High: 0 };
            const errors = [];
            for (const item of LABELED_HOSPITAL_DATASET) {
                const result = classifyNewsTone({ judul: item.judul, isi: item.isi });
                const predicted = result.tone || "Neutral";
                matrix[item.expected][predicted] += 1;
                const tier = result.ai_raw_result?.confidence_tier;
                if (tier in tierCounts)
                    tierCounts[tier] += 1;
                if (predicted !== item.expected) {
                    errors.push({
                        id: item.id,
                        expected: item.expected,
                        predicted,
                        score: result.confidence_score,
                    });
                }
            }
            const total = LABELED_HOSPITAL_DATASET.length;
            const correct = classes.reduce((sum, cls) => sum + matrix[cls][cls], 0);
            const accuracy = correct / total;
            const perClass = {};
            for (const cls of classes) {
                const tp = matrix[cls][cls];
                const predictedTotal = classes.reduce((sum, actual) => sum + matrix[actual][cls], 0);
                const actualTotal = classes.reduce((sum, pred) => sum + matrix[cls][pred], 0);
                const precision = predictedTotal ? tp / predictedTotal : 0;
                const recall = actualTotal ? tp / actualTotal : 0;
                const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
                perClass[cls] = {
                    precision: Number(precision.toFixed(3)),
                    recall: Number(recall.toFixed(3)),
                    f1: Number(f1.toFixed(3)),
                };
            }
            console.info("LABELED_EVALUATION", JSON.stringify({
                total,
                correct,
                accuracy: Number(accuracy.toFixed(3)),
                perClass,
                matrix,
                tierCounts,
                errors,
            }));
            expect(accuracy).toBeGreaterThanOrEqual(0.88);
            for (const cls of classes) {
                expect(perClass[cls].precision).toBeGreaterThanOrEqual(0.8);
                expect(perClass[cls].recall).toBeGreaterThanOrEqual(0.8);
                expect(perClass[cls].f1).toBeGreaterThanOrEqual(0.8);
            }
            expect(tierCounts.Low).toBeGreaterThan(0);
            expect(tierCounts.Medium).toBeGreaterThan(0);
            expect(tierCounts.High).toBeGreaterThan(0);
        });
    });
});
