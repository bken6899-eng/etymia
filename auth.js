const jwt = require('jsonwebtoken');
const User = require('../models/User');

async function loadUser(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return null;
  try {
    const p = jwt.verify(token, process.env.JWT_SECRET);
    const u = await User.findById(p.id);
    return u && u.tokenVersion === p.v ? u : null;
  } catch { return null; }
}

exports.auth = async (req, res, next) => {
  const u = await loadUser(req);
  if (!u) return res.status(401).json({ success: false, message: 'يلزم تسجيل الدخول' });
  req.user = u; next();
};

exports.optionalAuth = async (req, res, next) => {
  req.user = await loadUser(req); next();
};

exports.admin = (req, res, next) => {
  if (req.user?.role !== 'admin') return res.status(403).json({ success: false, message: 'للمدير فقط' });
  next();
};

exports.sign = u => jwt.sign({ id: u._id, v: u.tokenVersion }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES || '7d' });
