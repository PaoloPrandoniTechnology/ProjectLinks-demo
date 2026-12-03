// Window layout (ADR 0026): the projects panel (left), the Oggi panel (right) and the status bar (bottom).
// Each panel is pinned (docked, pushes the page) or floating (shown on demand over the page, closes by itself),
// and a pinned panel can be hidden. Loaded in <head>, before the first paint, so the layout does not jump.
// Remembered by this window in localStorage, like the panel widths.
(function () {
    const root = document.documentElement;
    const read = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v === '1'; } catch { return d; } };
    const save = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { } };
    const NARROW = 1100; // below this width the side panels always float, so the page keeps its room
    const names = { left: 'Progetti', right: 'Oggi', bottom: 'Barra di stato' };
    const state = {};
    for (const p of Object.keys(names)) state[p] = { pin: read('pl.' + p + 'Pin', true), on: read('pl.' + p + 'On', true), open: false };

    try {
        for (const [p, v] of [['left', 'pl.sideW'], ['right', 'pl.rightW']]) {
            const w = localStorage.getItem(v);
            if (w) root.style.setProperty(p === 'left' ? '--side-w' : '--right-w', w + 'px');
        }
    } catch { }

    const narrow = () => window.innerWidth < NARROW;
    const docked = p => state[p].pin && state[p].on && (p === 'bottom' || !narrow());

    function apply() {
        for (const p of Object.keys(names)) {
            const s = state[p], dock = docked(p);
            root.classList.toggle(p + '-dock', dock);
            // The status bar, when not pinned, waits as a thin strip at the bottom and shows on hover.
            root.classList.toggle(p + '-float', !dock && (p === 'bottom' ? !s.pin : s.open));
            root.classList.toggle(p + '-pin', s.pin);
        }
        // The buttons show the state through these classes in CSS: Blazor redraws them, so no attribute is set here.
    }

    const remember = p => { save('pl.' + p + 'Pin', state[p].pin ? '1' : '0'); save('pl.' + p + 'On', state[p].on ? '1' : '0'); };

    /// Shows or hides a panel: a docked one stays hidden until shown again, a floating one only for now.
    function toggle(p) {
        const s = state[p];
        if (s.pin && (p === 'bottom' || !narrow())) { s.on = !s.on; s.open = false; remember(p); }
        else if (p === 'bottom') { s.pin = true; s.on = true; remember(p); }
        else s.open = !s.open;
        apply();
    }
    function close(p) {
        const s = state[p];
        if (docked(p)) { s.on = false; remember(p); }
        s.open = false;
        apply();
    }
    function pin(p) {
        const s = state[p];
        s.pin = !s.pin;
        if (s.pin) { s.on = true; s.open = false; } else s.open = p !== 'bottom';
        remember(p);
        apply();
    }
    function focusNote() {
        if (!docked('right')) { state.right.open = true; if (state.right.pin && !narrow()) { state.right.on = true; remember('right'); } }
        apply();
        setTimeout(() => document.querySelector('.quick-note input, .quick-note textarea')?.focus(), 30);
    }
    window.plLayout = { toggle, close, pin, apply, focusNote, state };
    apply();

    window.addEventListener('resize', apply);
    document.addEventListener('click', e => {
        const t = e.target instanceof Element ? e.target : null;
        if (!t) return;
        const tog = t.closest('[data-panel-toggle]');
        if (tog) { toggle(tog.dataset.panelToggle); return; }
        const pn = t.closest('[data-panel-pin]');
        if (pn) { pin(pn.dataset.panelPin); return; }
        const cl = t.closest('[data-panel-close]');
        if (cl) { close(cl.dataset.panelClose); return; }
        // "Nota nel diario": the quick note of the Oggi panel, shown if needed.
        if (t.closest('[data-focus-note]')) { focusNote(); return; }
        // A floating panel closes when clicking outside it, or on a link inside it (the page changes).
        for (const p of ['left', 'right']) {
            if (!state[p].open || docked(p)) continue;
            const panel = document.querySelector('.panel-' + p);
            if (!panel || !panel.contains(t) || (t.closest('a[href]') && !t.closest('details.menu'))) { state[p].open = false; apply(); }
        }
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
            let closed = false;
            for (const p of ['left', 'right']) if (state[p].open && !docked(p)) { state[p].open = false; closed = true; }
            if (closed) apply();
            return;
        }
        if (!e.ctrlKey || e.shiftKey) return;
        const k = e.key.toLowerCase();
        if (k === 'b') { e.preventDefault(); toggle(e.altKey ? 'right' : 'left'); }
        else if (k === 'j' && !e.altKey) { e.preventDefault(); toggle('bottom'); }
    });

    // Panel edges: drag to resize, double click for the normal width, arrows when focused.
    const LIMITS = { left: [200, 480, '--side-w', 'pl.sideW'], right: [260, 520, '--right-w', 'pl.rightW'] };
    const setWidth = (p, w) => {
        const [min, max, v, key] = LIMITS[p];
        w = Math.round(Math.min(max, Math.max(min, w)));
        root.style.setProperty(v, w + 'px');
        save(key, w);
    };
    const width = p => document.querySelector('.panel-' + p)?.getBoundingClientRect().width || 280;
    document.addEventListener('dblclick', e => {
        const h = e.target instanceof Element ? e.target.closest('[data-resize]') : null;
        if (!h) return;
        const [, , v, key] = LIMITS[h.dataset.resize];
        root.style.removeProperty(v);
        save(key, null);
    });
    document.addEventListener('pointerdown', e => {
        const h = e.target instanceof Element ? e.target.closest('[data-resize]') : null;
        if (!h || e.button !== 0) return;
        e.preventDefault();
        const p = h.dataset.resize;
        const panel = document.querySelector('.panel-' + p);
        h.setPointerCapture(e.pointerId);
        root.classList.add('resizing');
        const move = ev => {
            const r = panel.getBoundingClientRect();
            setWidth(p, p === 'left' ? ev.clientX - r.left : r.right - ev.clientX);
        };
        const up = () => {
            root.classList.remove('resizing');
            h.removeEventListener('pointermove', move);
            h.removeEventListener('pointerup', up);
            h.removeEventListener('pointercancel', up);
        };
        h.addEventListener('pointermove', move);
        h.addEventListener('pointerup', up);
        h.addEventListener('pointercancel', up);
    });
    document.addEventListener('keydown', e => {
        const h = e.target instanceof Element ? e.target.closest('[data-resize]') : null;
        if (!h || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
        e.preventDefault();
        const p = h.dataset.resize, grow = (e.key === 'ArrowRight') === (p === 'left');
        setWidth(p, width(p) + (grow ? 16 : -16));
    });
})();
