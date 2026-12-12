
'use strict';

const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const { auth, admin } = require('../middleware/auth');

const Book = require('../models/Book');
const BookPage = require('../models/BookPage');
const Definition = require('../models/Definition');

const ai = require('../utils/ai');

const router = express.Router();

const BOOKS_DIR = path.join(__dirname, '..', 'uploads', 'books');

fs.mkdirSync(BOOKS_DIR, { recursive: true });

/* =========================
   أدوات مساعدة
========================= */

function normalize(value = '') {
    return String(value)
        .trim()
        .toLowerCase()
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ة/g, 'ه')
        .replace(/[ًٌٍَُِّْـ]/g, '')
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ');
}

function getOwner(req) {
    return (
        req.user?._id ||
        req.user?.id ||
        req.user?.userId ||
        req.user?.user?._id ||
        null
    );
}

function getBookTitle(filename) {
    const name = path.basename(filename).toLowerCase();

    if (name === 'lisan.pdf') {
        return {
            title: 'لسان العرب',
            author: 'ابن منظور'
        };
    }

    if (name === 'almohit.pdf') {
        return {
            title: 'القاموس المحيط',
            author: 'الفيروزآبادي'
        };
    }

    return {
        title: path.basename(filename, path.extname(filename)),
        author: ''
    };
}

function getPages(response) {
    if (Array.isArray(response)) return response;
    if (Array.isArray(response?.pages)) return response.pages;
    return [];
}

function getDefinitions(response) {
    if (Array.isArray(response)) return response;
    if (Array.isArray(response?.definitions)) return response.definitions;
    if (Array.isArray(response?.terms)) return response.terms;
    return [];
}

function getPdfPage(item) {
    const value =
        item?.pdfPage ??
        item?.page ??
        item?.n ??
        item?.number ??
        1;

    const page = Number(value);

    return Number.isFinite(page) && page > 0 ? page : 1;
}

function getTerm(item, fallback = '') {
    return String(
        item?.term ||
        item?.word ||
        item?.lemma ||
        item?.headword ||
        fallback
    ).trim();
}

function getDefinitionText(item) {
    return String(
        item?.definition ||
        item?.meaning ||
        item?.text ||
        item?.explanation ||
        ''
    ).trim();
}

function getDefinitionType(item) {
    const value = String(
        item?.definitionType ||
        item?.type ||
        'linguistic'
    ).toLowerCase();

    if (['linguistic', 'technical', 'both'].includes(value)) {
        return value;
    }

    return 'linguistic';
}

function getLanguage(item) {
    const value = String(item?.language || 'ar').toLowerCase();

    if (['ar', 'fr', 'en', 'other'].includes(value)) {
        return value;
    }

    return 'ar';
}

/* =========================
   معالجة صفحات الكتاب
========================= */

async function savePages(bookId, pages) {
    const documents = [];

    for (const item of pages) {
        const text = String(item?.text || '').trim();

        if (!text) continue;

        const pdfPage = getPdfPage(item);

        documents.push({
            book: bookId,
            pdfPage,
            text,
            textNorm: normalize(text)
        });
    }

    if (!documents.length) {
        throw new Error(
            'لم يتم استخراج نص من صفحات PDF. قد يكون الملف مصورًا ويحتاج إلى OCR.'
        );
    }

    await BookPage.deleteMany({ book: bookId });

    await BookPage.insertMany(documents, {
        ordered: false
    });

    return documents.length;
}

/* =========================
   استخراج التعريفات بالذكاء الاصطناعي
========================= */

async function extractAndSaveDefinitions(bookId, pages) {
    const collected = [];
    const failedGroups = [];

    const groupSize = 4;

    for (let i = 0; i < pages.length; i += groupSize) {
        const group = pages.slice(i, i + groupSize);

        try {
            const response = await ai.extractTerms(
                group.map(page => ({
                    n: getPdfPage(page),
                    pdfPage: getPdfPage(page),
                    text: String(page.text || '')
                })),
                'ar'
            );

            const definitions = getDefinitions(response);

            for (const item of definitions) {
                const term = getTerm(item);
                const definition = getDefinitionText(item);

                if (!term || !definition) continue;

                const pdfPage = getPdfPage(item);

                const sourcePage =
                    group.find(page => getPdfPage(page) === pdfPage) ||
                    group[0];

                collected.push({
                    book: bookId,
                    term,
                    normalizedTerm: normalize(term),
                    language: getLanguage(item),
                    definitionType: getDefinitionType(item),
                    definition,
                    context: String(item?.context || ''),
                    pdfPage,
                    printedPage: Number.isFinite(Number(item?.printedPage))
                        ? Number(item.printedPage)
                        : null,
                    sourceExcerpt: String(
                        item?.sourceExcerpt ||
                        item?.excerpt ||
                        sourcePage?.text ||
                        ''
                    ).slice(0, 3000),
                    verified: false
                });
            }

        } catch (error) {
            failedGroups.push({
                firstPage: getPdfPage(group[0]),
                error: error.message || String(error)
            });

            console.error(
                'خطأ استخراج التعريفات:',
                error.message || error
            );
        }
    }

    if (collected.length) {
        await Definition.deleteMany({ book: bookId });

        await Definition.insertMany(collected, {
            ordered: false
        });
    }

    return {
        count: collected.length,
        failedGroups
    };
}

