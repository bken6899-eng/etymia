const mongoose = require('mongoose');

const PaymentSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  plan: { type: String, enum: ['pro', 'scholar'], required: true },
  amount: Number,
  currency: { type: String, default: 'dzd' },
  provider: { type: String, default: 'chargily' },
  status: { type: String, enum: ['pending', 'paid', 'failed'], default: 'pending' },
  providerRef: String,
  paidAt: Date,
}, { timestamps: true });

module.exports = mongoose.model('Payment', PaymentSchema);
