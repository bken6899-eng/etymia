
'use strict';

const mongoose = require('mongoose');

const BookSchema = new mongoose.Schema({
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },

    title: {
        type: String,
        required: true,
        trim: true
    },

    author: {
        type: String,
        trim: true,
        default: ''
    },

    edition: {
        type: String,
        trim: true,
        default: ''
    },

    pageOffset: {
        type: Number,
        default: 0
    },

    pageCount: {
        type: Number,
        default: 0
    },

    definitionCount: {
        type: Number,
        default: 0
    },

    sizeBytes: {
        type: Number,
        default: 0
    },

    file: {
        type: String,
        default: ''
    },

    visibility: {
        type: String,
        enum: ['public', 'private'],
        default: 'private',
        index: true
    },

    status: {
        type: String,
        enum: ['processing', 'ready', 'failed'],
        default: 'processing',
        index: true
    },

    processingError: {
        type: String,
        default: ''
    }

}, {
    timestamps: true
});

BookSchema.index({
    visibility: 1,
    status: 1
});

BookSchema.index({
    owner: 1,
    status: 1
});

module.exports = mongoose.model('Book', BookSchema);
