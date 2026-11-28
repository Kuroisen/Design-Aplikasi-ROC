// theme.js - Global Dark & Light Theme Manager for e-Compliance
// Versi: tema disimpan bersama "waktu perubahan"; nilai TERBARU selalu menang,
// dari sumber mana pun (URL, localStorage, sessionStorage, window.name).

(function () {
    const PRIMARY_KEY = 'ecompliance_theme';
    const TS_KEY = 'ecompliance_theme_ts';
    const THEME_KEYS = [
        'ecompliance_theme',
        'theme',
        'app_theme',
        'color-theme',
        'colorTheme',
        'selectedTheme'
    ];
    const NAME_STRIP_RE = /(?:ecompliance_theme|theme)=(?:light|dark)(?:@\d+)?;?/gi;
    const NAME_READ_RE = /(?:ecompliance_theme|theme)=(light|dark)(?:@(\d+))?/i;
    const DEFAULT_THEME = 'dark';
    let memoryTheme = null;
    let memoryTs = 0;

    function parseThemeValue(raw) {
        if (raw === null || raw === undefined) return null;

        if (typeof raw === 'object') {
            if (raw.theme) return parseThemeValue(raw.theme);
            if (raw.mode) return parseThemeValue(raw.mode);
            if (raw.value) return parseThemeValue(raw.value);
            return null;
        }

        const text = String(raw).trim().toLowerCase();
        if (!text) return null;

        if (text === 'light' || text === 'dark') {
            return text;
        }

        if (text.startsWith('{')) {
            try {
                return parseThemeValue(JSON.parse(text));
            } catch (e) {}
        }

        if (text.includes('light')) return 'light';
        if (text.includes('dark')) return 'dark';
        return null;
    }

    function toTs(v) {
        const n = Number(v);
        return isFinite(n) && n > 0 ? n : 0;
    }

    // Kumpulkan semua kandidat tema + waktunya, lalu ambil yang terbaru.
    function readEntry() {
        const candidates = [];

        // 1) Parameter URL: ?theme=light&tts=123
        try {
            const params = new URLSearchParams(window.location.search);
            const q = params.get('theme');
            if (q === 'light' || q === 'dark') {
                candidates.push({ theme: q, ts: toTs(params.get('tts')) });
            }
        } catch (e) {}

        // 2) localStorage
        try {
            let t = null;
            for (let i = 0; i < THEME_KEYS.length && !t; i++) {
                t = parseThemeValue(window.localStorage.getItem(THEME_KEYS[i]));
            }
            if (t) candidates.push({ theme: t, ts: toTs(window.localStorage.getItem(TS_KEY)) });
        } catch (e) {}

        // 3) sessionStorage
        try {
            let t = null;
            for (let i = 0; i < THEME_KEYS.length && !t; i++) {
                t = parseThemeValue(window.sessionStorage.getItem(THEME_KEYS[i]));
            }
            if (t) candidates.push({ theme: t, ts: toTs(window.sessionStorage.getItem(TS_KEY)) });
        } catch (e) {}

        // 4) window.name (ikut terbawa saat pindah halaman di tab yang sama)
        try {
            if (window.name) {
                const m = String(window.name).match(NAME_READ_RE);
                if (m && m[1]) {
                    candidates.push({ theme: m[1].toLowerCase(), ts: toTs(m[2]) });
                }
            }
        } catch (e) {}

        if (!candidates.length) return null;

        // Terbaru menang; jika waktunya sama, urutan kandidat di atas yang dipakai.
        let best = candidates[0];
        for (let i = 1; i < candidates.length; i++) {
            if (candidates[i].ts > best.ts) best = candidates[i];
        }
        return best;
    }

    function writeToStorage(theme, ts) {
        const normalized = theme === 'light' ? 'light' : 'dark';
        const stamp = ts || Date.now();
        memoryTheme = normalized;
        memoryTs = stamp;

        for (let i = 0; i < THEME_KEYS.length; i++) {
            try {
                window.localStorage.setItem(THEME_KEYS[i], normalized);
            } catch (e) {}
        }
        try {
            window.localStorage.setItem(TS_KEY, String(stamp));
        } catch (e) {}

        for (let i = 0; i < THEME_KEYS.length; i++) {
            try {
                window.sessionStorage.setItem(THEME_KEYS[i], normalized);
            } catch (e) {}
        }
        try {
            window.sessionStorage.setItem(TS_KEY, String(stamp));
        } catch (e) {}

        try {
            if (typeof window.name === 'string') {
                const rest = window.name.replace(NAME_STRIP_RE, '').replace(/^;+|;+$/g, '');
                const entry = PRIMARY_KEY + '=' + normalized + '@' + stamp;
                window.name = rest ? rest + ';' + entry : entry;
            }
        } catch (e) {}
    }

    function getSavedTheme() {
        const entry = readEntry();
        if (entry) {
            // Samakan semua penyimpanan di halaman ini dengan nilai terbaru,
            // supaya script lain yang membaca localStorage langsung tidak
            // menimpa dengan nilai lama.
            let needSync = true;
            try {
                needSync = window.localStorage.getItem(PRIMARY_KEY) !== entry.theme ||
                    toTs(window.localStorage.getItem(TS_KEY)) !== entry.ts;
            } catch (e) {}
            if (needSync) writeToStorage(entry.theme, entry.ts);
            memoryTheme = entry.theme;
            memoryTs = entry.ts;
            return entry.theme;
        }
        if (memoryTheme === 'light' || memoryTheme === 'dark') {
            return memoryTheme;
        }
        return DEFAULT_THEME;
    }

    function syncThemeControls(theme) {
        const normalized = theme === 'light' ? 'light' : 'dark';
        const isDark = normalized === 'dark';

        document.querySelectorAll('[data-theme-icon]').forEach((icon) => {
            icon.classList.remove('fa-moon', 'fa-sun');
            icon.classList.add(isDark ? 'fa-moon' : 'fa-sun');
        });

        document.querySelectorAll('[data-theme-label]').forEach((label) => {
            label.textContent = isDark ? 'Dark Mode' : 'Light Mode';
        });

        document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
            btn.setAttribute('aria-pressed', String(!isDark));
            btn.setAttribute('data-active-theme', normalized);
            btn.setAttribute(
                'title',
                isDark ? 'Ubah ke Light Mode' : 'Ubah ke Dark Mode'
            );
        });
    }

    function applyTheme(theme, options = {}) {
        const normalized = theme === 'light' ? 'light' : 'dark';
        const isDark = normalized === 'dark';
        const root = document.documentElement;

        if (isDark) {
            root.classList.remove('light');
            root.classList.add('dark');
        } else {
            root.classList.remove('dark');
            root.classList.add('light');
        }
        root.setAttribute('data-theme', normalized);

        if (document.body) {
            if (isDark) {
                document.body.classList.remove('light');
                document.body.classList.add('dark');
            } else {
                document.body.classList.remove('dark');
                document.body.classList.add('light');
            }
            document.body.setAttribute('data-theme', normalized);
        }

        if (options.persist === true) {
            writeToStorage(normalized); // waktu baru = Date.now()
        } else {
            memoryTheme = normalized;
        }

        syncThemeControls(normalized);

        if (options.emitEvent !== false) {
            try {
                window.dispatchEvent(
                    new CustomEvent('themechange', {
                        detail: { theme: normalized, isDark }
                    })
                );
            } catch (e) {}
        }

        return normalized;
    }

    function toggleTheme() {
        const root = document.documentElement;
        const currentTheme = root.classList.contains('dark')
            ? 'dark'
            : root.classList.contains('light')
            ? 'light'
            : getSavedTheme();
        const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
        return applyTheme(nextTheme, { persist: true, emitEvent: true });
    }

    applyTheme(getSavedTheme(), { persist: false, emitEvent: false });

    document.addEventListener('DOMContentLoaded', function () {
        applyTheme(getSavedTheme(), { persist: false, emitEvent: true });
    });

    window.addEventListener('pageshow', function () {
        applyTheme(getSavedTheme(), { persist: false, emitEvent: false });
    });

    window.addEventListener('focus', function () {
        applyTheme(getSavedTheme(), { persist: false, emitEvent: false });
    });

    window.addEventListener('storage', function (event) {
        const parsed = parseThemeValue(event.newValue);
        if (parsed && event.key && THEME_KEYS.indexOf(event.key) !== -1) {
            memoryTheme = parsed;
            applyTheme(parsed, { persist: false, emitEvent: true });
        }
    });

    document.addEventListener('click', function (event) {
        const toggleBtn = event.target.closest('[data-theme-toggle]');
        if (!toggleBtn) return;

        if (toggleBtn.hasAttribute('onclick')) {
            return;
        }

        event.preventDefault();
        toggleTheme();
    });

    // Bawa tema ke halaman lain lewat parameter URL (?theme=...&tts=...)
    // untuk link biasa, termasuk yang dibuka di tab baru.
    document.addEventListener('click', function (event) {
        const a = event.target.closest('a[href]');
        if (!a) return;
        const href = a.getAttribute('href');
        if (!href || /^(#|javascript:|mailto:|tel:)/i.test(href)) return;
        try {
            const url = new URL(href, window.location.href);
            if (url.origin !== window.location.origin && window.location.protocol !== 'file:') return;
            url.searchParams.set('theme', getSavedTheme());
            url.searchParams.set('tts', String(memoryTs || 0));
            a.href = url.href;
        } catch (err) {}
    }, true);

    window.getSavedTheme = getSavedTheme;
    window.applyTheme = applyTheme;
    window.toggleTheme = toggleTheme;
    window.syncThemeControls = syncThemeControls;
})();