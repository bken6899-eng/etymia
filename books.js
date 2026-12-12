const router = require('express').Router();
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const mongoose = require('mongoose');
const { auth } = require('../middleware/auth');
const Book = require('../models/Book');
const BookPage = require('../models/BookPage');
const Word = require('../models/Word');
const { norm, escapeRx } = require('../utils/normalize');
const { planOf, consumeAI, refundAI } = require('../utils/plans');
const { citation, printedPage } = require('../utils/citation');
const ai = require('../utils/ai');

const UP = path.join(__dirname, '..', 'uploads', 'books');
fs.mkdirSync(UP, { recursive: true });
const upload = multer({
  dest: UP,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, f, cb) => cb(null, f.mimetype === 'application/pdf'),
});

const L = req => (['ar', 'fr', 'en'].includes(req.query.lang || req.body?.lang) ? (req.query.lang || req.body.lang) : 'ar');
const fail = (res, code, message) => res.status(code).json({ success: false, message });

// يجلب كتاباً يملكه المستخدم فقط
async function ownBook(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) { fail(res, 404, 'الكتاب غير موجود'); return null; }
  const b = await Book.findOne({ _id: req.params.id, owner: req.user._id });
  if (!b) fail(res, 404, 'الكتاب غير موجود');
  return b;
}

router.get('/', auth, async (req, res) => {
  const data = await Book.find({ owner: req.user._id }).sort('-createdAt').lean();
  res.json({ success: true, data });
});

router.post('/upload', auth, upload.single('pdf'), async (req, res) => {
  const f = req.file;
  const cleanup = () => f && fs.unlink(f.path, () => {});
  let book;
  try {
    if (!f) return fail(res, 400, 'اختر ملف PDF صالحاً');
    const plan = planOf(req.user);
    const { title, author, edition } = req.body;
    if (!title) { cleanup(); return fail(res, 400, 'عنوان الكتاب مطلوب'); }
    if (f.size > plan.maxMB * 1048576) { cleanup(); return fail(res, 403, `حجم الملف أكبر من حدّ باقتك (${plan.maxMB} ميغا)`); }
    if (await Book.countDocuments({ owner: req.user._id }) >= plan.books) {
      cleanup(); return fail(res, 403, `بلغتَ الحدّ الأقصى للكتب في باقتك (${plan.books})`);
    }

    const { pages } = await ai.extractPages(f.path);
    const withText = pages.filter(p => p.text.trim().length > 20).length;
    if (!pages.length || withText < pages.length * 0.2) {
      cleanup();
      return fail(res, 422, 'لا توجد طبقة نصية في هذا الـPDF (ممسوح ضوئياً). يلزم تشغيل OCR عليه أولاً.');
    }

    book = await Book.create({
      owner: req.user._id, title, author, edition,
      pageOffset: parseInt(req.body.pageOffset, 10) || 0,
      pageCount: pages.length, sizeBytes: f.size, file: f.filename,
    });
    await BookPage.insertMany(
      pages.map(p => ({ book: book._id, pdfPage: p.n, text: p.text, textNorm: norm(p.text) })),
      { ordered: false }
    );
    res.json({ success: true, message: `رُفع الكتاب وفُهرست ${pages.length} صفحة`, data: book });
  } catch (e) {
    console.error(e);
    cleanup();
    if (book) { await BookPage.deleteMany({ book: book._id }); await book.deleteOne(); }
    fail(res, 502, 'تعذّرت معالجة الكتاب: ' + e.message);
  }
});

// تنزيل الـPDF لصاحبه (للفتح عند صفحة معيّنة)
router.get('/:id/file', auth, async (req, res) => {
  const b = await ownBook(req, res); if (!b) return;
  res.type('application/pdf').sendFile(path.join(UP, b.file));
});

router.delete('/:id', auth, async (req, res) => {
  const b = await ownBook(req, res); if (!b) return;
  await BookPage.deleteMany({ book: b._id });
  fs.unlink(path.join(UP, b.file), () => {});
  await b.deleteOne();
  res.json({ success: true });
});

// بحث نصّي في صفحات الكتاب مع تهميش
router.get('/:id/search', auth, async (req, res) => {
  const b = await ownBook(req, res); if (!b) return;
  const q = String(req.query.q || '').trim().slice(0, 100);
  const n = norm(q);
  if (!n) return fail(res, 400, 'اكتب كلمة للبحث');
  const pages = await BookPage.find({ book: b._id, textNorm: new RegExp(escapeRx(n)) }).sort('pdfPage').limit(50).lean();
  const lang = L(req);
  const data = pages.map(p => {
    const raw = p.text.replace(/\s+/g, ' ');
    // موضع تقريبي في النص الأصلي: نبحث عن الكلمة كما كُتبت أولاً
    let i = raw.indexOf(q);
    if (i < 0) i = Math.max(0, Math.floor(p.textNorm.indexOf(n) / Math.max(1, p.textNorm.length) * raw.length));
    const snippet = raw.slice(Math.max(0, i - 120), i + q.length + 160);
    return { pdfPage: p.pdfPage, page: printedPage(b, p.pdfPage), snippet, citation: citation(b, p.pdfPage, lang) };
  });
  res.json({ success: true, data });
});

