// الباقات — عدّل الأسعار والحدود كما تشاء (الأسعار هنا أمثلة فقط)
const PLANS = {
  free: {
    id: 'free', name: { ar: 'مجانية', fr: 'Gratuit', en: 'Free' },
    priceDZD: 0, aiPerMonth: 15, books: 1, maxMB: 15, extractPages: 5,
  },
  pro: {
    id: 'pro', name: { ar: 'احترافية', fr: 'Pro', en: 'Pro' },
    priceDZD: 1500, aiPerMonth: 300, books: 15, maxMB: 50, extractPages: 20,
  },
  scholar: {
    id: 'scholar', name: { ar: 'باحث', fr: 'Chercheur', en: 'Scholar' },
    priceDZD: 4000, aiPerMonth: 2000, books: 100, maxMB: 100, extractPages: 40,
  },
};

const PLAN_DAYS = 30;
const monthKey = () => new Date().toISOString().slice(0, 7);

// الباقة الفعلية (تعود للمجانية عند انتهاء الاشتراك)
function planOf(user) {
  const active = user.plan !== 'free' && user.planExpiresAt && user.planExpiresAt > new Date();
  return PLANS[active ? user.plan : 'free'] || PLANS.free;
}

function usageOf(user) {
  const m = monthKey();
  return user.usage && user.usage.month === m ? user.usage.ai : 0;
}

async function consumeAI(user) {
  const limit = planOf(user).aiPerMonth;
  if (!user.usage || user.usage.month !== monthKey()) user.usage = { month: monthKey(), ai: 0 };
  if (user.usage.ai >= limit) return false;
  user.usage.ai += 1;
  await user.save();
  return true;
}

async function refundAI(user) {
  if (user.usage && user.usage.ai > 0) { user.usage.ai -= 1; await user.save(); }
}

module.exports = { PLANS, PLAN_DAYS, planOf, usageOf, consumeAI, refundAI };
