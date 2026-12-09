// scoring.js
// Modul bersama e-Compliance: konfigurasi skor ROC, rumus perhitungan, dan sumber tunggal Tahun/Periode.
// Dipakai oleh: self-assessment, review, dashboard, library (regulasi/indikator), survei, finding register.
// Semua data mock disimpan di localStorage (sama seperti halaman lain pada desain ini).

(function (global) {
    "use strict";

    var KEY_CONFIG = "ecompliance_roc_config_v1";
    var KEY_RATING = "ecompliance_rating_penilaian_v3";
    var KEY_PERIODE = "ecompliance_periode_periode_v1";
    var KEY_TAHUN = "ecompliance_periode_tahun_v1";
    var KEY_PENILAIAN = "ecompliance_penilaian_audit_data";
    var KEY_SEVERITY = "ecompliance_severity_audit_v3";

    // ------------------------------------------------------------------
    // 1. Konfigurasi default (dapat diubah dari Parameter > Konfigurasi Skor ROC)
    // ------------------------------------------------------------------
    var DEFAULT_CONFIG = {
        // Komponen indeks ROC (skala 0-100 semuanya, total bobot WAJIB 100%)
        komponen: { regulasi: 70, finding: 20, budaya: 10 },
        // Aturan knock-out: indikator kritis gagal / finding Critical melewati SLA => kategori dibatasi
        knockout: { aktif: true, batasKategori: "Cukup Patuh", slaHariCritical: 30, batasSkorIndikatorKritis: 50 },
        // Faktor umur finding open: makin lama makin besar penalti
        agingFaktor: [
            { hariMin: 0, faktor: 1 },
            { hariMin: 30, faktor: 1.25 },
            { hariMin: 90, faktor: 1.5 }
        ],
        // Finding yang dilaporkan unit sendiri (self-identified) dikenai penalti lebih ringan agar unit tidak enggan melapor
        faktorSelfIdentified: 0.5
    };

    var DEFAULT_RATING = [
        { rating: "Sangat Patuh", min: 85, max: 100, active: true },
        { rating: "Patuh", min: 70, max: 84.99, active: true },
        { rating: "Cukup Patuh", min: 55, max: 69.99, active: true },
        { rating: "Kurang Patuh", min: 40, max: 54.99, active: true },
        { rating: "Tidak Patuh", min: 0, max: 39.99, active: true }
    ];

    var DEFAULT_PENILAIAN = { "Very High": 100, "High": 80, "Medium": 60, "Low": 40, "Very Low": 20 };
    var DEFAULT_SEVERITY = { "Critical": 40, "High": 30, "Medium": 20, "Low": 10 };

    var DEFAULT_PERIODE = [
        { id: 1, tahun: "2026", periode: "Q1 Jan-Mar", activeStatus: "Active", tanggalBuka: "2026-04-01", tanggalTutup: "2026-04-15" },
        { id: 2, tahun: "2026", periode: "Q2 Apr-Jun", activeStatus: "Active", tanggalBuka: "2026-07-01", tanggalTutup: "2026-07-15" },
        { id: 3, tahun: "2026", periode: "Q3 Jul-Sep", activeStatus: "Inactive", tanggalBuka: "2026-10-01", tanggalTutup: "2026-10-15" },
        { id: 4, tahun: "2026", periode: "Q4 Okt-Des", activeStatus: "Inactive", tanggalBuka: "2027-01-05", tanggalTutup: "2027-01-20" }
    ];

    var DEFAULT_TAHUN = [
        { id: 1, nama: "2026", activeStatus: "Active" },
        { id: 2, nama: "2025", activeStatus: "Active" },
        { id: 3, nama: "2024", activeStatus: "Inactive" }
    ];

    // ------------------------------------------------------------------
    // 2. Helper umum
    // ------------------------------------------------------------------
    function readJSON(key, fallback) {
        try {
            var raw = global.localStorage.getItem(key);
            if (!raw) return fallback;
            var parsed = JSON.parse(raw);
            return parsed === null || parsed === undefined ? fallback : parsed;
        } catch (e) {
            return fallback;
        }
    }

    function writeJSON(key, value) {
        try { global.localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
    }

    function num(v) {
        var n = typeof v === "number" ? v : parseFloat(String(v).replace(",", "."));
        return isNaN(n) ? 0 : n;
    }

    function round2(n) {
        return Math.round((n + Number.EPSILON) * 100) / 100;
    }

    // Format angka Indonesia, 2 desimal (tidak dibulatkan ke bilangan bulat)
    function fmt(n, digits) {
        if (n === null || n === undefined || isNaN(n)) return "-";
        var d = typeof digits === "number" ? digits : 2;
        return Number(n).toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });
    }

    // ------------------------------------------------------------------
    // 3. Konfigurasi
    // ------------------------------------------------------------------
    function getConfig() {
        var saved = readJSON(KEY_CONFIG, null);
        if (!saved) return JSON.parse(JSON.stringify(DEFAULT_CONFIG));
        var cfg = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
        if (saved.komponen) cfg.komponen = Object.assign(cfg.komponen, saved.komponen);
        if (saved.knockout) cfg.knockout = Object.assign(cfg.knockout, saved.knockout);
        if (Array.isArray(saved.agingFaktor) && saved.agingFaktor.length) cfg.agingFaktor = saved.agingFaktor;
        if (typeof saved.faktorSelfIdentified === "number") cfg.faktorSelfIdentified = saved.faktorSelfIdentified;
        return cfg;
    }

    function saveConfig(cfg) { writeJSON(KEY_CONFIG, cfg); }

    function totalKomponen(cfg) {
        var k = (cfg || getConfig()).komponen;
        return num(k.regulasi) + num(k.finding) + num(k.budaya);
    }

    // ------------------------------------------------------------------
    // 4. Parameter yang sudah ada (Penilaian Audit, Severity, Rating)
    // ------------------------------------------------------------------
    function getPenilaianMap() {
        var list = readJSON(KEY_PENILAIAN, null);
        if (!Array.isArray(list) || !list.length) return Object.assign({}, DEFAULT_PENILAIAN);
        var map = {};
        list.forEach(function (it) {
            if (it && it.status !== "Inactive" && it.nama) map[it.nama] = num(it.nilai);
        });
        return Object.keys(map).length ? map : Object.assign({}, DEFAULT_PENILAIAN);
    }

    function getSeverityMap() {
        var list = readJSON(KEY_SEVERITY, null);
        if (!Array.isArray(list) || !list.length) return Object.assign({}, DEFAULT_SEVERITY);
        var map = {};
        list.forEach(function (it) {
            if (it && it.status !== "Tidak Aktif" && it.severity) {
                var b = num(it.bobot);
                map[it.severity] = b > 0 && b <= 1 ? b * 100 : b;
            }
        });
        return Object.keys(map).length ? map : Object.assign({}, DEFAULT_SEVERITY);
    }

    function getRatingList() {
        var list = readJSON(KEY_RATING, null);
        var base = Array.isArray(list) && list.length ? list : DEFAULT_RATING;
        return base
            .filter(function (r) {
                var active = typeof r.active === "boolean" ? r.active : (r.status ? (r.status === "Aktif" || r.status === "Active") : true);
                return active;
            })
            .map(function (r) { return { rating: r.rating || r.nama, min: num(r.min), max: num(r.max) }; })
            .sort(function (a, b) { return b.min - a.min; });
    }

    // Kategori ditentukan dari nilai yang BELUM dibulatkan; batas bawah (min) menjadi penentu
    function kategori(skor) {
        if (skor === null || skor === undefined || isNaN(skor)) return null;
        var list = getRatingList();
        for (var i = 0; i < list.length; i++) {
            if (skor >= list[i].min) return list[i].rating;
        }
        return list.length ? list[list.length - 1].rating : null;
    }

    function kategoriRank(name) {
        var list = getRatingList(); // urut tinggi -> rendah
        for (var i = 0; i < list.length; i++) if (list[i].rating === name) return list.length - i; // makin besar makin baik
        return 0;
    }

    function kategoriBadgeClass(name) {
        var n = String(name || "").toLowerCase();
        if (n.indexOf("sangat") === 0) return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30";
        if (n === "patuh") return "bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/30";
        if (n.indexOf("cukup") === 0) return "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30";
        if (n.indexOf("kurang") === 0) return "bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30";
        return "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30";
    }

    // ------------------------------------------------------------------
    // 5. Rumus skor (semua komponen skala 0-100)
    // ------------------------------------------------------------------
    // Sub indikator -> Indikator: SUM(nilai sub x bobot sub) / SUM(bobot sub). Return null bila ada sub belum dinilai.
    function skorIndikator(subs) {
        if (!subs || !subs.length) return null;
        var sumB = 0, sum = 0;
        for (var i = 0; i < subs.length; i++) {
            if (subs[i].nilai === null || subs[i].nilai === undefined || subs[i].nilai === "") return null;
            sumB += num(subs[i].bobot);
            sum += num(subs[i].nilai) * num(subs[i].bobot);
        }
        return sumB > 0 ? round2(sum / sumB) : null;
    }

    // Indikator -> Regulasi, dan Regulasi -> Skor Regulasi unit.
    // item: { skor, bobot, berlaku:false } ; yang "Tidak Berlaku" dikeluarkan dan bobot sisanya dinormalisasi otomatis.
    function skorBerbobot(items) {
        if (!items || !items.length) return null;
        var sumB = 0, sum = 0, ada = 0;
        for (var i = 0; i < items.length; i++) {
            if (items[i].berlaku === false) continue;
            if (items[i].skor === null || items[i].skor === undefined) return null; // belum final -> jangan dirata-rata sebagian
            sumB += num(items[i].bobot);
            sum += num(items[i].skor) * num(items[i].bobot);
            ada++;
        }
        return ada && sumB > 0 ? round2(sum / sumB) : null;
    }

    function agingFaktor(umurHari, cfg) {
        var list = (cfg || getConfig()).agingFaktor.slice().sort(function (a, b) { return a.hariMin - b.hariMin; });
        var f = 1;
        for (var i = 0; i < list.length; i++) if (umurHari >= list[i].hariMin) f = list[i].faktor;
        return f;
    }

    // Penalti 1 finding (poin) = Nilai Penilaian Audit(%) x Bobot Severity(%) x Faktor Umur x Faktor Sumber
    //   Nilai Penilaian Audit = hasil validasi reviewer (Very High=100 ... Very Low=20) = TINGKAT DAMPAK temuan.
    //   Makin tinggi nilainya, makin besar penalti. Finding yang sudah Closed (tervalidasi) tidak dihitung.
    function penaltiFinding(f, cfg) {
        cfg = cfg || getConfig();
        if (f.status === "Closed") return 0;
        var pen = getPenilaianMap(), sev = getSeverityMap();
        var nilai = typeof f.nilaiAudit === "number" ? f.nilaiAudit : num(pen[f.dampak] !== undefined ? pen[f.dampak] : pen[f.nilaiAudit]);
        var bobot = num(sev[f.severity]);
        var faktorSumber = f.sumber === "Self-identified" ? cfg.faktorSelfIdentified : 1;
        return round2((nilai / 100) * bobot * agingFaktor(num(f.umurHari), cfg) * faktorSumber);
    }

    // Skor Finding = 100 - SUM(penalti), batas bawah 0. Tanpa finding open => 100 (bukan 0).
    function skorFinding(findings, cfg) {
        cfg = cfg || getConfig();
        var total = 0;
        (findings || []).forEach(function (f) { total += penaltiFinding(f, cfg); });
        return { skor: Math.max(0, round2(100 - total)), totalPenalti: round2(total) };
    }

    // Skor ROC unit = a% Regulasi + b% Finding + c% Budaya. Bila Budaya belum ada, bobot dinormalisasi & ditandai parsial.
    function skorROC(komp, cfg) {
        cfg = cfg || getConfig();
        var w = cfg.komponen, sum = 0, sumW = 0, parsial = false;
        [["regulasi", komp.regulasi], ["finding", komp.finding], ["budaya", komp.budaya]].forEach(function (p) {
            if (p[1] === null || p[1] === undefined) { parsial = true; return; }
            sum += num(p[1]) * num(w[p[0]]);
            sumW += num(w[p[0]]);
        });
        return { skor: sumW > 0 ? round2(sum / sumW) : null, parsial: parsial };
    }

    // Override knock-out: kategori dibatasi (tidak boleh lebih baik dari batas) bila ada pemicu
    function terapkanKnockout(kategoriAsal, pemicu, cfg) {
        cfg = cfg || getConfig();
        if (!cfg.knockout.aktif || !pemicu || !pemicu.length) return { kategori: kategoriAsal, dibatasi: false, pemicu: [] };
        var batas = cfg.knockout.batasKategori;
        if (kategoriRank(kategoriAsal) > kategoriRank(batas)) return { kategori: batas, dibatasi: true, pemicu: pemicu };
        return { kategori: kategoriAsal, dibatasi: false, pemicu: pemicu };
    }

    // ------------------------------------------------------------------
    // 6. Tahun / Periode (sumber tunggal = Parameter > Periode)
    // ------------------------------------------------------------------
    function getTahunList() {
        var list = readJSON(KEY_TAHUN, null);
        var base = Array.isArray(list) && list.length ? list : DEFAULT_TAHUN;
        return base
            .filter(function (t) { return (t.activeStatus || "Active") === "Active"; })
            .map(function (t) { return String(t.nama || t.tahun); })
            .sort(function (a, b) { return b.localeCompare(a); });
    }

    function getPeriodeList() {
        var list = readJSON(KEY_PERIODE, null);
        var base = Array.isArray(list) && list.length ? list : DEFAULT_PERIODE;
        return base.map(function (p) {
            var m = /Q\s*([1-4])/i.exec(p.periode || "");
            var kode = m ? "Q" + m[1] : String(p.periode || "");
            var romawi = { "1": "I", "2": "II", "3": "III", "4": "IV" }[m ? m[1] : ""] || "";
            var rentang = (/[A-Za-z]{3}-[A-Za-z]{3}/.exec(p.periode || "") || [""])[0].replace("-", "–");
            return {
                tahun: String(p.tahun),
                kode: kode,
                label: m ? "Triwulan " + romawi + (rentang ? " (" + rentang + ")" : "") : String(p.periode),
                aktif: (p.activeStatus || "Active") === "Active",
                tanggalBuka: p.tanggalBuka || "",
                tanggalTutup: p.tanggalTutup || ""
            };
        });
    }

    // Label standar untuk ditampilkan di semua modul: "Triwulan I 2026"
    function labelPeriode(tahun, kode) {
        var map = { Q1: "Triwulan I", Q2: "Triwulan II", Q3: "Triwulan III", Q4: "Triwulan IV" };
        var k = String(kode || "").toUpperCase().replace(/^TW\s*/, "Q").replace(/[^Q0-9]/g, "");
        return (map[k] || kode) + (tahun ? " " + tahun : "");
    }

    // Isi <select> tahun dari master. opts: { placeholder, all, selected }
    function fillTahunSelect(sel, opts) {
        if (!sel) return;
        opts = opts || {};
        var cur = opts.selected || sel.value;
        var html = "";
        if (opts.all) html += '<option value="' + opts.all.value + '">' + opts.all.label + "</option>";
        else if (opts.placeholder) html += '<option value="" disabled>' + opts.placeholder + "</option>";
        getTahunList().forEach(function (t) { html += '<option value="' + t + '">' + t + "</option>"; });
        sel.innerHTML = html;
        if (cur && sel.querySelector('option[value="' + cur + '"]')) sel.value = cur;
        else if (!opts.all && sel.options.length) sel.selectedIndex = opts.placeholder ? 1 : 0;
    }

    // Isi <select> periode dari master. opts: { placeholder, all:{value,label}, selected, tahun, onlyActive }
    function fillPeriodeSelect(sel, opts) {
        if (!sel) return;
        opts = opts || {};
        var cur = opts.selected || sel.value;
        var seen = {}, html = "";
        if (opts.all) html += '<option value="' + opts.all.value + '">' + opts.all.label + "</option>";
        else if (opts.placeholder) html += '<option value="" disabled>' + opts.placeholder + "</option>";
        getPeriodeList().forEach(function (p) {
            if (opts.tahun && p.tahun !== String(opts.tahun)) return;
            if (opts.onlyActive && !p.aktif) return;
            if (seen[p.kode]) return;
            seen[p.kode] = true;
            html += '<option value="' + p.kode + '">' + p.label + "</option>";
        });
        sel.innerHTML = html;
        if (cur && sel.querySelector('option[value="' + cur + '"]')) sel.value = cur;
        else if (!opts.all && sel.options.length) sel.selectedIndex = opts.placeholder ? 1 : 0;
    }

    // Periode terbuka = tanggal hari ini berada di antara tanggal buka & tutup (dipakai EWS untuk menghitung jatuh tempo)
    function periodeTerbuka(tahun, kode, today) {
        var t = today ? new Date(today) : new Date();
        var found = getPeriodeList().filter(function (p) { return p.tahun === String(tahun) && p.kode === kode; })[0];
        if (!found || !found.tanggalBuka || !found.tanggalTutup) return null;
        return t >= new Date(found.tanggalBuka) && t <= new Date(found.tanggalTutup + "T23:59:59");
    }

    // ------------------------------------------------------------------
    // 7. Validasi bobot (aturan umum: bobot anak per induk = 100%)
    // ------------------------------------------------------------------
    function bobotStatus(total) {
        var t = round2(num(total));
        if (t === 100) return { ok: true, sisa: 0, text: "Genap 100%", level: "ok" };
        if (t < 100) return { ok: false, sisa: round2(100 - t), text: "Kurang " + fmt(100 - t, 0) + "% lagi", level: "warn" };
        return { ok: false, sisa: 0, lebih: round2(t - 100), text: "Lebih " + fmt(t - 100, 0) + "% dari 100%", level: "err" };
    }

    global.ROC = {
        KEY_CONFIG: KEY_CONFIG,
        DEFAULT_CONFIG: DEFAULT_CONFIG,
        getConfig: getConfig,
        saveConfig: saveConfig,
        totalKomponen: totalKomponen,
        getPenilaianMap: getPenilaianMap,
        getSeverityMap: getSeverityMap,
        getRatingList: getRatingList,
        kategori: kategori,
        kategoriRank: kategoriRank,
        kategoriBadgeClass: kategoriBadgeClass,
        skorIndikator: skorIndikator,
        skorBerbobot: skorBerbobot,
        penaltiFinding: penaltiFinding,
        agingFaktor: agingFaktor,
        skorFinding: skorFinding,
        skorROC: skorROC,
        terapkanKnockout: terapkanKnockout,
        getTahunList: getTahunList,
        getPeriodeList: getPeriodeList,
        labelPeriode: labelPeriode,
        fillTahunSelect: fillTahunSelect,
        fillPeriodeSelect: fillPeriodeSelect,
        periodeTerbuka: periodeTerbuka,
        bobotStatus: bobotStatus,
        fmt: fmt,
        round2: round2,
        readJSON: readJSON,
        writeJSON: writeJSON
    };
})(window);
