
'use strict';

const API = '/api/dictionary';

const input = document.getElementById('etymia-search');
const language = document.getElementById('etymia-language');
const results = document.getElementById('etymia-results');

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function section(title, items, property = 'text') {
  const box = element('section', 'etymia-section');
  box.appendChild(element('h3', '', title));

  if (!items || !items.length) {
    box.appendChild(element('p', 'empty', 'لا تتوفر معلومات مسجلة بعد.'));
    return box;
  }

  items.forEach((item, index) => {
    const value = typeof item === 'string' ? item : item[property];

    if (!value) return;

    const row = element('div', 'etymia-item');
    row.appendChild(element('p', '', `${index + 1}. ${value}`));

    if (typeof item === 'object') {
      if (item.author || item.book) {
        row.appendChild(element(
          'small',
          '',
          [item.author, item.book, item.page ? `ص ${item.page}` : '']
            .filter(Boolean).join(' — ')
        ));
      }

      if (item.verified) {
        row.appendChild(element('small', 'verified', 'موثق'));
      }
    }

    box.appendChild(row);
  });

  return box;
}

function addTextSection(title, value) {
  const box = element('section', 'etymia-section');
  box.appendChild(element('h3', '', title));
  box.appendChild(element('p', '', value || 'لا تتوفر معلومات مسجلة.'));
  return box;
}

function renderTerm(item) {
  const card = element('article', 'etymia-result-card');

  card.appendChild(element('h2', 'term-title', item.term?.ar || 'مصطلح'));

  card.appendChild(element(
    'p',
    'term-translations',
    `Français: ${item.term?.fr || '—'} | English: ${item.term?.en || '—'}`
  ));

  card.appendChild(addTextSection('الجذر والأصل', item.root));
  card.appendChild(addTextSection('نوع الكلمة', item.wordType));
  card.appendChild(addTextSection('المجال', item.field || item.category));

  card.appendChild(section(
    'التعريفات اللغوية من المعاجم',
    item.linguisticDefinitions
  ));

  card.appendChild(section(
    'التعريفات الاصطلاحية',
    item.technicalDefinitions
  ));

  card.appendChild(section('المرادفات', item.synonyms));
  card.appendChild(section('الأضداد', item.antonyms));
  card.appendChild(section('المشتقات', item.derivatives));
  card.appendChild(section('الكلمات ذات الصلة', item.relatedWords));
  card.appendChild(section('التصريفات', item.conjugations));
  card.appendChild(section('أمثلة الاستعمال', item.examples));

  card.appendChild(addTextSection('المفرد', item.singular));
  card.appendChild(addTextSection('الجمع', item.plural));

  card.appendChild(addTextSection(
    'الترجمة الفرنسية',
    item.translations?.fr || item.term?.fr
  ));

  card.appendChild(addTextSection(
    'الترجمة الإنجليزية',
    item.translations?.en || item.term?.en
  ));

  card.appendChild(section('المصادر والمراجع', item.references, 'book'));

  card.appendChild(element(
    'p',
    'verification-status',
    item.verificationStatus === 'verified'
      ? 'حالة التوثيق: موثق'
      : item.verificationStatus === 'partially_verified'
        ? 'حالة التوثيق: موثق جزئياً'
        : 'حالة التوثيق: بانتظار التحقق'
  ));

  results.appendChild(card);
}

async function search() {
  const q = input?.value.trim() || '';

  results.replaceChildren();

  if (q.length < 2) {
    results.textContent = 'اكتب كلمتين أو أكثر من حرفين للبحث.';
    return;
  }

  results.textContent = 'جار البحث في معجم إيتيما...';

  try {
    const params = new URLSearchParams({
      q,
      lang: language?.value || 'all'
    });

    const response = await fetch(`${API}/search?${params}`);
    const data = await response.json();

    results.replaceChildren();

    if (!response.ok || !data.success) {
      throw new Error(data.message || 'تعذر البحث');
    }

    if (!data.results.length) {
      results.textContent = 'لم نعثر على نتائج. تأكد من إضافة المصطلح إلى بنك إيتيما.';
      return;
    }

    results.appendChild(element(
      'p',
      'results-count',
      `وجدنا ${data.count} نتيجة`
    ));

    data.results.forEach(renderTerm);

  } catch (error) {
    results.textContent = error.message;
  }
}

if (input && language && results) {
  let timer;

  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(search, 300);
  });

  language.addEventListener('change', search);
}