/* =========================
   معالجة كتاب كامل
========================= */

async function processBook(book) {
    try {
        await Book.updateOne(
            { _id: book._id },
            {
                $set: {
                    status: 'processing',
                    processingError: ''
                }
            }
        );

        const absolutePath = path.resolve(
            __dirname,
            '..',
            book.file
        );

        if (!fs.existsSync(absolutePath)) {
            throw new Error(
                'ملف PDF غير موجود: ' + absolutePath
            );
        }

        console.log('بدء معالجة:', book.title);

        const pageResponse = await ai.extractPages(absolutePath);
        const pages = getPages(pageResponse);

        if (!pages.length) {
            throw new Error(
                'خدمة الذكاء الاصطناعي لم تستخرج صفحات من الملف.'
            );
        }

        const savedPages = await savePages(book._id, pages);

        console.log(
            `تم حفظ ${savedPages} صفحة للكتاب ${book.title}`
        );

        const result = await extractAndSaveDefinitions(
            book._id,
            pages
        );

        if (!result.count && result.failedGroups.length) {
            throw new Error(
                'فشل استخراج التعريفات. ' +
                result.failedGroups
                    .map(item => item.error)
                    .join(' | ')
            );
        }

        await Book.updateOne(
            { _id: book._id },
            {
                $set: {
                    status: 'ready',
                    pageCount: savedPages,
                    definitionCount: result.count,
                    processingError: result.count
                        ? ''
                        : 'تم استخراج نص الصفحات، لكن لم يتم العثور على تعريفات.'
                }
            }
        );

        console.log(
            `اكتملت معالجة ${book.title}: ${result.count} تعريف`
        );

        return {
            success: true,
            title: book.title,
            pages: savedPages,
            definitions: result.count,
            failedGroups: result.failedGroups
        };

    } catch (error) {
        console.error(
            `فشلت معالجة ${book.title}:`,
            error.message || error
        );

        await Book.updateOne(
            { _id: book._id },
            {
                $set: {
                    status: 'failed',
                    processingError: error.message || String(error)
                }
            }
        );

        throw error;
    }
}

/* =========================
   عرض كتب المستخدم
========================= */

