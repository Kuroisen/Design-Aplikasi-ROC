// ec-core.js — lapisan data & UI bersama e-Compliance (v3)
// Berisi: penilaian kepatuhan (langsung muncul tingkat kepatuhan), EWS sederhana, rekomendasi Compliance -> PIC maker,
// notifikasi lonceng, running text, konten beranda (slideshow, pengumuman, news, FAQ), parameter Sumber Audit, konfigurasi laporan.
// Semua data contoh disimpan di localStorage (prototipe).
(function (global) {
    "use strict";

    var K = {
        assess: "ec_assess_v2", rekom: "ec_rekom_v1", notif: "ec_notif_v1", konten: "ec_konten_v1",
        sumber: "ec_sumber_audit_v1", role: "ec_role", rpt: "ec_report_cfg_v1", finding: "ecompliance_finding_register_v1",
        seed: "ec_seed_v3"
    };

    // ------------------------------------------------------------------ util
    function rd(key, fb) {
        try { var r = global.localStorage.getItem(key); if (!r) return fb; var p = JSON.parse(r); return p === null || p === undefined ? fb : p; } catch (e) { return fb; }
    }
    function wr(key, val) { try { global.localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }
    function uid(p) { return (p || "id") + "-" + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }
    function esc(s) { return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function iso(d) { return d.toISOString().slice(0, 10); }
    function daysAgo(n) { var d = new Date(); d.setDate(d.getDate() - n); return iso(d); }
    function daysAhead(n) { return daysAgo(-n); }
    var BLN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    function fmtTgl(s) { if (!s) return "-"; var d = new Date(s); if (isNaN(d)) return s; return d.getDate() + " " + BLN[d.getMonth()] + " " + d.getFullYear(); }
    function rel(n) { return global.getRootPrefix ? global.getRootPrefix() : ""; }
    function roc() { return global.ROC; }

    // ------------------------------------------------------------------ master contoh
    var UNITS = [
        { nama: "Divisi Kredit", pic: "Rina Kusuma Wardhani", nip: "19880412001" },
        { nama: "Divisi Treasury", pic: "Budi Santoso Pratama", nip: "19900723002" },
        { nama: "Satuan Kerja Manajemen Risiko (SKMR)", pic: "Dewi Anggraini Putri", nip: "19861105003" },
        { nama: "Divisi Teknologi Informasi", pic: "Fajar Nugroho", nip: "19910308004" },
        { nama: "Kantor Cabang Banjarmasin", pic: "Siti Aisyah", nip: "19930615005" }
    ];

    var CATALOG = [
        { id: "IND-001", kode: "IND-MR-01", nama: "Pelaporan Profil Risiko & Kepatuhan Berkala", regulasi: "POJK Penerapan Manajemen Risiko bagi Bank Umum", nomor: "POJK No. 17/POJK.03/2014", bobot: 25, kritis: true, subs: [
            { kode: "SUB-MR-01.1", nama: "Penyusunan Laporan Profil Risiko Triwulanan", desk: "Laporan disusun dan disampaikan tepat waktu sesuai ketentuan periode pelaporan.", bobot: 1 },
            { kode: "SUB-MR-01.2", nama: "Persetujuan & Dokumentasi Manajemen", desk: "Laporan telah dikaji dan disetujui pejabat berwenang, lengkap dengan lembar persetujuan.", bobot: 1 },
            { kode: "SUB-MR-01.3", nama: "Bukti Pengiriman / Pelaporan Resmi", desk: "Tersedia tanda terima atau bukti pengiriman pelaporan resmi.", bobot: 1 }
        ] },
        { id: "IND-002", kode: "IND-KP-02", nama: "Kelengkapan Dokumen Bukti (Evidence) Unit Kerja", regulasi: "SEOJK Tata Kelola dan Kepatuhan", nomor: "SEOJK No. 15/SEOJK.03/2015", bobot: 20, kritis: false, subs: [
            { kode: "SUB-KP-02.1", nama: "Kesesuaian Dokumen Evidence dengan Indikator", desk: "Dokumen bukti relevan, mutakhir, dan menjawab parameter sub-indikator.", bobot: 1 },
            { kode: "SUB-KP-02.2", nama: "Kelengkapan Metadata & Masa Berlaku Dokumen", desk: "Dokumen memiliki tanggal terbit, nomor, dan masa berlaku yang masih aktif.", bobot: 1 }
        ] },
        { id: "IND-003", kode: "IND-PDP-03", nama: "Pengendalian Akses & Keamanan Dokumen Kepatuhan", regulasi: "UU Pelindungan Data Pribadi", nomor: "UU No. 27 Tahun 2022", bobot: 20, kritis: true, subs: [
            { kode: "SUB-PDP-03.1", nama: "Pembatasan Hak Akses Dokumen Sensitif", desk: "Hak akses dokumen sensitif dibatasi berdasarkan peran/otoritas unit kerja.", bobot: 1 },
            { kode: "SUB-PDP-03.2", nama: "Log Aktivitas & Pengamanan Arsip", desk: "Tersedia catatan pemantauan akses dan pengamanan berkas.", bobot: 1 }
        ] },
        { id: "IND-004", kode: "IND-TL-04", nama: "Monitoring Tindak Lanjut Rekomendasi Audit", regulasi: "POJK Fungsi Kepatuhan Bank Umum", nomor: "POJK No. 46/POJK.03/2017", bobot: 15, kritis: false, subs: [
            { kode: "SUB-TL-04.1", nama: "Tindak Lanjut Tepat Waktu", desk: "Rekomendasi audit ditindaklanjuti sesuai tenggat yang disepakati.", bobot: 1 },
            { kode: "SUB-TL-04.2", nama: "Bukti Penyelesaian Tindak Lanjut", desk: "Tersedia bukti penyelesaian untuk setiap tindak lanjut.", bobot: 1 }
        ] },
        { id: "IND-005", kode: "IND-PR-05", nama: "Ketepatan Pelaporan kepada Regulator", regulasi: "POJK Laporan Berkala Bank Umum", nomor: "POJK No. 11/POJK.03/2022", bobot: 20, kritis: true, subs: [
            { kode: "SUB-PR-05.1", nama: "Pelaporan Berkala kepada OJK / BI Tepat Waktu", desk: "Laporan berkala disampaikan sesuai batas waktu yang ditetapkan regulator.", bobot: 1 },
            { kode: "SUB-PR-05.2", nama: "Kebenaran dan Kelengkapan Data Pelaporan", desk: "Data yang dilaporkan akurat, lengkap, dan konsisten dengan sumber data internal.", bobot: 1 }
        ] }
    ];

    var NILAI = [
        { k: "Patuh", v: 100, cls: "emerald", ic: "fa-circle-check" },
        { k: "Sebagian Patuh", v: 60, cls: "amber", ic: "fa-circle-half-stroke" },
        { k: "Tidak Patuh", v: 0, cls: "rose", ic: "fa-circle-xmark" },
        { k: "Tidak Berlaku", v: null, cls: "slate", ic: "fa-ban" }
    ];
    function nilaiInfo(k) { for (var i = 0; i < NILAI.length; i++) if (NILAI[i].k === k) return NILAI[i]; return null; }

    var BADGE = {
        emerald: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
        amber: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30",
        rose: "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30",
        slate: "bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-500/30",
        blue: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30",
        sky: "bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/30",
        orange: "bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30"
    };
    function badge(txt, cls) { return '<span class="px-2 py-0.5 rounded-full border text-[10px] font-semibold whitespace-nowrap ' + (BADGE[cls] || BADGE.slate) + '">' + esc(txt) + "</span>"; }

    // ------------------------------------------------------------------ seed
    function seed() {
        var cur = rd(K.seed, 0);
        if (cur >= 4) return;
        if (cur === 0) wr(K.sumber, [
            { id: "SA-1", nama: "SKAI (Audit Intern)", kategori: "Internal", aktif: true },
            { id: "SA-2", nama: "Auditor Eksternal (KAP)", kategori: "Eksternal", aktif: true },
            { id: "SA-3", nama: "OJK", kategori: "Regulator", aktif: true },
            { id: "SA-4", nama: "Bank Indonesia", kategori: "Regulator", aktif: true },
            { id: "SA-5", nama: "BPK", kategori: "Pemeriksa Negara", aktif: true },
            { id: "SA-6", nama: "BPKP", kategori: "Pemeriksa Negara", aktif: true }
        ]);
        // Penilaian kepatuhan contoh (unit | status | nilai)
        var A = function (unit, status, map) {
            var nilai = {};
            Object.keys(map).forEach(function (k) { nilai[k] = { v: map[k][0], catatan: map[k][1] || "", ts: daysAgo(map[k][2] || 5) }; });
            return { id: "ASM-" + unit.nip, unit: unit.nama, nip: unit.nip, pic: unit.pic, tahun: "2026", periode: "Q4", status: status, nilai: nilai };
        };
        wr(K.assess, [
            A(UNITS[0], "Submitted", { "SUB-MR-01.1": ["Patuh", "", 9], "SUB-MR-01.2": ["Tidak Patuh", "Lembar persetujuan Direksi belum ditandatangani", 8], "SUB-MR-01.3": ["Patuh", "", 9], "SUB-KP-02.1": ["Sebagian Patuh", "Sebagian dokumen belum mutakhir", 7], "SUB-KP-02.2": ["Patuh", "", 7], "SUB-PDP-03.1": ["Patuh", "", 6], "SUB-PDP-03.2": ["Patuh", "", 6], "SUB-TL-04.1": ["Sebagian Patuh", "2 dari 5 tindak lanjut melewati tenggat", 5], "SUB-TL-04.2": ["Patuh", "", 5], "SUB-PR-05.1": ["Patuh", "", 4], "SUB-PR-05.2": ["Patuh", "", 4] }),
            A(UNITS[1], "Submitted", { "SUB-MR-01.1": ["Patuh"], "SUB-MR-01.2": ["Patuh"], "SUB-MR-01.3": ["Sebagian Patuh", "Bukti kirim laporan devisa terlambat 2 hari", 10], "SUB-KP-02.1": ["Patuh"], "SUB-KP-02.2": ["Patuh"], "SUB-PDP-03.1": ["Tidak Patuh", "Hak akses dokumen valas belum direview periodik", 4], "SUB-PDP-03.2": ["Tidak Patuh", "Log akses arsip tidak tersimpan", 4], "SUB-TL-04.1": ["Patuh"], "SUB-TL-04.2": ["Patuh"], "SUB-PR-05.1": ["Sebagian Patuh", "Laporan devisa terlambat 2 hari", 6], "SUB-PR-05.2": ["Patuh"] }),
            A(UNITS[2], "Draft", { "SUB-MR-01.1": ["Patuh"], "SUB-MR-01.2": ["Patuh"], "SUB-MR-01.3": ["Patuh"], "SUB-KP-02.1": ["Patuh"], "SUB-KP-02.2": ["Sebagian Patuh", "Masa berlaku 1 dokumen habis", 3] }),
            A(UNITS[3], "Submitted", { "SUB-MR-01.1": ["Patuh"], "SUB-MR-01.2": ["Patuh"], "SUB-MR-01.3": ["Patuh"], "SUB-KP-02.1": ["Patuh"], "SUB-KP-02.2": ["Patuh"], "SUB-PDP-03.1": ["Patuh"], "SUB-PDP-03.2": ["Patuh"], "SUB-TL-04.1": ["Patuh"], "SUB-TL-04.2": ["Patuh"], "SUB-PR-05.1": ["Patuh"], "SUB-PR-05.2": ["Patuh"] }),
            A(UNITS[4], "Submitted", { "SUB-MR-01.1": ["Tidak Patuh", "Laporan profil risiko cabang belum disampaikan", 12], "SUB-MR-01.2": ["Tidak Patuh", "Belum ada persetujuan Pemimpin Cabang", 12], "SUB-MR-01.3": ["Tidak Patuh", "Tidak ada bukti pengiriman", 12], "SUB-KP-02.1": ["Sebagian Patuh", "", 10], "SUB-KP-02.2": ["Patuh"], "SUB-PDP-03.1": ["Patuh"], "SUB-PDP-03.2": ["Sebagian Patuh", "", 9], "SUB-TL-04.1": ["Patuh"], "SUB-TL-04.2": ["Patuh"], "SUB-PR-05.1": ["Tidak Patuh", "Laporan cabang ke OJK terlambat dua periode", 11], "SUB-PR-05.2": ["Sebagian Patuh", "Beberapa data tidak konsisten dengan sistem inti", 11] })
        ]);
        var uk = function (u) { return UNITS[u].nama; };
        if (cur === 0) wr(K.finding, [
            { id: "FND-001", judul: "Keterlambatan penyampaian laporan ke regulator pada akhir triwulan", sumberAudit: "OJK", unit: [uk(0), uk(1)], indikator: "IND-MR-01", severity: "High", dampak: "High", tanggal: daysAgo(38), due: daysAhead(22), status: "Open", komentar: "Perlu perbaikan proses pelaporan lintas unit", evidence: "", dibuat: "Compliance" },
            { id: "FND-002", judul: "Tindak lanjut hasil audit tahun lalu belum terselesaikan", sumberAudit: "SKAI (Audit Intern)", unit: [uk(0)], indikator: "IND-TL-04", severity: "Medium", dampak: "Medium", tanggal: daysAgo(95), due: daysAgo(5), status: "Open", komentar: "", evidence: "", dibuat: "Compliance" },
            { id: "FND-003", judul: "SOP manajemen risiko belum disesuaikan dengan POJK terbaru", sumberAudit: "BPK", unit: [uk(2)], indikator: "IND-MR-01", severity: "Critical", dampak: "Very High", tanggal: daysAgo(52), due: daysAgo(22), status: "Open", komentar: "Menjadi catatan pemeriksaan BPK", evidence: "", dibuat: "Compliance" },
            { id: "FND-004", judul: "Pengendalian akses data nasabah belum memadai", sumberAudit: "Auditor Eksternal (KAP)", unit: [uk(3)], indikator: "IND-PDP-03", severity: "Medium", dampak: "Low", tanggal: daysAgo(20), due: daysAhead(40), status: "Menunggu Validasi", komentar: "", evidence: "", dibuat: "Compliance" },
            { id: "FND-005", judul: "Dokumen validasi ekspor impor tidak lengkap", sumberAudit: "BPKP", unit: [uk(1)], indikator: "IND-KP-02", severity: "Low", dampak: "Very Low", tanggal: daysAgo(210), due: daysAgo(150), status: "Closed", komentar: "Sudah ditutup", evidence: "", dibuat: "Compliance" }
        ]);
        // Rekomendasi & notifikasi awal
        if (cur === 0) wr(K.rekom, [
            { id: "RK-001", ewsKey: "ASM-19880412001|SUB-MR-01.2", unit: uk(0), nip: UNITS[0].nip, pic: UNITS[0].pic, indikator: "IND-MR-01", sub: "SUB-MR-01.2", rekomendasi: "Segera mintakan tanda tangan Direksi pada lembar persetujuan dan unggah ulang dokumen paling lambat akhir minggu ini.", dari: "Tim Compliance", tgl: daysAgo(3), due: daysAhead(4), status: "Terkirim", tindakLanjut: "" }
        ]);
        wr(K.notif, [
            { id: "N-1", tipe: "rekomendasi", untuk: "maker", unit: uk(0), judul: "Rekomendasi baru dari Compliance", pesan: "SUB-MR-01.2 Persetujuan & Dokumentasi Manajemen — Tidak Patuh", link: "early-warning-system/early-warning-system.html", ts: daysAgo(3), read: false },
            { id: "N-2", tipe: "ews", untuk: "compliance", unit: uk(4), judul: "Peringatan dini: 4 sub indikator Tidak Patuh", pesan: "Kantor Cabang Banjarmasin — IND-MR-01, IND-PR-05", link: "early-warning-system/early-warning-system.html", ts: daysAgo(2), read: false },
            { id: "N-3", tipe: "ews", untuk: "compliance", unit: uk(1), judul: "Peringatan dini: 2 sub indikator Tidak Patuh", pesan: "Divisi Treasury — IND-PDP-03", link: "early-warning-system/early-warning-system.html", ts: daysAgo(4), read: false },
            { id: "N-4", tipe: "pengumuman", untuk: "semua", judul: "Pengumuman: jadwal penilaian Q4 dibuka", pesan: "Penilaian mandiri Q4 dibuka sampai batas waktu periode.", link: "pengumuman.html", ts: daysAgo(1), read: false }
        ]);
        // Konten beranda
        if (cur === 0) wr(K.konten, kontenDefault());
        wr(K.seed, 4);
    }

    function kontenDefault() {
        return {
            slides: [
                { id: "SL-1", judul: "Rating of Compliance Bank Kalsel", deskripsi: "Satu tempat untuk menilai, memantau, dan melaporkan tingkat kepatuhan seluruh unit kerja.", cta: "Mulai Penilaian", link: "self-asssment/self-assessment.html", tema: "biru", gambar: "", aktif: true, urut: 1 },
                { id: "SL-2", judul: "Peringatan Dini yang Langsung Bertindak", deskripsi: "Setiap temuan tidak patuh naik ke urutan teratas dan rekomendasi Compliance terkirim ke PIC unit.", cta: "Lihat Peringatan Dini", link: "early-warning-system/early-warning-system.html", tema: "merah", gambar: "", aktif: true, urut: 2 },
                { id: "SL-3", judul: "Laporan Kepatuhan Lengkap", deskripsi: "Susun laporan per unit, periode, dan indikator dengan kolom yang Anda tentukan sendiri.", cta: "Buka Laporan", link: "report.html", tema: "hijau", gambar: "", aktif: true, urut: 3 }
            ],
            pengumuman: [
                { id: "PG-1", judul: "Jadwal penilaian mandiri Q4 2026 dibuka", isi: "Seluruh unit kerja diminta menyelesaikan penilaian mandiri pada periode Q4 sesuai kalender penilaian. Penilaian yang terlambat akan tercatat pada laporan.", kategori: "Jadwal", tglMulai: daysAgo(6), tglSelesai: daysAhead(30), pin: true, aktif: true },
                { id: "PG-2", judul: "Pembaruan indikator POJK 2026", isi: "Indikator pada regulasi manajemen risiko telah diperbarui. Unit dapat melihat versi terbaru pada menu Library.", kategori: "Regulasi", tglMulai: daysAgo(12), tglSelesai: daysAhead(60), pin: false, aktif: true },
                { id: "PG-3", judul: "Pemeliharaan sistem Sabtu malam", isi: "Aplikasi tidak dapat diakses pada Sabtu pukul 22.00–24.00 WITA untuk pemeliharaan rutin.", kategori: "Sistem", tglMulai: daysAgo(1), tglSelesai: daysAhead(5), pin: false, aktif: true }
            ],
            ticker: [
                { id: "TK-1", teks: "Penilaian mandiri Q4 2026 sudah dibuka — selesaikan sebelum batas waktu periode.", aktif: true },
                { id: "TK-2", teks: "Setiap sub indikator berstatus Tidak Patuh wajib ditindaklanjuti sesuai rekomendasi Compliance.", aktif: true },
                { id: "TK-3", teks: "Pemeliharaan sistem Sabtu pukul 22.00–24.00 WITA.", aktif: true }
            ],
            news: [
                { id: "NW-1", judul: "OJK perkuat pengawasan fungsi kepatuhan bank daerah", ringkasan: "Regulator menekankan pentingnya pemantauan kepatuhan yang berkelanjutan di seluruh lini organisasi.", isi: "Penguatan fungsi kepatuhan menjadi salah satu fokus pengawasan. Bank diminta memastikan setiap unit kerja memiliki mekanisme penilaian mandiri, pelaporan, dan tindak lanjut yang terdokumentasi.\n\nBagi Bank Kalsel, aplikasi e-Compliance membantu menjaga konsistensi penilaian antar unit.", kategori: "Regulasi", tgl: daysAgo(4), penulis: "Tim Compliance", tema: "biru", gambar: "", aktif: true },
                { id: "NW-2", judul: "Tips menyiapkan bukti dukung penilaian mandiri", ringkasan: "Bukti yang rapi mempercepat proses review dan mengurangi pengembalian dokumen.", isi: "Pastikan setiap dokumen memiliki tanggal terbit, nomor dokumen, dan masa berlaku yang jelas. Beri catatan singkat jika sebuah sub indikator dinilai Tidak Patuh agar Compliance dapat menyusun rekomendasi yang tepat.", kategori: "Panduan", tgl: daysAgo(9), penulis: "Tim Compliance", tema: "hijau", gambar: "", aktif: true },
                { id: "NW-3", judul: "Hasil rating kepatuhan triwulan sebelumnya dirilis", ringkasan: "Sebagian besar unit berada pada kategori Patuh. Beberapa unit masih memerlukan pendampingan.", isi: "Rekapitulasi tingkat kepatuhan Q3 telah dirilis. Unit dengan kategori Kurang Patuh dan Tidak Patuh akan mendapat rekomendasi langsung dari tim Compliance.", kategori: "Pengumuman", tgl: daysAgo(20), penulis: "Admin", tema: "ungu", gambar: "", aktif: true }
            ],
            faq: [
                { id: "FQ-1", tanya: "Apa itu Rating of Compliance (ROC)?", jawab: "ROC adalah tingkat kepatuhan unit kerja terhadap regulasi yang dihitung dari hasil penilaian indikator, temuan audit, dan survei budaya kepatuhan.", aktif: true },
                { id: "FQ-2", tanya: "Siapa yang menilai dan siapa yang menentukan nilai final?", jawab: "Unit (maker) menilai kepatuhan sub indikator. Tim Compliance mereview dan menetapkan nilai resmi, serta mengisi temuan audit.", aktif: true },
                { id: "FQ-3", tanya: "Apa yang terjadi jika sub indikator dinilai Tidak Patuh?", jawab: "Sub indikator masuk ke urutan teratas Early Warning System, notifikasi muncul di lonceng, dan Compliance mengirim rekomendasi ke PIC unit.", aktif: true },
                { id: "FQ-4", tanya: "Bagaimana temuan audit dinilai?", jawab: "Temuan dari SKAI, auditor eksternal, OJK, BI, BPK, atau BPKP diinput langsung oleh Compliance dengan penilaian kualitatif. Unit hanya menindaklanjuti.", aktif: true }
            ],
            kontak: { alamat: "Gedung Kantor Pusat PT BPD Kalimantan Selatan, Banjarmasin", telepon: "(isi nomor resmi)", email: "(isi email resmi)", jam: "Senin – Jumat, 08.00 – 16.00 WITA" }
        };
    }

    // ------------------------------------------------------------------ konten
    function konten() {
        seed();
        var k = rd(K.konten, null);
        if (!k) { k = kontenDefault(); wr(K.konten, k); }
        var d = kontenDefault();
        Object.keys(d).forEach(function (key) { if (k[key] === undefined) k[key] = d[key]; });
        return k;
    }
    function saveKonten(k) { wr(K.konten, k); }
    function aktifSekarang(it) {
        if (it.aktif === false) return false;
        var t = iso(new Date());
        if (it.tglMulai && t < it.tglMulai) return false;
        if (it.tglSelesai && t > it.tglSelesai) return false;
        return true;
    }

    // ------------------------------------------------------------------ penilaian
    function assessments() { seed(); return rd(K.assess, []); }
    function saveAssessments(list) { wr(K.assess, list); }
    function getAssessment(id) { var l = assessments(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
    function allSubs() { var o = []; CATALOG.forEach(function (i) { i.subs.forEach(function (s) { o.push({ ind: i, sub: s }); }); }); return o; }

    // Hitung skor langsung (partial = sementara bila belum semua terisi)
    function hitung(a) {
        var perInd = [], R = roc();
        var sumB = 0, sumS = 0, terisi = 0, total = 0, lengkap = true;
        CATALOG.forEach(function (ind) {
            var sb = 0, ss = 0, n = 0, filled = 0, tb = 0;
            ind.subs.forEach(function (s) {
                total++;
                var it = a.nilai[s.kode];
                if (!it) { n++; return; }
                filled++; terisi++;
                var ni = nilaiInfo(it.v);
                if (!ni || ni.v === null) { tb++; return; }
                sb += s.bobot; ss += ni.v * s.bobot;
            });
            var skor = sb > 0 ? Math.round(ss / sb * 100) / 100 : null;
            var lengkapInd = filled === ind.subs.length;
            if (!lengkapInd) lengkap = false;
            perInd.push({ ind: ind, skor: skor, filled: filled, total: ind.subs.length, lengkap: lengkapInd, tb: tb, kategori: skor === null ? null : R.kategori(skor) });
            if (skor !== null) { sumB += ind.bobot; sumS += skor * ind.bobot; }
        });
        var skorAll = sumB > 0 ? Math.round(sumS / sumB * 100) / 100 : null;
        var tidak = 0, sebagian = 0;
        Object.keys(a.nilai).forEach(function (k) { var v = a.nilai[k].v; if (v === "Tidak Patuh") tidak++; else if (v === "Sebagian Patuh") sebagian++; });
        return { perInd: perInd, skor: skorAll, kategori: skorAll === null ? null : R.kategori(skorAll), terisi: terisi, total: total, progress: total ? Math.round(terisi / total * 100) : 0, final: lengkap, tidak: tidak, sebagian: sebagian };
    }

    // ------------------------------------------------------------------ EWS
    function ewsItems() {
        var out = [], rk = rd(K.rekom, []);
        assessments().forEach(function (a) {
            Object.keys(a.nilai).forEach(function (kodeSub) {
                var it = a.nilai[kodeSub];
                if (it.v !== "Tidak Patuh" && it.v !== "Sebagian Patuh") return;
                var found = null;
                CATALOG.forEach(function (i) { i.subs.forEach(function (s) { if (s.kode === kodeSub) found = { ind: i, sub: s }; }); });
                if (!found) return;
                var key = a.id + "|" + kodeSub;
                var r = null; rk.forEach(function (x) { if (x.ewsKey === key) r = x; });
                var umur = Math.max(0, Math.floor((new Date() - new Date(it.ts)) / 86400000));
                out.push({ key: key, asmId: a.id, unit: a.unit, pic: a.pic, nip: a.nip, kodeSub: kodeSub, sub: found.sub, ind: found.ind, nilai: it.v, level: it.v === "Tidak Patuh" ? "Tidak Patuh" : "Perhatian", catatan: it.catatan, ts: it.ts, umur: umur, rekom: r });
            });
        });
        out.sort(function (x, y) {
            var lx = x.level === "Tidak Patuh" ? 0 : 1, ly = y.level === "Tidak Patuh" ? 0 : 1;
            if (lx !== ly) return lx - ly;
            if (x.ind.kritis !== y.ind.kritis) return x.ind.kritis ? -1 : 1;
            if (!!x.rekom !== !!y.rekom) return x.rekom ? 1 : -1; // yang belum direkomendasikan lebih dulu
            return y.umur - x.umur;
        });
        return out;
    }

    function kirimRekomendasi(item, teks, due) {
        var rk = rd(K.rekom, []);
        var r = { id: uid("RK"), ewsKey: item.key, unit: item.unit, nip: item.nip, pic: item.pic, indikator: item.ind.kode, sub: item.kodeSub, rekomendasi: teks, dari: "Tim Compliance", tgl: iso(new Date()), due: due || daysAhead(14), status: "Terkirim", tindakLanjut: "" };
        rk = rk.filter(function (x) { return x.ewsKey !== item.key; });
        rk.unshift(r);
        wr(K.rekom, rk);
        addNotif({ tipe: "rekomendasi", untuk: "maker", unit: item.unit, judul: "Rekomendasi baru dari Compliance", pesan: item.kodeSub + " " + item.sub.nama + " — " + item.nilai, link: "early-warning-system/early-warning-system.html" });
        return r;
    }
    function updateRekom(id, patch) {
        var rk = rd(K.rekom, []);
        rk.forEach(function (x) { if (x.id === id) Object.keys(patch).forEach(function (k) { x[k] = patch[k]; }); });
        wr(K.rekom, rk);
    }
    function rekomList() { seed(); return rd(K.rekom, []); }

    // ------------------------------------------------------------------ notifikasi
    function role() { return rd(K.role, "compliance"); }
    function setRole(r) { wr(K.role, r); }
    function notifs() { seed(); return rd(K.notif, []); }
    function addNotif(n) {
        var l = notifs();
        n.id = uid("N"); n.ts = iso(new Date()); n.read = false;
        l.unshift(n); wr(K.notif, l.slice(0, 60));
    }
    // Sinkronkan notifikasi EWS dari hasil penilaian (satu notifikasi ringkas per unit, tanpa duplikat)
    function syncEwsNotif() {
        var items = ewsItems().filter(function (i) { return i.level === "Tidak Patuh"; });
        var perUnit = {};
        items.forEach(function (i) { perUnit[i.unit] = (perUnit[i.unit] || 0) + 1; });
        var l = notifs();
        Object.keys(perUnit).forEach(function (u) {
            var judul = "Peringatan dini: " + perUnit[u] + " sub indikator Tidak Patuh";
            var ada = l.some(function (n) { return n.tipe === "ews" && n.unit === u && n.judul === judul; });
            if (!ada) { l = l.filter(function (n) { return !(n.tipe === "ews" && n.unit === u); }); l.unshift({ id: uid("N"), tipe: "ews", untuk: "compliance", unit: u, judul: judul, pesan: u, link: "early-warning-system/early-warning-system.html", ts: iso(new Date()), read: false }); }
        });
        wr(K.notif, l);
    }
    function notifUntuk(r) { return notifs().filter(function (n) { return n.untuk === "semua" || n.untuk === r; }); }
    function belumBaca(r) { return notifUntuk(r).filter(function (n) { return !n.read; }).length; }
    function tandaiBaca(id) { var l = notifs(); l.forEach(function (n) { if (id === "*" || n.id === id) n.read = true; }); wr(K.notif, l); }

    var NOTIF_IC = { ews: ["fa-triangle-exclamation", "text-rose-500"], rekomendasi: ["fa-paper-plane", "text-blue-500"], pengumuman: ["fa-bullhorn", "text-amber-500"], finding: ["fa-list-check", "text-orange-500"] };

    function renderBell() {
        var host = document.getElementById("ecBellWrap");
        if (!host) return;
        var r = role(), list = notifUntuk(r), n = list.filter(function (x) { return !x.read; }).length;
        var pre = rel();
        host.innerHTML =
            '<button type="button" id="ecBellBtn" class="relative w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-700/80 border border-slate-300 dark:border-slate-700/70 text-slate-600 dark:text-slate-300 flex items-center justify-center transition cursor-pointer" title="Notifikasi"><i class="fa-solid fa-bell text-sm"></i>' +
            (n ? '<span class="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">' + (n > 9 ? "9+" : n) + "</span>" : "") + "</button>" +
            '<div id="ecBellPanel" class="hidden absolute right-0 top-11 w-[22rem] max-w-[92vw] bg-white dark:bg-[#0b0f19] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl z-50 text-xs overflow-hidden">' +
            '<div class="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between"><strong class="text-slate-900 dark:text-white text-sm">Notifikasi</strong><button type="button" id="ecBellReadAll" class="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer">Tandai semua dibaca</button></div>' +
            '<div class="px-4 py-2 bg-slate-50 dark:bg-[#101624] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"><span class="text-slate-500">Lihat sebagai</span><div class="inline-flex rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700">' +
            ["compliance", "maker"].map(function (x) { return '<button type="button" data-role="' + x + '" class="px-3 py-1 text-[11px] font-semibold cursor-pointer ' + (r === x ? "bg-blue-600 text-white" : "bg-white dark:bg-[#131a29] text-slate-600 dark:text-slate-300") + '">' + (x === "maker" ? "PIC Maker" : "Compliance") + "</button>"; }).join("") + "</div></div>" +
            '<div class="max-h-80 overflow-y-auto">' +
            (list.slice(0, 12).map(function (x) {
                var ic = NOTIF_IC[x.tipe] || NOTIF_IC.ews;
                return '<a href="' + pre + x.link + '" data-nid="' + x.id + '" class="flex gap-3 px-4 py-3 border-b border-slate-100 dark:border-slate-800/70 hover:bg-slate-50 dark:hover:bg-slate-800/40 ' + (x.read ? "opacity-60" : "") + '"><i class="fa-solid ' + ic[0] + " " + ic[1] + ' mt-0.5"></i><span class="min-w-0"><span class="block font-semibold text-slate-900 dark:text-white">' + esc(x.judul) + '</span><span class="block text-slate-500 dark:text-slate-400 truncate">' + esc(x.pesan) + '</span><span class="block text-[10px] text-slate-400 mt-0.5">' + fmtTgl(x.ts) + "</span></span></a>";
            }).join("") || '<p class="px-4 py-8 text-center text-slate-500">Tidak ada notifikasi.</p>') + "</div></div>";
        document.getElementById("ecBellBtn").onclick = function (e) { e.stopPropagation(); document.getElementById("ecBellPanel").classList.toggle("hidden"); };
        document.getElementById("ecBellReadAll").onclick = function () { notifUntuk(r).forEach(function (x) { tandaiBaca(x.id); }); renderBell(); document.getElementById("ecBellPanel").classList.remove("hidden"); };
        Array.prototype.forEach.call(host.querySelectorAll("[data-role]"), function (b) { b.onclick = function (e) { e.stopPropagation(); setRole(b.getAttribute("data-role")); renderBell(); document.getElementById("ecBellPanel").classList.remove("hidden"); if (global.ecOnRole) global.ecOnRole(); }; });
        Array.prototype.forEach.call(host.querySelectorAll("[data-nid]"), function (a) { a.onclick = function () { tandaiBaca(a.getAttribute("data-nid")); }; });
    }

    function injectBell() {
        if (document.getElementById("ecBellWrap")) return;
        var t = document.querySelector("[data-theme-toggle]");
        if (!t || !t.parentNode) return;
        var w = document.createElement("div");
        w.id = "ecBellWrap"; w.className = "relative"; w.style.zIndex = 50;
        t.parentNode.insertBefore(w, t);
        renderBell();
        document.addEventListener("click", function (e) { var p = document.getElementById("ecBellPanel"); if (p && !p.contains(e.target)) p.classList.add("hidden"); });
    }

    // ------------------------------------------------------------------ running text
    function injectTicker() {
        if (document.getElementById("ecTicker")) return;
        var hdr = document.querySelector("header");
        if (!hdr || !hdr.parentNode) return;
        var items = konten().ticker.filter(function (t) { return t.aktif !== false; });
        if (!items.length) return;
        var st = document.createElement("style");
        st.textContent = "@keyframes ecMarquee{from{transform:translateX(0)}to{transform:translateX(-50%)}}#ecTicker .trk{display:inline-flex;white-space:nowrap;animation:ecMarquee var(--ecdur,40s) linear infinite}#ecTicker:hover .trk{animation-play-state:paused}";
        document.head.appendChild(st);
        var txt = items.map(function (t) { return '<span class="mx-8"><i class="fa-solid fa-bullhorn mr-2 text-amber-300"></i>' + esc(t.teks) + "</span>"; }).join("");
        var bar = document.createElement("div");
        bar.id = "ecTicker"; bar.className = "shrink-0 bg-blue-700 dark:bg-blue-900/70 text-white text-xs overflow-hidden h-8 flex items-center";
        var dur = Math.max(25, Math.round(items.join("").length / 4));
        bar.innerHTML = '<div class="trk" style="--ecdur:' + Math.min(120, dur + items.length * 12) + 's">' + txt + txt + "</div>";
        hdr.parentNode.insertBefore(bar, hdr.nextSibling);
    }

    // ------------------------------------------------------------------ sumber audit
    function sumberAudit() { seed(); return rd(K.sumber, []); }
    function saveSumber(l) { wr(K.sumber, l); }

    // ------------------------------------------------------------------ findings (diisi Compliance)
    function findings() { seed(); var l = rd(K.finding, []); return Array.isArray(l) ? l : []; }
    function saveFindings(l) { wr(K.finding, l); }

    // ------------------------------------------------------------------ konfigurasi laporan
    var RPT_FIELDS = [
        { k: "unit", label: "Unit Kerja", def: true }, { k: "pic", label: "PIC Maker", def: true }, { k: "tahunPeriode", label: "Tahun - Periode", def: true },
        { k: "status", label: "Status Penilaian", def: true }, { k: "progress", label: "Progress (%)", def: true }, { k: "skor", label: "Skor Kepatuhan", def: true },
        { k: "kategori", label: "Tingkat Kepatuhan", def: true }, { k: "patuh", label: "Jumlah Patuh", def: false }, { k: "sebagian", label: "Jumlah Sebagian Patuh", def: false },
        { k: "tidak", label: "Jumlah Tidak Patuh", def: true }, { k: "finding", label: "Finding Terbuka", def: true }, { k: "skorFinding", label: "Skor Finding", def: false },
        { k: "rekom", label: "Rekomendasi Dikirim", def: false }, { k: "tl", label: "Status Tindak Lanjut", def: false }, { k: "terakhir", label: "Terakhir Diperbarui", def: false }
    ];
    function rptCfg() {
        var c = rd(K.rpt, null);
        if (!c) { c = { unit: RPT_FIELDS.filter(function (f) { return f.def; }).map(function (f) { return f.k; }) }; }
        return c;
    }
    function saveRptCfg(c) { wr(K.rpt, c); }

    // ------------------------------------------------------------------ autentikasi (prototipe)
    var AUTH = "ec_auth_v1";
    function auth() { return rd(AUTH, null); }
    function login(user) { wr(AUTH, user); setRole(user.role === "maker" ? "maker" : "compliance"); }
    function logout() { try { global.localStorage.removeItem(AUTH); } catch (e) {} global.location.href = rel() + "index.html"; }
    function isPublic() { return document.body && document.body.getAttribute("data-public") === "1"; }
    function guard() {
        if (isPublic()) return true;
        if (auth()) return true;
        global.location.replace(rel() + "login.html");
        return false;
    }

    // ------------------------------------------------------------------ init
    function init() {
        seed();
        if (!guard()) return;
        if (!isPublic()) injectBell();
        injectTicker();
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();

    global.EC = {
        K: K, rd: rd, wr: wr, uid: uid, esc: esc, iso: iso, fmtTgl: fmtTgl, daysAgo: daysAgo, daysAhead: daysAhead,
        UNITS: UNITS, CATALOG: CATALOG, NILAI: NILAI, nilaiInfo: nilaiInfo, badge: badge, BADGE: BADGE, allSubs: allSubs,
        konten: konten, saveKonten: saveKonten, aktifSekarang: aktifSekarang, kontenDefault: kontenDefault,
        assessments: assessments, saveAssessments: saveAssessments, getAssessment: getAssessment, hitung: hitung,
        ewsItems: ewsItems, kirimRekomendasi: kirimRekomendasi, updateRekom: updateRekom, rekomList: rekomList,
        role: role, setRole: setRole, auth: auth, login: login, logout: logout, notifs: notifs, addNotif: addNotif, syncEwsNotif: syncEwsNotif, belumBaca: belumBaca, renderBell: renderBell, tandaiBaca: tandaiBaca,
        sumberAudit: sumberAudit, saveSumber: saveSumber, findings: findings, saveFindings: saveFindings,
        RPT_FIELDS: RPT_FIELDS, rptCfg: rptCfg, saveRptCfg: saveRptCfg, seed: seed
    };
})(window);
