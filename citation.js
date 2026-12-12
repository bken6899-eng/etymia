// صياغة التهميش: المؤلف، العنوان، الطبعة، ص N  (رقم الصفحة = صفحة PDF + فرق الترقيم)
function printedPage(book, pdfPage) {
  return pdfPage + (book.pageOffset || 0);
}

function citation(book, pdfPage, lang = 'ar') {
  const sep = lang === 'ar' ? '، ' : ', ';
  const p = lang === 'ar' ? 'ص' : 'p.';
  const parts = [book.author, book.title, book.edition].filter(Boolean);
  return parts.join(sep) + sep + p + ' ' + printedPage(book, pdfPage);
}

module.exports = { citation, printedPage };
