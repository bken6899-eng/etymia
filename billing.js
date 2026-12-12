const router = require('express').Router();
const crypto = require('crypto');
const User = require('../models/User');
const Payment = require('../models/Payment');
const { auth, admin } = require('../middleware/auth');
const { PLANS, PLAN_DAYS } = require('../utils/plans');

const DAY = 86400000;

async function activate(userId, planId, days = PLAN_DAYS) {
  const u = await User.findById(userId);
  if (!u) return;
  // التمديد إن كان الاشتراك الحالي ما زال ساريًا من الباقة نفسها
  const base = u.plan === planId && u.planExpiresAt > new Date() ? u.planExpiresAt.getTime() : Date.now();
  u.plan = planId;
  u.planExpiresAt = new Date(base + days * DAY);
  await u.save();
}

router.get('/plans', (req, res) => res.json({ success: true, data: Object.values(PLANS) }));

router.post('/checkout', auth, async (req, res) => {
  const plan = PLANS[req.body?.plan];
  if (!plan || plan.id === 'free') return res.status(400).json({ success: false, message: 'باقة غير صالحة' });

  const pay = await Payment.create({
    user: req.user._id, plan: plan.id, amount: plan.priceDZD,
    provider: process.env.CHARGILY_SECRET_KEY ? 'chargily' : 'dev',
  });

  // وضع التجربة: تفعيل مباشر دون دفع
  if (!process.env.CHARGILY_SECRET_KEY) {
    if (process.env.DEV_FAKE_PAYMENTS !== 'true')
      return res.status(503).json({ success: false, message: 'بوابة الدفع غير مضبوطة' });
    pay.status = 'paid'; pay.paidAt = new Date(); await pay.save();
    await activate(req.user._id, plan.id);
    return res.json({ success: true, activated: true, message: 'تم تفعيل الباقة (وضع التجربة)' });
  }

  try {
    const app = process.env.APP_URL;
    const r = await fetch(`${process.env.CHARGILY_API_URL}/checkouts`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.CHARGILY_SECRET_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: plan.priceDZD, currency: 'dzd',
        description: `ETYMIA — ${plan.id}`,
        success_url: `${app}/?paid=1`, failure_url: `${app}/?paid=0`,
        webhook_endpoint: `${app}/api/billing/webhook`,
        locale: req.user.lang === 'ar' ? 'ar' : req.user.lang === 'fr' ? 'fr' : 'en',
        metadata: { paymentId: String(pay._id), userId: String(req.user._id), plan: plan.id },
      }),
    });
    const d = await r.json();
    if (!r.ok || !d.checkout_url) throw new Error(d.message || 'Chargily ' + r.status);
    pay.providerRef = d.id; await pay.save();
    res.json({ success: true, url: d.checkout_url });
  } catch (e) {
    console.error(e);
    pay.status = 'failed'; await pay.save();
    res.status(502).json({ success: false, message: 'تعذّر إنشاء جلسة الدفع' });
  }
});

// Webhook — يُركَّب في server.js بـ express.raw قبل express.json
async function webhook(req, res) {
  const secret = process.env.CHARGILY_SECRET_KEY || '';
  const sig = String(req.headers.signature || '');
  const expected = crypto.createHmac('sha256', secret).update(req.body).digest('hex');
  const ok = secret && sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  if (!ok) return res.sendStatus(403);

  try {
    const ev = JSON.parse(req.body.toString('utf8'));
    const md = ev?.data?.metadata || {};
    const pay = md.paymentId && await Payment.findById(md.paymentId);
    if (pay && pay.status === 'pending') {
      if (ev.type === 'checkout.paid') {
        pay.status = 'paid'; pay.paidAt = new Date(); await pay.save();
        await activate(pay.user, pay.plan);
      } else if (ev.type === 'checkout.failed' || ev.type === 'checkout.canceled' || ev.type === 'checkout.expired') {
        pay.status = 'failed'; await pay.save();
      }
    }
    res.sendStatus(200);
  } catch (e) { console.error(e); res.sendStatus(400); }
}

// المدير: منح باقة يدوياً (حوالة بنكية، تجربة، هدية...)
router.post('/admin/grant', auth, admin, async (req, res) => {
  const { email, plan, days } = req.body || {};
  const u = await User.findOne({ email: String(email || '').toLowerCase() });
  if (!u || !PLANS[plan]) return res.status(400).json({ success: false, message: 'مستخدم أو باقة غير صالحة' });
  await activate(u._id, plan, +days || PLAN_DAYS);
  res.json({ success: true, message: 'تم المنح' });
});

module.exports = { router, webhook };
