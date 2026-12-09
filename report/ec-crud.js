// ec-crud.js — mesin CRUD generik untuk halaman parameter (tabel + modal form)
// Pemakaian: ECCrud.mount({ el:'#x', judul, getData(), setData(arr), prefix:'SL', fields:[{k,label,type,opsi,wajib,list,hint}], urut:true })
(function (global) {
    "use strict";
    var E = global.EC;
    var inp = "w-full bg-white dark:bg-[#131a29] border border-slate-300 dark:border-slate-700/70 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-slate-200 focus:outline-none focus:border-blue-500 transition";

    function cell(f, v) {
        if (f.type === "checkbox") return v === false ? E.badge("Nonaktif", "slate") : E.badge("Aktif", "emerald");
        if (f.type === "image") return v ? '<img src="' + E.esc(v) + '" class="h-9 w-14 object-cover rounded border border-slate-200 dark:border-slate-700">' : '<span class="text-slate-400">-</span>';
        if (f.type === "date") return E.fmtTgl(v);
        if (f.badge) return v ? E.badge(v, "blue") : "-";
        var s = String(v === undefined || v === null || v === "" ? "-" : v);
        return E.esc(s.length > 90 ? s.slice(0, 90) + "…" : s);
    }

    function mount(cfg) {
        var root = typeof cfg.el === "string" ? document.querySelector(cfg.el) : cfg.el;
        var editing = null;
        var uid = "c" + Math.random().toString(36).slice(2, 7);

        function data() { return cfg.getData() || []; }

        function draw() {
            var list = data().slice();
            if (cfg.urut) list.sort(function (a, b) { return (a.urut || 99) - (b.urut || 99); });
            var cols = cfg.fields.filter(function (f) { return f.list; });
            root.innerHTML =
                '<div class="bg-white dark:bg-[#0b0f19] border border-slate-200 dark:border-slate-800/90 rounded-xl shadow-md dark:shadow-xl overflow-hidden">' +
                '<div class="px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 dark:border-slate-800"><div><h3 class="text-sm font-bold text-slate-900 dark:text-white">' + E.esc(cfg.judul) + '</h3><p class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">' + E.esc(cfg.deskripsi || "") + '</p></div>' +
                '<button type="button" data-add class="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold shadow-lg shadow-blue-600/20 inline-flex items-center space-x-2 w-fit cursor-pointer"><i class="fa-solid fa-plus text-[11px]"></i><span>Tambah</span></button></div>' +
                '<div class="overflow-x-auto"><table class="w-full text-left text-xs"><thead class="bg-slate-50 dark:bg-[#131a29] text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400"><tr>' +
                cols.map(function (f) { return '<th class="px-4 py-3">' + E.esc(f.label) + "</th>"; }).join("") + '<th class="px-4 py-3 text-right">Aksi</th></tr></thead><tbody class="divide-y divide-slate-100 dark:divide-slate-800/70 text-slate-700 dark:text-slate-300">' +
                (list.map(function (it) {
                    return '<tr class="hover:bg-slate-50 dark:hover:bg-slate-800/30">' + cols.map(function (f) { return '<td class="px-4 py-3 align-top">' + cell(f, it[f.k]) + "</td>"; }).join("") +
                        '<td class="px-4 py-3 text-right whitespace-nowrap"><button type="button" data-edit="' + it.id + '" class="text-blue-600 dark:text-blue-400 hover:underline mr-3 cursor-pointer">Ubah</button><button type="button" data-del="' + it.id + '" class="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer">Hapus</button></td></tr>';
                }).join("") || '<tr><td colspan="' + (cols.length + 1) + '" class="px-4 py-8 text-center text-slate-500 italic">Belum ada data.</td></tr>') +
                "</tbody></table></div></div>" +
                '<div data-modal class="hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"><div class="bg-white dark:bg-[#0b0f19] border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl"><form data-form class="p-6 space-y-4 text-xs"></form></div></div>';

            root.querySelector("[data-add]").onclick = function () { open(null); };
            Array.prototype.forEach.call(root.querySelectorAll("[data-edit]"), function (b) { b.onclick = function () { open(b.getAttribute("data-edit")); }; });
            Array.prototype.forEach.call(root.querySelectorAll("[data-del]"), function (b) {
                b.onclick = function () {
                    if (!confirm("Hapus data ini?")) return;
                    cfg.setData(data().filter(function (x) { return x.id !== b.getAttribute("data-del"); })); draw();
                };
            });
        }

        function field(f, v) {
            var id = uid + "_" + f.k, lab = '<label for="' + id + '" class="block font-semibold text-slate-700 dark:text-slate-300 mb-1">' + E.esc(f.label) + (f.wajib ? ' <span class="text-rose-500">*</span>' : "") + "</label>";
            var h = f.hint ? '<p class="text-[11px] text-slate-500 mt-1">' + E.esc(f.hint) + "</p>" : "";
            var val = v === undefined || v === null ? (f.def !== undefined ? f.def : "") : v;
            if (f.type === "textarea") return "<div>" + lab + '<textarea id="' + id + '" rows="' + (f.rows || 3) + '" class="' + inp + '">' + E.esc(val) + "</textarea>" + h + "</div>";
            if (f.type === "select") return "<div>" + lab + '<select id="' + id + '" class="' + inp + '">' + f.opsi.map(function (o) { var ov = typeof o === "object" ? o.v : o, ol = typeof o === "object" ? o.l : o; return '<option value="' + E.esc(ov) + '"' + (String(ov) === String(val) ? " selected" : "") + ">" + E.esc(ol) + "</option>"; }).join("") + "</select>" + h + "</div>";
            if (f.type === "checkbox") return '<label class="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 pt-5"><input type="checkbox" id="' + id + '" class="w-4 h-4" ' + (val === false ? "" : "checked") + "> " + E.esc(f.label) + "</label>";
            if (f.type === "image") return "<div>" + lab + '<input type="file" accept="image/*" id="' + id + '_f" class="' + inp + '"><input type="text" id="' + id + '" placeholder="atau tempel URL gambar" value="' + E.esc(String(val).indexOf("data:") === 0 ? "" : val) + '" class="' + inp + ' mt-2"><input type="hidden" id="' + id + '_d" value="' + E.esc(String(val).indexOf("data:") === 0 ? val : "") + '">' + (h || '<p class="text-[11px] text-slate-500 mt-1">Opsional. Jika kosong, dipakai latar gradasi sesuai tema.</p>') + "</div>";
            return "<div>" + lab + '<input type="' + (f.type || "text") + '" id="' + id + '" value="' + E.esc(val) + '" class="' + inp + '">' + h + "</div>";
        }

        function open(id) {
            var it = id ? data().filter(function (x) { return x.id === id; })[0] : null;
            editing = it;
            var form = root.querySelector("[data-form]");
            form.innerHTML = '<div class="flex items-center justify-between"><h3 class="text-base font-bold text-slate-900 dark:text-white">' + (it ? "Ubah" : "Tambah") + " " + E.esc(cfg.nama || cfg.judul) + '</h3><button type="button" data-x class="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"><i class="fa-solid fa-xmark"></i></button></div>' +
                '<div class="grid grid-cols-1 md:grid-cols-2 gap-4">' + cfg.fields.map(function (f) { return '<div class="' + (f.full === false ? "" : (f.type === "textarea" || f.type === "image" ? "md:col-span-2" : "")) + '">' + field(f, it ? it[f.k] : undefined) + "</div>"; }).join("") + "</div>" +
                '<div class="flex justify-end gap-3 pt-2"><button type="button" data-x class="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg font-medium cursor-pointer">Batal</button><button type="submit" class="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-semibold shadow-lg shadow-blue-600/20 cursor-pointer">Simpan</button></div>';
            var modal = root.querySelector("[data-modal]");
            modal.classList.remove("hidden");
            Array.prototype.forEach.call(form.querySelectorAll("[data-x]"), function (b) { b.onclick = function () { modal.classList.add("hidden"); }; });
            cfg.fields.forEach(function (f) {
                if (f.type !== "image") return;
                var fi = document.getElementById(uid + "_" + f.k + "_f");
                fi.onchange = function () {
                    var file = fi.files[0]; if (!file) return;
                    var rd = new FileReader();
                    rd.onload = function () { document.getElementById(uid + "_" + f.k + "_d").value = rd.result; document.getElementById(uid + "_" + f.k).value = ""; };
                    rd.readAsDataURL(file);
                };
            });
            form.onsubmit = function (ev) {
                ev.preventDefault();
                var obj = it ? Object.assign({}, it) : { id: E.uid(cfg.prefix || "ID") };
                var ok = true;
                cfg.fields.forEach(function (f) {
                    var el = document.getElementById(uid + "_" + f.k), v;
                    if (f.type === "checkbox") v = el.checked;
                    else if (f.type === "image") v = document.getElementById(uid + "_" + f.k + "_d").value || el.value.trim();
                    else if (f.type === "number") v = el.value === "" ? "" : Number(el.value);
                    else v = el.value.trim();
                    if (f.wajib && (v === "" || v === undefined)) { ok = false; el.classList.add("border-rose-500"); }
                    obj[f.k] = v;
                });
                if (!ok) { alert("Lengkapi kolom bertanda *."); return; }
                var list = data();
                if (it) list = list.map(function (x) { return x.id === it.id ? obj : x; }); else { if (cfg.urut && !obj.urut) obj.urut = list.length + 1; list.push(obj); }
                cfg.setData(list);
                modal.classList.add("hidden");
                draw();
            };
        }
        draw();
    }

    global.ECCrud = { mount: mount };
})(window);