// استخراج المصطلحات بالذكاء الاصطناعي مع التحقق من الاقتباس
router.post('/:id/extract', auth, async (req, res) => {
  const b = await ownBook(req, res); if (!b) return;
  const plan = planOf(req.user);
  let from = Math.max(1, parseInt(req.body.from, 10) || 1);
  let to = Math.min(b.pageCount, parseInt(req.body.to, 10) || from);
  if (to < from) [from, to] = [to, from];
  if (to - from + 1 > plan.extractPages)
    return fail(res, 403, `باقتك تسمح باستخراج ${plan.extractPages} صفحات كحدّ أقصى في المرة`);
  if (!(await consumeAI(req.user))) return fail(res, 402, 'استنفدتَ رصيد الذكاء الاصطناعي لهذا الشهر — رقِّ باقتك');

  try {
    const pages = await BookPage.find({ book: b._id, pdfPage: { $gte: from, $lte: to } }).sort('pdfPage').lean();
    const lang = L(req);
    const r = await ai.extractTerms(pages.map(p => ({ n: p.pdfPage, text: p.text })), lang);
    const data = r.terms.map(t => ({ ...t, citation: citation(b, t.page, lang), pdfPage: t.page }));
    res.json({ success: true, data, rejected: r.rejected, range: [from, to] });
  } catch (e) {
    await refundAI(req.user);
    console.error(e.message);
    fail(res, 502, 'خدمة الذكاء الاصطناعي: ' + e.message);
  }
});

// سؤال عن محتوى الكتاب (RAG بسيط): نجلب أفضل الصفحات ثم نسأل النموذج بها فقط
router.post('/:id/ask', auth, async (req, res) => {
  const b = await ownBook(req, res); if (!b) return;
  const question = String(req.body?.question || '').trim().slice(0, 500);
  if (!question) return fail(res, 400, 'اكتب سؤالك');
  const tokens = [...new Set(norm(question).split(' ').filter(t => t.length > 2))].slice(0, 8);
  if (!tokens.length) return fail(res, 400, 'السؤال قصير جداً');
  if (!(await consumeAI(req.user))) return fail(res, 402, 'استنفدتَ رصيد الذكاء الاصطناعي لهذا الشهر — رقِّ باقتك');

  try {
    const cands = await BookPage.find({
      book: b._id, textNorm: new RegExp(tokens.map(escapeRx).join('|')),
    }).limit(300).lean();
    const scored = cands.map(p => ({
      p, s: tokens.reduce((a, t) => a + (p.textNorm.includes(t) ? 1 : 0), 0),
    })).sort((x, y) => y.s - x.s).slice(0, 5).map(x => x.p);
    if (!scored.length) return res.json({ success: true, answer: 'لم أجد في الكتاب ما يتعلق بهذا السؤال.', sources: [] });

    const lang = L(req);
    const passages = scored.map(p => ({ page: p.pdfPage, citation: citation(b, p.pdfPage, lang), text: p.text.slice(0, 3500) }));
    const r = await ai.ask(question, passages, lang);
    res.json({ success: true, answer: r.answer, sources: passages.map(p => ({ citation: p.citation, pdfPage: p.page })) });
  } catch (e) {
    await refundAI(req.user);
    console.error(e.message);
    fail(res, 502, 'خدمة الذكاء الاصطناعي: ' + e.message);
  }
});

// حفظ مصطلح مستخرج في معجم المستخدم (أو العام إن كان مديراً) مع مصدره وصفحته
router.post('/save-term', auth, async (req, res) => {
  try {
    const t = req.body || {};
    if (!mongoose.isValidObjectId(t.bookId)) return fail(res, 400, 'كتاب غير صالح');
    const b = await Book.findOne({ _id: t.bookId, owner: req.user._id });
    if (!b || !t.term || !t.definition) return fail(res, 400, 'بيانات ناقصة');
    const pdfPage = parseInt(t.pdfPage, 10) || 1;
    const isAdmin = req.user.role === 'admin';
    const w = await Word.create({
      word: t.term, root: t.root || '', definition: t.definition,
      sources: [{
        book: b._id, bookTitle: b.title, pdfPage, page: printedPage(b, pdfPage),
        quote: t.quote, citation: citation(b, pdfPage, 'ar'),
      }],
      owner: req.user._id, visibility: isAdmin ? 'public' : 'private',
    });
    res.json({ success: true, message: 'حُفظ المصطلح مع مصدره', data: w });
  } catch (e) { console.error(e); fail(res, 500, 'تعذّر الحفظ'); }
});

module.exports = router;
