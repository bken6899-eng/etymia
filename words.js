
'use strict';

const mongoose = require('mongoose');
const TERMS = require('../data/batch2');

function normalize(value) {
    return String(value || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[\u064B-\u065F\u0670]/g, '')
        .replace(/ـ/g, '')
        .replace(/[أإآ]/g, 'ا')
        .replace(/ى/g, 'ي')
        .trim()
        .replace(/^ال/, '');
}

const WordSchema = new mongoose.Schema({
    word: {
        type: String,
        required: true,
        trim: true
    },
    root: {
        type: String,
        default: null
    },
    lang: {
        type: String,
        enum: ['ar', 'fr', 'en', 'other'],
        default: 'ar'
    },
    equivalents: {
        type: mongoose.Schema.Types.Mixed,
        default: []
    },
    defs: {
        type: [mongoose.Schema.Types.Mixed],
        default: []
    },
    normalizedWord: {
        type: String,
        index: true
    }
}, {
    timestamps: true,
    collection: 'words'
});

WordSchema.pre('validate', function(next) {
    this.normalizedWord = normalize(this.word);
    next();
});

WordSchema.index({ normalizedWord: 1 });

const Word = mongoose.models.Word ||
    mongoose.model('Word', WordSchema);

// البحث في البيانات المحلية
Word.searchLocal = function(query) {
    const q = normalize(query);

    if (!q) return [];

    return TERMS.filter(item => {
        const word = normalize(item.word);

        const equivalents = Array.isArray(item.equivalents)
            ? item.equivalents.map(normalize)
            : Object.values(item.equivalents || {}).map(normalize);

        return word.includes(q) ||
            equivalents.some(value => value.includes(q));
    });
};

// إحصائيات البيانات المحلية
Word.getLocalStats = function() {
    const roots = new Set(
        TERMS.map(item => item.root).filter(Boolean)
    );

    return {
        words: TERMS.length,
        roots: roots.size,
        definitions: TERMS.reduce(
            (total, item) => total + (item.defs || []).length,
            0
        )
    };
};

// البيانات المحلية المتاحة
Word.localTerms = TERMS;

module.exports = Word;
