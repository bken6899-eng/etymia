'use strict';
const router = require('express').Router();
const TERMS = require('../data/batch2');
const norm = s => String(s).toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f\u064B-\u065F\u0670]/g, '')
  .replace(/^ال/, '').trim();

router.get('/search', (req, res) => {
  const q = norm(req.query.q || '');
  if (q.length < 2) return res.json({ success: true, data: [] });
  const hits = TERMS.filter(t => norm(t.word).includes(q))
    .sort((a, b) => (norm(b.word) === q) - (norm(a.word) === q));
  res.json({ success: true, data: hits.slice(0, 20) });
});
router.get('/stats', (req, res) =>
  res.json({ success: true, data: { words: TERMS.length, roots: 0 } }));
module.exports = router;