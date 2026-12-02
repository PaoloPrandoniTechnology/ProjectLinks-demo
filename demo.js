// Online demo of ProjectLinks: the saved pages are static, this script simulates what the app does.
// Navigation (tabs, pages, searches) goes to the other saved pages; actions show what the real program would do.
(() => {
    const data = window.__demo || { tags: {}, searches: {}, words: [] };

    // --- message at the bottom ---------------------------------------------------------------
    let timer;
    const toast = (text) => {
        let el = document.querySelector('.demo-toast');
        if (!el) { el = document.createElement('div'); el.className = 'demo-toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
        el.innerHTML = text;
        el.classList.add('show');
        clearTimeout(timer);
        timer = setTimeout(() => el.classList.remove('show'), 5200);
    };
    const real = (what) => `<b>Simulazione.</b> Nel programma vero ${what}`;

    // What each button would do: the first rule whose words start the button's text wins.
    const RULES = [
        ['Apri tutte le cartelle', 'si apre in Esplora file ogni cartella, una finestra ciascuna.'],
        ['Apri le cartelle', 'si aprono in Esplora file le cartelle di questa sezione.'],
        ['Apri in', 'tutto il progetto si apre nel programma scelto, per esempio VS Code con un workspace.'],
        ['Apri con', 'l\'elemento si apre con il programma scelto.'],
        ['Apri', 'il file o la cartella si apre con il programma associato (Esplora file, Word, il PDF…). I file restano dove sono.'],
        ['Mostra in Esplora file', 'si apre Esplora file con l\'elemento selezionato.'],
        ['Mostra le versioni', 'compare l\'elenco delle versioni salvate di questo file.'],
        ['Tutte le versioni', 'compare l\'elenco delle versioni salvate di questo file.'],
        ['Ricollega', 'indichi dove si trova adesso il file: il collegamento si aggiorna, il file non viene toccato.'],
        ['Togli dal progetto', 'il collegamento sparisce da qui; il file resta esattamente dov\'è.'],
        ['Togli da qui', 'l\'etichetta viene tolta da questo progetto.'],
        ['Togli', 'l\'elemento viene tolto dall\'elenco; nessun file viene toccato.'],
        ['Nota e sezione', 'scrivi un appunto e scegli in quale sezione mostrare l\'elemento.'],
        ['Nuova sezione', 'scrivi il nome della sezione (per esempio «Estratti conto») e ci sposti cartelle e file.'],
        ['Rinomina', 'cambi il nome; se scegli un nome già usato, i due si uniscono.'],
        ['Sposta su', 'la sezione sale di un posto.'],
        ['Sposta giù', 'la sezione scende di un posto.'],
        ['Elimina la sezione', 'la sezione sparisce e il suo contenuto passa in «Altro».'],
        ['Elimina l\'etichetta', 'l\'etichetta viene tolta da tutti i progetti; progetti e file restano.'],
        ['Elimina da ProjectLinks', 'il progetto sparisce da ProjectLinks, dopo una conferma. I file sul disco non vengono toccati.'],
        ['Elimina', 'chiede conferma e toglie l\'elemento da ProjectLinks; i tuoi file non vengono mai cancellati.'],
        ['Archivia', 'il progetto passa nell\'archivio (Impostazioni → Archivio) e non occupa più la barra laterale.'],
        ['Riporta', 'il progetto torna tra quelli attivi.'],
        ['Aggiungi al backup', 'la cartella entra tra quelle salvate sul NAS al prossimo giro.'],
        ['Aggiungi ai preferiti', 'l\'elemento compare tra i preferiti della pagina Inizio.'],
        ['Aggiungi', 'scegli o trascini cartelle e file: vengono collegati, non copiati né spostati.'],
        ['Scegli una cartella', 'si apre la finestra di Windows per scegliere una cartella.'],
        ['Scegli dei file', 'si apre la finestra di Windows per scegliere dei file.'],
        ['Scegli', 'si apre la finestra di Windows per scegliere una cartella.'],
        ['Collega', 'gli elementi vengono collegati al progetto; i file restano dove sono.'],
        ['Crea lo ZIP', 'si crea uno ZIP con la struttura delle cartelle, salvato dove scegli tu, senza mai sovrascrivere.'],
        ['Controlla cosa verrà incluso', 'vedi quanti file e quanti MB andranno nello ZIP.'],
        ['Crea', 'nasce il nuovo progetto o la nuova area, pronto per collegare le cartelle.'],
        ['Salva', 'le modifiche vengono salvate nel database di ProjectLinks.'],
        ['Esegui ora', 'parte subito un giro di backup: copia sul NAS solo ciò che è cambiato e sposta le versioni vecchie in «Versioni».'],
        ['Continua il backup', 'confermi che i cambiamenti sono voluti e il backup di quella cartella riparte.'],
        ['Annulla questo giro', 'il NAS resta com\'era; al prossimo giro la cartella viene ricontrollata.'],
        ['Ripristina', 'il file viene ricreato con un nome nuovo, accanto all\'originale, con verifica dell\'hash. Nulla viene sovrascritto.'],
        ['Controlla subito', 'ProjectLinks ricontrolla tutti i collegamenti e aggiorna la ricerca.'],
        ['Cambia', 'scegli quando parte il backup: subito, dopo una pausa, ogni ora, una volta al giorno.'],
        ['Prova', 'ProjectLinks prova a raggiungere la cartella di rete con le credenziali salvate in Windows.'],
        ['Compatta', 'il database viene compattato e occupa meno spazio.'],
    ];
    const label = (el) => (el.getAttribute('aria-label') || el.textContent || el.title || '').replace(/\s+/g, ' ').trim();
    const ruleFor = (text) => {
        const t = text.toLowerCase();
        const r = RULES.find(([w]) => t.startsWith(w.toLowerCase()));
        return r ? r[1] : `«${text}» funziona sui dati di ProjectLinks. I tuoi file sono sempre e solo letti.`;
    };

    // --- twisties: sections and folders ----------------------------------------------------------
    const toggleSection = (head) => {
        const btn = head.querySelector('.twisty');
        const closed = !btn.classList.contains('demo-closed');
        btn.classList.toggle('demo-closed', closed);
        for (let el = head.nextElementSibling; el && !el.matches('.section-head'); el = el.nextElementSibling) el.hidden = closed;
    };
    const toggleFolder = (li, force) => {
        const sub = li.querySelector(':scope > ul.tree');
        const btn = li.querySelector(':scope > .item > .twisty');
        if (!sub || !btn) return false;
        const closed = force ?? !sub.hidden;
        sub.hidden = closed;
        btn.classList.toggle('demo-closed', closed);
        return true;
    };

    // --- sidebar: filter by name and by tag --------------------------------------------------------
    let tagFilter = null, nameFilter = '';
    const projectOf = (row) => { const a = row.querySelector('a[href^="progetto-"]'); const m = a && a.getAttribute('href').match(/progetto-(\d+)/); return m ? Number(m[1]) : null; };
    const applySide = () => {
        document.querySelectorAll('.side-row').forEach(row => {
            const id = projectOf(row);
            const byTag = !tagFilter || (data.tags[tagFilter] || []).includes(id);
            const byName = !nameFilter || row.textContent.toLowerCase().includes(nameFilter);
            row.hidden = !(byTag && byName);
        });
        document.querySelectorAll('.side-tag').forEach(b => {
            const on = b.textContent.trim() === tagFilter;
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
    };

    // --- search: saved result pages ------------------------------------------------------------------
    const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
    const search = (q) => {
        const key = norm(q);
        if (!key) return;
        const hit = Object.keys(data.searches).find(k => norm(k) === key) || Object.keys(data.searches).find(k => key.includes(norm(k)) || norm(k).includes(key));
        if (hit) { location.href = data.searches[hit]; return; }
        toast(`<b>Demo:</b> qui la ricerca conosce solo alcune parole. Prova con ${data.words.map(w => `<a href="${data.searches[w]}">${w}</a>`).join(', ')}. Nel programma vero cerca qualsiasi parola nei nomi e dentro PDF, Word, Excel e codice.`);
    };

    document.addEventListener('keydown', e => {
        const input = e.target.closest && e.target.closest('input[type=search]');
        if (!input || e.key !== 'Enter' || input.classList.contains('side-filter')) return;
        e.preventDefault();
        search(input.value);
    });
    document.addEventListener('input', e => {
        if (e.target.matches('.side-filter')) { nameFilter = e.target.value.toLowerCase().trim(); applySide(); }
    });

    document.addEventListener('click', e => {
        const el = e.target.closest('button, .menu-item, [role=menuitem]');
        if (!el || el.tagName === 'A' || el.closest('summary') || el.matches('[data-copy]')) return;
        const text = label(el);

        if (el.matches('.side-tag')) { const t = el.textContent.replace(/\d+$/, '').trim(); tagFilter = tagFilter === t ? null : t; applySide(); return; }
        if (el.matches('.twisty')) {
            const head = el.closest('.section-head');
            if (head) { toggleSection(head); return; }
            const li = el.closest('li');
            if (li && toggleFolder(li)) return;
            toast(real('qui compare il contenuto della cartella, letto dal disco in quel momento.'));
            return;
        }
        if (/^(Espandi tutto|Comprimi)/.test(text)) {
            const open = text.startsWith('Espandi');
            document.querySelectorAll('.tree > li').forEach(li => toggleFolder(li, !open));
            el.lastChild.textContent = open ? ' Comprimi' : ' Espandi tutto';
            return;
        }
        if (el.matches('.star')) {
            const on = !el.classList.contains('on');
            el.classList.toggle('on', on);
            toast(real(on ? 'l\'elemento compare tra i preferiti della pagina Inizio.' : 'il preferito viene tolto, dopo una conferma.'));
            return;
        }
        if (el.matches('.swatch')) {
            el.parentElement.querySelectorAll('.swatch').forEach(s => s.classList.toggle('on', s === el));
            const group = el.closest('[aria-label^="Colore di "]');
            if (group) {
                // Project or area colour: shown at once on this page, like in the real program.
                const name = group.getAttribute('aria-label').slice('Colore di '.length);
                const color = el.style.getPropertyValue('--t');
                document.querySelectorAll('.side-item, .page-head, .tile').forEach(x => {
                    if ((x.matches('.page-head') && x.querySelector('h1')?.textContent.trim() === name) || x.title === name || x.querySelector('h2, h3')?.textContent.trim() === name)
                        x.style.setProperty('--p', color);
                });
                toast(real('il colore viene salvato subito e si vede ovunque: barra laterale, pagina Inizio, ricerche.'));
                return;
            }
            toast(real('l\'etichetta prende questo colore ovunque: barra laterale, pagine e ricerca.'));
            return;
        }
        if (el.closest('.searchbox') || /^Cerca$/.test(text)) {
            const input = (el.closest('.searchbox, .panel, main') || document).querySelector('input[type=search]');
            if (input) { search(input.value); return; }
        }
        if (el.matches('.tab') || el.closest('.choice')) return; // tabs are links; radio choices work by themselves
        e.preventDefault();
        toast(real(ruleFor(text)));
    }, true);

    // Typing in a field and pressing Enter on a form (tag input, new section) also shows what would happen.
    document.addEventListener('keydown', e => {
        if (e.key !== 'Enter' || !e.target.matches('input:not([type=search]), textarea') || e.target.matches('textarea')) return;
        e.preventDefault();
        toast(real(e.target.matches('.tag-input') ? `l'etichetta «${e.target.value}» viene aggiunta e si può cercare con un clic.` : 'il dato viene salvato.'));
    });
})();
