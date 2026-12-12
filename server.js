
'use strict';

require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const app = express();

const PORT = Number(process.env.PORT) || 3000;
const MONGODB_URI = process.env.MONGODB_URI;

app.disable('x-powered-by');

app.use(helmet({
    contentSecurityPolicy: false
}));

app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({
    extended: true,
    limit: '20mb'
}));

app.use(express.static(
    path.join(__dirname, 'public')
));

app.use('/api/', rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false
}));

// ==================================
// ROUTES
// ==================================

const authRoutes = require('./routes/auth');
const dictionaryRoutes = require('./routes/dictionary');
const booksRoutes = require('./routes/books');
const wordsRoutes = require('./routes/words');

app.use('/api/auth', authRoutes);
app.use('/api/dictionary', dictionaryRoutes);
app.use('/api/books', booksRoutes);
app.use('/api/words', wordsRoutes);
app.use('/api/ai', require('./routes/ai'));
// ==================================
// HEALTH
// ==================================

app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        application: 'ETYMIA',
        database: mongoose.connection.readyState === 1
            ? 'connected'
            : 'disconnected',
        databaseName: mongoose.connection.name || null,
        time: new Date().toISOString()
    });
});

// ==================================
// HOMEPAGE
// ==================================

app.get('/', (req, res) => {
    res.sendFile(
        path.join(__dirname, 'public', 'index.html')
    );
});

// ==================================
// API 404
// ==================================

app.use('/api', (req, res) => {
    res.status(404).json({
        success: false,
        message: 'المسار غير موجود',
        path: req.originalUrl
    });
});

// ==================================
// ERROR HANDLER
// ==================================

app.use((error, req, res, next) => {
    console.error('ETYMIA ERROR:', error);

    if (res.headersSent) {
        return next(error);
    }

    res.status(error.status || 500).json({
        success: false,
        message: 'حدث خطأ في الخادم',
        error: process.env.NODE_ENV === 'development'
            ? error.message
            : undefined
    });
});

// ==================================
// MONGODB
// ==================================

mongoose.connection.on('connected', () => {
    console.log('MongoDB Atlas connected');
});

mongoose.connection.on('error', error => {
    console.error('MongoDB error:', error.message);
});

mongoose.connection.on('disconnected', () => {
    console.log('MongoDB disconnected');
});

async function connectDatabase() {
    if (!MONGODB_URI) {
        console.error('MONGODB_URI غير موجود في .env');
        return;
    }

    try {
        await mongoose.connect(MONGODB_URI, {
            serverSelectionTimeoutMS: 15000,
            connectTimeoutMS: 15000
        });

        console.log('تم الاتصال بقاعدة بيانات ETYMIA');
        console.log('Database:', mongoose.connection.name);

    } catch (error) {
        console.error('تعذر الاتصال بـ MongoDB:');
        console.error(error.message);
        console.log('البحث المحلي سيظل متاحاً.');
    }
}

// ==================================
// START SERVER
// ==================================

const server = app.listen(PORT, () => {
    console.log('');
    console.log('================================');
    console.log('       ETYMIA STARTED');
    console.log('================================');
    console.log(`Homepage: http://localhost:${PORT}`);
    console.log(`Health: http://localhost:${PORT}/api/health`);
    console.log(`Search: http://localhost:${PORT}/api/dictionary/search?q=بلاغة`);
    console.log(`Register: http://localhost:${PORT}/api/auth/register`);
    console.log(`Login: http://localhost:${PORT}/api/auth/login`);
    console.log('================================');
});

connectDatabase();

async function shutdown() {
    console.log('إيقاف ETYMIA...');

    server.close(async () => {
        await mongoose.disconnect();
        process.exit(0);
    });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);

module.exports = app;
