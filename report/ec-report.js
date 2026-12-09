// ec-report.js — definisi laporan, pembangun data, dan konfigurasi kolom (parameter)
(function (global) {
    "use strict";
    var E = global.EC, R = global.ROC;

    var TABS = {
        ringkasan: { judul: "Ringkasan per Unit", ic: "fa-building", desk: "Satu baris per unit kerja: skor, tingkat kepatuhan, progres, temuan, dan skor ROC gabungan." },
        detail: { judul: "Detail Sub Indikator", ic: "fa-list-ol", desk: "Satu baris per sub indikator per unit, lengkap dengan nilai, catatan, dan rekomendasi." },
        finding: { judul: "Temuan Audit", ic: "fa-list-check", desk: "Daftar temuan audit yang diinput Compliance beserta penalti skor." },
        rekom: { judul: "Rekomendasi & Tindak Lanjut", ic: "fa-paper-plane", desk: "Rekomendasi Compliance ke PIC maker dan status tindak lanjutnya." }
    };

    var FIELDS = {
        ringkasan: [
            ["unit", "Unit Kerja", 1], ["pic", "PIC Maker", 1], ["tahunPeriode", "Tahun - Periode", 1], ["status", "Status Penilaian", 1], ["progress", "Progress (%)", 1],
            ["skor", "Skor Regulasi", 1], ["kategori", "Tingkat Kepatuhan", 1], ["patuh", "Jumlah Patuh", 0], ["sebagian", "Jumlah Sebagian Patuh", 0], ["tidak", "Jumlah Tidak Patuh", 1],
            ["finding", "Temuan Terbuka", 1], ["skorFinding", "Skor Finding", 0], ["skorRoc", "Skor ROC Gabungan", 1], ["kategoriRoc", "Tingkat ROC (setelah knock-out)", 1], ["pemicu", "Pemicu Knock-out", 0],
            ["rekom", "Rekomendasi Dikirim", 0], ["tl", "Tindak Lanjut Selesai", 0], ["terakhir", "Terakhir Diperbarui", 0]
        ],
        detail: [
            ["unit", "Unit Kerja", 1], ["kodeInd", "Kode Indikator", 1], ["indikator", "Indikator", 1], ["kritis", "Indikator Kritis", 0], ["regulasi", "Regulasi", 0], ["nomor", "Nomor Regulasi", 0],
            ["kodeSub", "Kode Sub", 1], ["sub", "Sub Indikator", 1], ["nilai", "Penilaian", 1], ["skorSub", "Nilai Skor", 0], ["catatan", "Catatan Unit", 1], ["tglNilai", "Tanggal Dinilai", 0], ["rekomTeks", "Rekomendasi Compliance", 1], ["rekomStatus", "Status Rekomendasi", 1], ["tenggat", "Tenggat Tindak Lanjut", 0], ["tlTeks", "Tindak Lanjut PIC", 0]
        ],
        finding: [
            ["id", "ID", 1], ["judul", "Temuan", 1], ["sumberAudit", "Sumber Audit", 1], ["unit", "Unit Terkait", 1], ["indikator", "Indikator", 0], ["severity", "Severity", 1], ["dampak", "Penilaian", 1],
            ["tanggal", "Tanggal Temuan", 0], ["umur", "Umur (hari)", 1], ["due", "Jatuh Tempo", 1], ["status", "Status", 1], ["penalti", "Penalti Skor", 1], ["komentar", "Komentar", 0], ["evidence", "Evidence", 0]
        ],
        rekom: [
            ["id", "ID", 1], ["unit", "Unit Kerja", 1], ["pic", "PIC Penerima", 1], ["indikator", "Indikator", 0], ["sub", "Sub Indikator", 1], ["rekomendasi", "Rekomendasi", 1], ["dari", "Dari", 0], ["tgl", "Tanggal Kirim", 1], ["due", "Tenggat", 1], ["status", "Status", 1], ["tindakLanjut", "Tindak Lanjut", 1]
        ]
    };

    function cfg() {
        var c = E.rd(E.K.rpt, null);
        if (!c || !c.tabs) {
            c = { tabs: {} };
        }
        Object.keys(FIELDS).forEach(function (t) {
            if (!c.tabs[t]) c.tabs[t] = FIELDS[t].filter(function (f) { return f[2]; }).map(function (f) { return f[0]; });
        });
        return c;
    }
    function saveCfg(c) { E.wr(E.K.rpt, c); }
    function resetCfg() { E.wr(E.K.rpt, null); }

    function unitList(f) { return Array.isArray(f.unit) ? f.unit : [f.unit]; }

    // ----------------------------------------------------------- pembangun data
    function build(tab, flt) {
        flt = flt || {};
        var rows = [], rk = E.rekomList(), fnd = E.findings(), now = new Date(), cf = R.getConfig();
        function umur(f) { return Math.max(0, Math.floor((now - new Date(f.tanggal)) / 86400000)); }

        if (tab === "ringkasan") {
            E.assessments().forEach(function (a) {
                if (flt.unit && a.unit !== flt.unit) return;
                if (flt.tahun && a.tahun !== flt.tahun) return;
                if (flt.periode && a.periode !== flt.periode) return;
                var h = E.hitung(a);
                var fu = fnd.filter(function (f) { return unitList(f).indexOf(a.unit) > -1; }).map(function (f) { return Object.assign({}, f, { umurHari: umur(f) }); });
                var open = fu.filter(function (f) { return f.status !== "Closed"; });
                var sf = R.skorFinding(fu, cf);
                var roc = R.skorROC({ regulasi: h.skor, finding: fu.length ? sf.skor : 100, budaya: null }, cf);
                var kat = roc.skor === null ? null : R.kategori(roc.skor);
                var pemicu = [];
                h.perInd.forEach(function (p) { if (p.ind.kritis && p.skor !== null && p.skor <= cf.knockout.batasSkorIndikatorKritis) pemicu.push("Indikator kritis " + p.ind.kode + " ≤ " + cf.knockout.batasSkorIndikatorKritis); });
                open.forEach(function (f) { if (f.severity === "Critical" && f.umurHari > cf.knockout.slaHariCritical) pemicu.push("Temuan Critical " + f.id + " melewati SLA"); });
                var ko = kat ? R.terapkanKnockout(kat, pemicu, cf) : { kategori: null, pemicu: [] };
                var mine = rk.filter(function (x) { return x.unit === a.unit; });
                var tgls = Object.keys(a.nilai).map(function (k) { return a.nilai[k].ts; }).sort();
                var patuh = Object.keys(a.nilai).filter(function (k) { return a.nilai[k].v === "Patuh"; }).length;
                rows.push({
                    unit: a.unit, pic: a.pic, tahunPeriode: a.tahun + " - " + a.periode, status: a.status, progress: h.progress, skor: h.skor, kategori: h.kategori || "-",
                    patuh: patuh, sebagian: h.sebagian, tidak: h.tidak, finding: open.length, skorFinding: fu.length ? sf.skor : 100, skorRoc: roc.skor, kategoriRoc: ko.kategori || "-" ,
                    pemicu: pemicu.join("; ") || "-", rekom: mine.length, tl: mine.filter(function (x) { return x.status === "Selesai"; }).length, terakhir: tgls.length ? tgls[tgls.length - 1] : "-", _kat: kat
                });
            });
        } else if (tab === "detail") {
            E.assessments().forEach(function (a) {
                if (flt.unit && a.unit !== flt.unit) return;
                if (flt.tahun && a.tahun !== flt.tahun) return;
                if (flt.periode && a.periode !== flt.periode) return;
                E.CATALOG.forEach(function (i) {
                    i.subs.forEach(function (s) {
                        var it = a.nilai[s.kode]; if (!it) return;
                        var ni = E.nilaiInfo(it.v), r = null;
                        rk.forEach(function (x) { if (x.unit === a.unit && x.sub === s.kode) r = x; });
                        rows.push({ unit: a.unit, kodeInd: i.kode, indikator: i.nama, kritis: i.kritis ? "Ya" : "Tidak", regulasi: i.regulasi, nomor: i.nomor, kodeSub: s.kode, sub: s.nama, nilai: it.v, skorSub: ni && ni.v !== null ? ni.v : "-", catatan: it.catatan || "-", tglNilai: it.ts, rekomTeks: r ? r.rekomendasi : "-", rekomStatus: r ? r.status : (it.v === "Tidak Patuh" || it.v === "Sebagian Patuh" ? "Belum ada" : "-"), tenggat: r ? r.due : "-", tlTeks: r && r.tindakLanjut ? r.tindakLanjut : "-" });
                    });
                });
            });
        } else if (tab === "finding") {
            fnd.forEach(function (f) {
                if (flt.unit && unitList(f).indexOf(flt.unit) < 0) return;
                var g = Object.assign({}, f, { umurHari: umur(f) });
                rows.push({ id: f.id, judul: f.judul, sumberAudit: f.sumberAudit || "-", unit: unitList(f).join(", "), indikator: f.indikator || "-", severity: f.severity, dampak: f.dampak, tanggal: f.tanggal, umur: g.umurHari, due: f.due, status: f.status, penalti: f.status === "Closed" ? 0 : R.penaltiFinding(g, cf), komentar: f.komentar || "-", evidence: f.evidence || "-" });
            });
        } else if (tab === "rekom") {
            rk.forEach(function (x) {
                if (flt.unit && x.unit !== flt.unit) return;
                rows.push({ id: x.id, unit: x.unit, pic: x.pic, indikator: x.indikator, sub: x.sub, rekomendasi: x.rekomendasi, dari: x.dari, tgl: x.tgl, due: x.due, status: x.status, tindakLanjut: x.tindakLanjut || "-" });
            });
        }
        return rows;
    }

    // tampilan sel
    var DATEKEYS = { tglNilai: 1, tenggat: 1, tanggal: 1, due: 1, tgl: 1, terakhir: 1 };
    function disp(k, v) {
        if (v === null || v === undefined || v === "") return "-";
        if (DATEKEYS[k] && v !== "-") return E.fmtTgl(v);
        if ((k === "skor" || k === "skorFinding" || k === "skorRoc" || k === "penalti") && typeof v === "number") return R.fmt(v, 2);
        return String(v);
    }
    function badgeFor(k, v) {
        var m = { kategori: 1, kategoriRoc: 1 };
        if (m[k] && v !== "-") return '<span class="px-2 py-0.5 rounded-full border text-[10px] font-semibold whitespace-nowrap ' + R.kategoriBadgeClass(v) + '">' + E.esc(v) + "</span>";
        if (k === "nilai" || (k === "status" && ["Patuh", "Sebagian Patuh", "Tidak Patuh"].indexOf(v) > -1)) { var ni = E.nilaiInfo(v); return ni ? E.badge(v, ni.cls) : E.esc(v); }
        if (k === "status") { var c = { Open: "rose", "Menunggu Validasi": "amber", Closed: "emerald", Submitted: "emerald", Draft: "amber", Terkirim: "blue", Ditindaklanjuti: "sky", Selesai: "emerald" }[v]; return c ? E.badge(v, c) : E.esc(v); }
        if (k === "rekomStatus") { var c2 = { "Belum ada": "amber", Terkirim: "blue", Ditindaklanjuti: "sky", Selesai: "emerald" }[v]; return c2 ? E.badge(v, c2) : E.esc(v); }
        if (k === "severity") { var c3 = { Critical: "rose", High: "orange", Medium: "amber", Low: "sky" }[v]; return c3 ? E.badge(v, c3) : E.esc(v); }
        return E.esc(disp(k, v));
    }

    function csv(tab, rows, keys) {
        var def = FIELDS[tab].filter(function (f) { return keys.indexOf(f[0]) > -1; });
        var q = function (s) { s = String(s === null || s === undefined ? "" : s); return '"' + s.replace(/"/g, '""') + '"'; };
        var out = [def.map(function (f) { return q(f[1]); }).join(",")];
        rows.forEach(function (r) { out.push(def.map(function (f) { return q(disp(f[0], r[f[0]])); }).join(",")); });
        return "﻿" + out.join("\r\n");
    }

    global.ECReport = { TABS: TABS, FIELDS: FIELDS, cfg: cfg, saveCfg: saveCfg, resetCfg: resetCfg, build: build, disp: disp, badgeFor: badgeFor, csv: csv };
})(window);
