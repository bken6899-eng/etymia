
require('dotenv').config();

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const readline = require('readline');
const User = require('../models/User');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const ask = question => new Promise(resolve => {
  rl.question(question, resolve);
});

async function main() {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error('MONGO_URI غير موجود في ملف .env');
    }

    await mongoose.connect(process.env.MONGO_URI);

    const name = (await ask('اسم المدير: ')).trim();
    const email = (await ask('بريد المدير: ')).trim().toLowerCase();
    const password = await ask('كلمة مرور المدير (8 أحرف على الأقل): ');

    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('الاسم أو البريد غير صالح');
    }

    if (password.length < 8) {
      throw new Error('كلمة المرور يجب أن تكون 8 أحرف على الأقل');
    }

    let user = await User.findOne({ email });

    if (user && user.role === 'admin') {
      throw new Error('هذا الحساب مدير بالفعل');
    }

    const passwordHash = await bcrypt.hash(password, 12);

    if (user) {
      user.name = name;
      user.passwordHash = passwordHash;
      user.role = 'admin';
      user.tokenVersion += 1;
      await user.save();
    } else {
      user = await User.create({
        name,
        email,
        passwordHash,
        role: 'admin',
        lang: 'ar'
      });
    }

    console.log('\nتم إنشاء حساب المدير بنجاح.');
    console.log('البريد:', user.email);
    console.log('الصلاحية:', user.role);
  } catch (error) {
    console.error('تعذر إنشاء المدير:', error.message);
    process.exitCode = 1;
  } finally {
    rl.close();
    await mongoose.disconnect().catch(() => {});
  }
}

main();