router.get('/', auth, async (req, res) => {
    try {
        const owner = getOwner(req);

        if (!owner) {
            return res.status(401).json({
                success: false,
                message: 'تعذر تحديد المستخدم.'
            });
        }

        const books = await Book.find({ owner })
            .sort({ createdAt: -1 })
            .lean();

        res.json({
            success: true,
            books
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

/* =========================
   الكتب العامة
========================= */

router.get('/public', auth, async (req, res) => {
    try {
        const books = await Book.find({
            visibility: 'public',
            status: 'ready'
        })
            .sort({ title: 1 })
            .lean();

        res.json({
            success: true,
            books
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

/* =========================
   جميع الكتب - الإدارة
========================= */

router.get('/admin', auth, admin, async (req, res) => {
    try {
        const books = await Book.find({})
            .sort({ createdAt: -1 })
            .lean();

        res.json({
            success: true,
            books
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

/* =========================
   استيراد الكتب الموجودة
========================= */

router.post(
    '/import-existing',
    auth,
    admin,
    async (req, res) => {
        const owner = getOwner(req);

        if (!owner) {
            return res.status(401).json({
                success: false,
                message: 'لم يتم التعرف على حساب المسؤول.'
            });
        }

        try {
            const files = fs.readdirSync(BOOKS_DIR)
                .filter(file => file.toLowerCase().endsWith('.pdf'));

            if (!files.length) {
                return res.status(404).json({
                    success: false,
                    message: 'لم يتم العثور على ملفات PDF داخل uploads/books.'
                });
            }

            const results = [];

            for (const filename of files) {
                const absolutePath = path.join(
                    BOOKS_DIR,
                    filename
                );

                const relativePath = path
                    .relative(
                        path.join(__dirname, '..'),
                        absolutePath
                    )
                    .replace(/\\/g, '/');

                const metadata = getBookTitle(filename);

                try {
                    let book = await Book.findOne({
                        file: relativePath
                    });

                    if (!book) {
                        book = await Book.findOne({
                            title: metadata.title,
                            owner
                        });
                    }

                    if (!book) {
                        book = new Book({
                            owner,
                            title: metadata.title,
                            author: metadata.author,
                            file: relativePath,
                            visibility: 'public',
                            status: 'processing'
                        });
                    } else {
                        book.file = relativePath;
                        book.owner = book.owner || owner;
                        book.visibility = 'public';
                    }

                    await book.save();

                    const result = await processBook(book);

                    results.push({
                        success: true,
                        file: filename,
                        title: book.title,
                        pages: result.pages,
                        definitions: result.definitions,
                        failedGroups: result.failedGroups
                    });

                } catch (error) {
                    results.push({
                        success: false,
                        file: filename,
                        title: metadata.title,
                        message: error.message || String(error)
                    });
                }
            }

            const successCount = results.filter(
                item => item.success
            ).length;

            return res.status(
                successCount ? 200 : 422
            ).json({
                success: successCount > 0,
                message:
                    `تمت معالجة ${successCount} من أصل ${files.length} كتاب.`,
                results
            });

        } catch (error) {
            console.error('خطأ استيراد الكتب:', error);

            res.status(500).json({
                success: false,
                message: error.message || 'حدث خطأ أثناء استيراد الكتب.'
            });
        }
    }
);

/* =========================
   رفع كتاب جديد
========================= */

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, BOOKS_DIR);
    },

    filename: (req, file, cb) => {
        const extension = path.extname(file.originalname).toLowerCase();

        const safeName =
            Date.now() + '-' +
            Math.random().toString(36).slice(2, 9) +
            extension;

        cb(null, safeName);
    }
});

const upload = multer({
    storage,
    limits: {
        fileSize: 100 * 1024 * 1024
    },
    fileFilter: (req, file, cb) => {
        const extension = path.extname(file.originalname).toLowerCase();

        if (
            extension !== '.pdf' ||
            file.mimetype !== 'application/pdf'
        ) {
            return cb(
                new Error('يجب رفع ملف PDF صالح.')
            );
        }

        cb(null, true);
    }
});

router.post(
    '/upload',
    auth,
    upload.single('pdf'),
    async (req, res) => {
        try {
            const owner = getOwner(req);

            if (!owner) {
                return res.status(401).json({
                    success: false,
                    message: 'تعذر تحديد المستخدم.'
                });
            }

            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    message: 'لم يتم اختيار ملف PDF.'
                });
            }

            const book = new Book({
                owner,
                title: req.body.title ||
                    path.basename(
                        req.file.originalname,
                        '.pdf'
                    ),
                author: req.body.author || '',
                file: 'uploads/books/' + req.file.filename,
                visibility: req.body.visibility === 'public'
                    ? 'public'
                    : 'private',
                status: 'processing',
                sizeBytes: req.file.size
            });

            await book.save();

            try {
                const result = await processBook(book);

                return res.status(201).json({
                    success: true,
                    message: 'تم رفع الكتاب ومعالجته.',
                    book: await Book.findById(book._id).lean(),
                    result
                });

            } catch (error) {
                return res.status(422).json({
                    success: false,
                    message: error.message,
                    book: await Book.findById(book._id).lean()
                });
            }

        } catch (error) {
            console.error('خطأ رفع الكتاب:', error);

            res.status(500).json({
                success: false,
                message: error.message
            });
        }
    }
);

/* =========================
   البحث في التعريفات والصفحات
========================= */

router.get('/search', auth, async (req, res) => {
    try {
        const owner = getOwner(req);

        const query = String(
            req.query.q || req.query.term || ''
        ).trim();

        if (!query) {
            return res.status(400).json({
                success: false,
                message: 'اكتب كلمة للبحث.'
            });
        }

        const normalized = normalize(query);

        const books = await Book.find({
            status: 'ready',
            $or: [
                { owner },
                { visibility: 'public' }
            ]
        }).select('_id title author file');

        const bookIds = books.map(book => book._id);

        const definitions = await Definition.find({
            book: { $in: bookIds },
            $or: [
                { normalizedTerm: normalized },
                { term: new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
                { definition: new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }
            ]
        })
            .populate('book', 'title author')
            .sort({ term: 1 })
            .limit(100)
            .lean();

        const pages = await BookPage.find({
            book: { $in: bookIds },
            textNorm: {
                $regex: query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
                $options: 'i'
            }
        })
            .populate('book', 'title author')
            .limit(50)
            .lean();

        res.json({
            success: true,
            query,
            definitions,
            pages,
            count: definitions.length,
            pagesCount: pages.length
        });

    } catch (error) {
        console.error('خطأ البحث:', error);

        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

/* =========================
   إعادة معالجة كتاب
========================= */

router.post('/:id/reindex', auth, async (req, res) => {
    try {
        const owner = getOwner(req);

        const book = await Book.findById(req.params.id);

        if (!book) {
            return res.status(404).json({
                success: false,
                message: 'الكتاب غير موجود.'
            });
        }

        const isAdmin =
            req.user?.role === 'admin' ||
            req.user?.isAdmin === true;

        if (
            String(book.owner) !== String(owner) &&
            !isAdmin
        ) {
            return res.status(403).json({
                success: false,
                message: 'ليس لديك صلاحية إعادة معالجة هذا الكتاب.'
            });
        }

        const result = await processBook(book);

        res.json({
            success: true,
            message: 'تمت إعادة معالجة الكتاب.',
            result
        });

    } catch (error) {
        res.status(422).json({
            success: false,
            message: error.message
        });
    }
});

/* =========================
   أخطاء رفع الملفات
========================= */

router.use((error, req, res, next) => {
    if (error instanceof multer.MulterError) {
        return res.status(400).json({
            success: false,
            message: error.message
        });
    }

    if (error) {
        return res.status(400).json({
            success: false,
            message: error.message || 'حدث خطأ.'
        });
    }

    next();
});

module.exports = router;
