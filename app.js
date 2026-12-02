// Theme chosen in Impostazioni: "light", "dark" or "" (follow Windows).
window.plSetTheme = (t) => { if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; };
// Menus ("⋯", "Apri con"): close when clicking outside or after choosing an item.
document.addEventListener('click', e => {
    document.querySelectorAll('details.menu[open]').forEach(menu => {
        if (!menu.contains(e.target) || e.target.closest('.menu-item')) menu.removeAttribute('open');
    });
});
document.addEventListener('keydown', e => {
    if (e.key === 'Escape') document.querySelectorAll('details.menu[open]').forEach(m => m.removeAttribute('open'));
    // Ctrl+K: jump to the search box from anywhere.
    if (e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'k') {
        const box = document.querySelector('.topbar input[type=search]');
        if (box) { e.preventDefault(); box.focus(); box.select(); }
    }
});

// Drag & drop from Explorer: only inside the ProjectLinks window (WebView2), which can read the real paths.
// The files are handed to the app as references: they are never moved or copied.
(function () {
    const webview = window.chrome && window.chrome.webview;
    if (!webview || !webview.postMessageWithAdditionalObjects) return;

    let depth = 0;
    let overlay = null;

    const pageProject = () => {
        const m = location.pathname.match(/^\/progetto\/(\d+)\/?$/);
        return m ? Number(m[1]) : null;
    };
    // On the home page a file can be dropped straight onto a project tile.
    const tileAt = e => e.target instanceof Element ? e.target.closest('[data-drop-project]') : null;
    const hasFiles = e => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
    let current = null;

    function show(e) {
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.className = 'drop-overlay';
            document.body.appendChild(overlay);
        }
        const tile = tileAt(e);
        if (tile !== current) {
            if (current) current.classList.remove('drop-target');
            if (tile) tile.classList.add('drop-target');
            current = tile;
        }
        const tiles = document.querySelector('[data-drop-project]') !== null;
        overlay.classList.toggle('slim', tiles); // keep the tiles visible under the message
        overlay.textContent = tile ? `Rilascia per collegare a «${tile.dataset.dropName}» (i file restano dove sono)`
            : pageProject() ? 'Rilascia per collegare a questo progetto (i file restano dove sono)'
            : tiles ? 'Rilascia su una scheda per collegarli a quel progetto, oppure qui per scegliere dopo'
            : 'Rilascia per scegliere a quale progetto collegarli';
        overlay.style.display = 'flex';
    }
    function hide() {
        if (overlay) overlay.style.display = 'none';
        if (current) current.classList.remove('drop-target');
        current = null;
    }

    window.addEventListener('dragenter', e => { if (!hasFiles(e)) return; depth++; show(e); e.preventDefault(); });
    window.addEventListener('dragover', e => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'link'; show(e); });
    window.addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; hide(); } });
    window.addEventListener('drop', e => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        const tile = tileAt(e);
        const projectId = tile ? Number(tile.dataset.dropProject) : pageProject();
        depth = 0;
        hide();
        webview.postMessageWithAdditionalObjects(JSON.stringify({ type: 'drop', projectId }), e.dataTransfer.files);
    });
})();

