'use strict';
// يُحمَّل بعد app.js ويغيّر طريقة عرض النتائج فقط
window.renderWordResults = function (words) {
  const section = document.getElementById('results-section');
  if (!section) return;
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };
  words.forEach(w => {
    const card = el('article', 'result-card term-card');
    card.dir = w.lang === 'ar' ? 'rtl' : 'ltr';
    card.append(el('h3', '', w.word), el('p', 'equiv', w.equivalents.join('  |  ')));
    let n = 0;
    const notes = el('ol', 'notes');
    [['L', 'التعريف اللغوي'], ['T', 'التعريف الاصطلاحي']].forEach(([kind, label]) => {
      const list = w.defs.filter(d => d.kind === kind);
      if (!list.length) return;
      const box = el('details', 'def-group');
      box.open = true;
      box.append(el('summary', '', `${label} (${list.length})`));
      list.forEach(d => {
        const p = el('p', '', d.t);
        p.append(el('sup', '', String(++n)));
        box.append(p);
        notes.append(el('li', '', `${d.author}، ${d.book}، ${d.loc}، ${d.page ? 'ص ' + d.page : 'الصفحة قيد التوثيق'}.`));
      });
      card.append(box);
    });
    card.append(n ? notes : el('p', 'equiv', 'تعريفات هذا المصطلح لم تُضف بعد.'));
    section.append(card);
  });
};