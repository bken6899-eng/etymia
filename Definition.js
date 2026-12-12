
const mongoose = require('mongoose');

const DefinitionSchema = new mongoose.Schema({
  book: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Book',
    required: true,
    index: true
  },

  term: {
    type: String,
    required: true,
    trim: true,
    index: true
  },

  normalizedTerm: {
    type: String,
    required: true,
    index: true
  },

  language: {
    type: String,
    enum: ['ar', 'fr', 'en', 'other'],
    default: 'ar'
  },

  definitionType: {
    type: String,
    enum: ['linguistic', 'technical', 'both'],
    required: true,
    index: true
  },

  definition: {
    type: String,
    required: true
  },

  context: {
    type: String,
    default: ''
  },

  pdfPage: {
    type: Number,
    required: true
  },

  printedPage: {
    type: Number,
    default: null
  },

  sourceExcerpt: {
    type: String,
    default: ''
  },

  verified: {
    type: Boolean,
    default: false,
    index: true
  }

}, {
  timestamps: true
});

DefinitionSchema.index({
  book: 1,
  normalizedTerm: 1,
  definitionType: 1,
  pdfPage: 1
});

module.exports = mongoose.model(
  'Definition',
  DefinitionSchema
);
