// Browser demo of ProjectLinks: profile choice, messages, and the small file browser that stands in for
// Explorer, the Windows pickers and the programs that open files. The app itself is the real one (Blazor WebAssembly).
window.demo = (() => {
    const ASM = 'ProjectLinks.Demo';
    let profile = null;
    const $ = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
    const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const list = (path) => DotNet.invokeMethod(ASM, 'List', path);
    const name = (p) => p.split('/').filter(Boolean).pop() || p;
    const parent = (p) => p.split('/').filter(Boolean).slice(0, -1).join('/');
    const icon = (folder) => folder
        ? '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M1.5 3.5h4l1.5 1.5h7.5v8h-13z" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>'
        : '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3.5 1.5h6l3 3v10h-9z M9.5 1.5v3h3" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';
    const size = (b) => b < 1024 ? `${b} byte` : b < 1048576 ? `${(b / 1024).toFixed(1).replace('.', ',')} KB` : `${(b / 1048576).toFixed(1).replace('.', ',')} MB`;

    // ---- start: choose a profile, then start Blazor ------------------------------------------------------------
    const start = (p) => {
        profile = p;
        document.querySelectorAll('.demo-profile').forEach(b => b.disabled = true);
        document.getElementById('demo-loading').hidden = false;
        Blazor.start();
    };
    document.addEventListener('click', e => {
        const b = e.target.closest('.demo-profile');
        if (b) start(b.dataset.profile);
    });
    const fromUrl = new URLSearchParams(location.search).get('profilo');
    if (fromUrl === 'tecnico' || fromUrl === 'consulente') addEventListener('DOMContentLoaded', () => start(fromUrl));

    // ---- messages ----------------------------------------------------------------------------------------------
    let timer;
    const toast = (html) => {
        let el = document.querySelector('.demo-toast');
        if (!el) {
            el = $('<div class="demo-toast" role="status"><div class="demo-toast-text"></div><button class="demo-x" aria-label="Chiudi">×</button></div>');
            el.querySelector('button').onclick = () => el.classList.remove('show');
            document.body.appendChild(el);
        }
        el.querySelector('.demo-toast-text').innerHTML = html;
        el.classList.add('show');
        clearTimeout(timer);
        timer = setTimeout(() => el.classList.remove('show'), 7000);
    };

    // A small chip in the top bar: which profile, and the way back to the choice. It never covers the page.
    const chip = () => {
        const bar = document.querySelector('.topbar');
        if (!bar || bar.querySelector('.demo-chip')) return;
        const label = profile === 'consulente' ? 'consulente ISO e formazione' : 'tecnico di automazione';
        const c = $(`<a class="demo-chip" href="./" title="Torna alla scelta del profilo: i dati della demo ricominciano da capo">Demo: ${label} <span>cambia</span></a>`);
        c.onclick = (e) => { e.preventDefault(); if (confirm('Tornare alla scelta del profilo? Le modifiche fatte nella demo si perdono.')) location.href = document.baseURI; };
        bar.appendChild(c);
    };

    // ---- file viewer: what "Apri" does with the program associated in Windows -----------------------------------
    const MIME = { pdf: 'application/pdf', txt: 'text/plain', csv: 'text/plain', st: 'text/plain', c: 'text/plain', h: 'text/plain', cpp: 'text/plain',
        cs: 'text/plain', ini: 'text/plain', sln: 'text/plain', ics: 'text/plain', 'code-workspace': 'text/plain', json: 'text/plain', md: 'text/plain' };
    const openFile = (path) => {
        let bytes = DotNet.invokeMethod(ASM, 'Read', path);
        if (!bytes) { toast(`Il file non esiste più: ${esc(path)}`); return; }
        if (typeof bytes === 'string') bytes = Uint8Array.from(atob(bytes), c => c.charCodeAt(0));
        const ext = (path.split('.').pop() || '').toLowerCase();
        const type = MIME[ext] || 'application/octet-stream';
        const url = URL.createObjectURL(new Blob([bytes], { type }));
        const viewer = type === 'application/pdf' ? `<iframe src="${url}" title="${esc(name(path))}"></iframe>`
            : type === 'text/plain' ? `<pre>${esc(new TextDecoder().decode(bytes))}</pre>`
            : `<div class="demo-nopreview"><p>Sul PC questo file si apre con il suo programma (${ext === 'docx' ? 'Word' : ext === 'zip' ? 'Esplora file' : 'il programma associato'}).</p><p>Nella demo puoi scaricarlo e aprirlo tu: è un file finto, creato adesso nel browser.</p></div>`;
        dialog(`<div class="demo-win demo-viewer" role="dialog" aria-modal="true" aria-label="${esc(name(path))}">
            <div class="demo-win-head">${icon(false)}<b>${esc(name(path))}</b><span class="demo-path">${esc(path)}</span>
              <a class="btn small" href="${url}" download="${esc(name(path))}">Scarica</a><button class="demo-x" data-close aria-label="Chiudi">×</button></div>
            <div class="demo-viewer-body">${viewer}</div></div>`, () => URL.revokeObjectURL(url));
    };

    // ---- the file browser: Explorer and the Windows pickers -------------------------------------------------------
    let layer = null;
    const dialog = (html, onClose) => {
        close();
        layer = $(`<div class="demo-layer">${html}</div>`);
        layer._onClose = onClose;
        layer.addEventListener('click', e => { if (e.target === layer || e.target.closest('[data-close]')) close(); });
        document.body.appendChild(layer);
        layer.querySelector('button, a, input')?.focus();
        return layer;
    };
    const close = (result) => {
        if (!layer) return;
        const l = layer; layer = null;
        l.remove();
        l._onClose?.(result);
    };
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && layer) { e.stopPropagation(); close(); } }, true);

    // mode: explorer | files | folder | save
    const browser = (mode, title, startPath, selected, defaultName) => new Promise(resolve => {
        let path = startPath || '';
        let done = false;
        const picked = new Set();
        const finish = (r) => { done = true; resolve(r); close(r); };
        const win = dialog(`<div class="demo-win" role="dialog" aria-modal="true" aria-label="${esc(title)}">
            <div class="demo-win-head">${icon(true)}<b>${esc(title)}</b><button class="demo-x" data-close aria-label="Chiudi">×</button></div>
            <nav class="demo-crumbs"></nav><ul class="demo-list" role="listbox"></ul>
            <div class="demo-win-foot"></div></div>`, () => { if (!done) resolve(null); });
        const crumbs = win.querySelector('.demo-crumbs'), ul = win.querySelector('.demo-list'), foot = win.querySelector('.demo-win-foot');
        const draw = () => {
            const parts = path.split('/').filter(Boolean);
            crumbs.innerHTML = `<button data-go="">Questo PC</button>` + parts.map((p, i) => `<span>›</span><button data-go="/${esc(parts.slice(0, i + 1).join('/'))}">${esc(p)}</button>`).join('');
            const items = list(path);
            ul.innerHTML = (path ? `<li><button class="demo-row" data-go="${parent(path) ? '/' + esc(parent(path)) : ''}">${icon(true)}<span>..</span></button></li>` : '') +
                (items.length ? items.map(i => `<li><button class="demo-row${i.path === selected ? ' sel' : ''}${picked.has(i.path) ? ' on' : ''}" data-path="${esc(i.path)}" data-folder="${i.folder}">
                    ${mode === 'files' && !i.folder ? `<span class="demo-check">${picked.has(i.path) ? '✓' : ''}</span>` : ''}${icon(i.folder)}<span class="demo-name">${esc(i.name)}</span>
                    <span class="demo-meta">${i.folder ? 'cartella' : size(i.size)}</span><span class="demo-meta">${esc(i.modified)}</span></button></li>`).join('')
                    : '<li class="demo-empty">Cartella vuota</li>');
            ul.querySelector('.sel')?.scrollIntoView({ block: 'center' });
            foot.innerHTML = mode === 'explorer' ? `<span class="demo-hint">Esplora file simulato: clic su un file per aprirlo. Sul PC si apre la finestra vera di Windows.</span><button class="btn" data-close>Chiudi</button>`
                : mode === 'files' ? `<span class="demo-hint">${picked.size ? `${picked.size} file scelti` : 'Clic sui file da scegliere'}</span><button class="btn" data-close>Annulla</button><button class="btn primary" data-ok ${picked.size ? '' : 'disabled'}>Apri</button>`
                : mode === 'folder' ? `<span class="demo-hint">${path ? esc(path) : 'Entra nella cartella da scegliere'}</span><button class="btn" data-close>Annulla</button><button class="btn primary" data-ok ${path ? '' : 'disabled'}>Seleziona cartella</button>`
                : `<label class="demo-save">Nome file <input value="${esc(defaultName || '')}" /></label><button class="btn" data-close>Annulla</button><button class="btn primary" data-ok ${path ? '' : 'disabled'}>Salva</button>`;
        };
        win.addEventListener('click', e => {
            const go = e.target.closest('[data-go]');
            if (go) { path = go.dataset.go; selected = null; draw(); return; }
            const row = e.target.closest('[data-path]');
            if (row) {
                if (row.dataset.folder === 'true') { path = row.dataset.path; draw(); return; }
                if (mode === 'explorer') { openFile(row.dataset.path); return; }
                if (mode === 'files') { picked.has(row.dataset.path) ? picked.delete(row.dataset.path) : picked.add(row.dataset.path); draw(); }
                if (mode === 'save') { win.querySelector('.demo-save input').value = name(row.dataset.path); }
                return;
            }
            if (e.target.closest('[data-ok]')) {
                if (mode === 'files') finish([...picked]);
                else if (mode === 'folder') finish([path]);
                else { const n = win.querySelector('.demo-save input').value.trim(); if (n) finish([path + '/' + n]); }
            }
        });
        draw();
    });

    return {
        profile: () => profile,
        progress: (text) => { const p = document.getElementById('demo-progress'); if (p) p.textContent = text; },
        ready: (theme) => {
            window.plSetTheme?.(theme);
            new MutationObserver(chip).observe(document.getElementById('app'), { childList: true, subtree: true });
            chip();
        },
        toast,
        openFile,
        explorer: (path, selected) => { browser('explorer', 'Esplora file', path, selected); },
        pick: (mode, title, defaultName) => browser(mode, title, mode === 'save' ? '/Desktop' : '', null, defaultName),
    };
})();
