'use strict';

window.renderWordResults = function (words) {
    const section = document.getElementById('results-section');
    if (!section) return;

    const el = (tag, cls, text) => {
        const node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text) node.textContent = text;
        return node;
    };

    words.forEach(w => {
        const card = el('article', 'result-card term-card');
        card.dir = w.lang === 'ar' ? 'rtl' : 'ltr';
        card.append(
            el('h3', '', w.word),
            el('p', 'equiv', (w.equivalents || []).join('  |  '))
        );

        const notes = el('ol', 'notes');
        let n = 0;

        [['L', 'التعريف اللغوي'], ['T', 'التعريف الاصطلاحي']].forEach(([kind, label]) => {
            const list = (w.defs || []).filter(d => d.kind === kind);
            if (!list.length) return;

            const box = el('details', 'def-group');
            box.open = true;
            box.append(el('summary', '', `${label} (${list.length})`));

            list.forEach(d => {
                const p = el('p', '', d.t);
                p.append(el('sup', '', String(++n)));
                box.append(p);

                const page = d.page ? `ص ${d.page}` : 'الصفحة قيد التوثيق';
                notes.append(el('li', '', `${d.author}، ${d.book}، ${d.loc}، ${page}.`));
            });

            card.append(box);
        });

        card.append(n ? notes : el('p', 'equiv', 'لم تُضف تعاريف هذا المصطلح بعد.'));
        section.append(card);
    });
};