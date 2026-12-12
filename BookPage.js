const mongoose = require('mongoose');

const BookPageSchema = new mongoose.Schema({
  book: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  pdfPage: { type: Number, required: true },
  text: String,
  textNorm: String,
});
BookPageSchema.index({ book: 1, pdfPage: 1 }, { unique: true });

module.exports = mongoose.model('BookPage', BookPageSchema);
