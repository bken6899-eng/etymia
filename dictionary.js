
'use strict';

const express = require('express');
const TERMS = require('../data/terms');

const router = express.Router();

function normalize(value) {
    return String(value || '')
        .trim()
        .toLowerCase()
        .replace(/[أإآ]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ـ/g, '')
        .replace(/[\u064B-\u065F\u0670]/g, '');
}

router.get('/search', (req, res) => {
    try {
        const q = String(req.query.q || '').trim();
        const lang = ['ar', 'fr', 'en'].includes(req.query.lang)
            ? req.query.lang
            : 'ar';

        if (!q) {
            return res.status(400).json({
                success: false,
                message: 'اكتب كلمة للبحث'
            });
        }

        if (q.length > 100) {
            return res.status(400).json({
                success: false,
                message: 'الكلمة طويلة جداً'
            });
        }

        const search = normalize(q);

        const results = TERMS
            .filter(item => {
                const word = normalize(item.word);

                const equivalents = (item.equivalents || [])
                    .map(normalize);

                return word === search ||
                    equivalents.includes(search) ||
                    word.includes(search);
            })
            .map(item => ({
                word: item.word,
                language: item.lang,
                equivalents: item.equivalents || [],
                definitions: (item.defs || []).map(def => ({
                    type: def.kind === 'L'
                        ? 'linguistic'
                        : 'technical',
                    definition: def.t,
                    book: def.book,
                    author: def.author,
                    location: def.loc,
                    page: def.page
                }))
            }));

        res.json({
            success: true,
            query: q,
            language: lang,
            count: results.length,
            results
        });

    } catch (error) {
        console.error('Dictionary search:', error);

        res.status(500).json({
            success: false,
            message: 'حدث خطأ أثناء البحث'
        });
    }
});

module.exports = router;
