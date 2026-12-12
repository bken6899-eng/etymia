
'use strict';

const mongoose = require('mongoose');

const DefinitionSchema = new mongoose.Schema({
  text: { type: String, default: '' },
  language: { type: String, default: 'ar' },
  source: { type: String, default: '' },
  author: { type: String, default: '' },
  book: { type: String, default: '' },
  page: { type: String, default: '' },
  verified: { type: Boolean, default: false }
}, { _id: false });

const ReferenceSchema = new mongoose.Schema({
  author: String,
  book: String,
  publisher: String,
  edition: String,
  volume: String,
  page: String,
  pdfPage: Number,
  entry: String,
  originalText: String,
  verified: { type: Boolean, default: false }
}, { _id: false });

const TermSchema = new mongoose.Schema({
  term: {
    ar: { type: String, required: true, index: true },
    fr: { type: String, default: '' },
    en: { type: String, default: '' }
  },

  root: { type: String, default: '' },
  category: { type: String, default: '' },
  field: { type: String, default: '' },

  wordType: { type: String, default: '' },

  alternatives: [String],
  keywords: [String],

  linguisticDefinitions: [DefinitionSchema],
  technicalDefinitions: [DefinitionSchema],

  translations: {
    ar: String,
    fr: String,
    en: String
  },

  synonyms: [String],
  antonyms: [String],
  singular: String,
  plural: String,
  derivatives: [String],
  relatedWords: [String],
  conjugations: [String],
  examples: [String],

  references: [ReferenceSchema],

  verificationStatus: {
    type: String,
    enum: ['pending', 'partially_verified', 'verified'],
    default: 'pending'
  },

  searchText: { type: String, default: '' }

}, { timestamps: true });

TermSchema.pre('save', function(next) {
  const parts = [
    this.term?.ar,
    this.term?.fr,
    this.term?.en,
    this.root,
    this.category,
    this.field,
    ...(this.alternatives || []),
    ...(this.keywords || []),
    ...(this.synonyms || []),
    ...(this.antonyms || []),
    ...(this.derivatives || []),
    ...(this.relatedWords || []),
    ...(this.linguisticDefinitions || []).map(x => x.text),
    ...(this.technicalDefinitions || []).map(x => x.text)
  ];

  this.searchText = parts.filter(Boolean).join(' ');
  next();
});

TermSchema.index({ searchText: 'text' });

module.exports = mongoose.models.Term ||
  mongoose.model('Term', TermSchema);
