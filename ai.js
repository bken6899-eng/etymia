'use strict';

const router = require('express').Router();

// مؤقت: البحث داخل الكتب لم يُبرمج بعد
router.post('/search', (req, res) => {
    res.json({
        success: true,
        results: [],
        message: 'البحث في الكتب غير مفعّل بعد.'
    });
});

module.exports = router;