// Sidebar: drag its edge to resize, the button to make it compact. Remembered by this window (per-viewer convenience).
(function () {
    const root = document.documentElement;
    const MIN = 200, MAX = 480, DEFAULT = 272;
    const save = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { } };
    const setWidth = w => {
        w = Math.round(Math.min(MAX, Math.max(MIN, w)));
        root.style.setProperty('--side-w', w + 'px');
        save('pl.sideW', w);
    };
    const current = () => document.querySelector('.side')?.getBoundingClientRect().width || DEFAULT;

    document.addEventListener('click', e => {
        if (!e.target.closest('[data-side-toggle]')) return;
        const compact = root.classList.toggle('side-compact');
        save('pl.sideCompact', compact ? '1' : null);
    });
    document.addEventListener('dblclick', e => {
        if (!e.target.closest('.side-resizer')) return;
        root.style.removeProperty('--side-w');
        save('pl.sideW', null);
    });
    document.addEventListener('pointerdown', e => {
        const handle = e.target.closest('.side-resizer');
        if (!handle || e.button !== 0) return;
        e.preventDefault();
        handle.setPointerCapture(e.pointerId);
        root.classList.add('side-resizing');
        const move = ev => setWidth(ev.clientX);
        const up = () => {
            root.classList.remove('side-resizing');
            handle.removeEventListener('pointermove', move);
            handle.removeEventListener('pointerup', up);
            handle.removeEventListener('pointercancel', up);
        };
        handle.addEventListener('pointermove', move);
        handle.addEventListener('pointerup', up);
        handle.addEventListener('pointercancel', up);
    });
    document.addEventListener('keydown', e => {
        if (!e.target.closest || !e.target.closest('.side-resizer')) return;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            setWidth(current() + (e.key === 'ArrowRight' ? 16 : -16));
        }
    });
})();

// Right mouse button: the menu of the item under the pointer (its "⋯" menu, or a menu kept for the right click),
// opened where the pointer is. Text fields and selected text keep the normal menu, for copy and paste.
(function () {
    const hosts = '[data-ctx], .item, .tile, tr';
    const closeAll = except => document.querySelectorAll('details.menu[open]').forEach(m => { if (m !== except) m.removeAttribute('open'); });

    function ownMenu(host) {
        // The host's own menu, not one belonging to a nested item (a folder's content shown inside a row).
        return Array.from(host.querySelectorAll('details.menu')).find(m => m.closest(hosts) === host) || null;
    }

    document.addEventListener('contextmenu', e => {
        const t = e.target instanceof Element ? e.target : null;
        if (!t) return;
        if (t.closest('input, textarea, select, [contenteditable=true]') || String(window.getSelection() || '').length > 0) return;
        e.preventDefault(); // the browser's own menu (back, reload, inspect) means nothing here
        let host = t.closest(hosts), menu = null;
        while (host && !(menu = ownMenu(host))) host = host.parentElement ? host.parentElement.closest(hosts) : null;
        closeAll(menu);
        if (!menu) return;
        const list = menu.querySelector('.menu-list');
        menu.setAttribute('open', '');
        list.classList.add('at-pointer');
        list.style.left = '0px';
        list.style.top = '0px';
        const r = list.getBoundingClientRect();
        const x = Math.min(e.clientX, window.innerWidth - r.width - 8);
        const y = e.clientY + r.height > window.innerHeight - 8 ? Math.max(8, e.clientY - r.height) : e.clientY;
        list.style.left = Math.max(8, x) + 'px';
        list.style.top = y + 'px';
        const first = list.querySelector('.menu-item');
        if (first) first.focus({ preventScroll: true });
    });

    // A menu opened at the pointer goes back to its normal place when it closes.
    document.addEventListener('toggle', e => {
        const m = e.target;
        if (!(m instanceof HTMLDetailsElement) || !m.classList.contains('menu') || m.open) return;
        const list = m.querySelector('.menu-list.at-pointer');
        if (list) { list.classList.remove('at-pointer'); list.style.left = list.style.top = ''; }
    }, true);

    // Arrow keys move inside an open menu.
    document.addEventListener('keydown', e => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        const open = document.querySelector('details.menu[open] .menu-list');
        if (!open) return;
        const items = Array.from(open.querySelectorAll('.menu-item'));
        if (items.length === 0) return;
        e.preventDefault();
        const i = items.indexOf(document.activeElement);
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    });
})();

// "Copia il percorso" in the menus: straight to the clipboard, with a short confirmation on the item.
document.addEventListener('click', e => {
    const item = e.target instanceof Element ? e.target.closest('[data-copy]') : null;
    if (!item || !navigator.clipboard) return;
    navigator.clipboard.writeText(item.dataset.copy).then(() => {
        const toast = document.createElement('div');
        toast.className = 'copy-toast';
        toast.textContent = item.dataset.copyLabel || 'Percorso copiato';
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 1600);
    });
});
