// npm run seed — ينشئ حساب المدير وبعض المصطلحات العامة التجريبية
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Word = require('../models/Word');

const WORDS = [
  { word: 'فلسفة', root: 'ف ل س ف', pos: 'اسم', tags: ['فلسفة'],
    definition: 'البحث العقلي المنهجي في أصول الوجود والمعرفة والقيم.',
    etymology: 'معرَّبة عن اليونانية φιλοσοφία (philosophía) أي «محبة الحكمة»، من φίλος «محب» + σοφία «حكمة»، وصلت إلى العربية عبر الترجمة (السريانية واليونانية).',
    translations: [{ lang: 'fr', word: 'philosophie', definition: 'Recherche rationnelle sur l’être, la connaissance et les valeurs.' }, { lang: 'en', word: 'philosophy', definition: 'Systematic rational inquiry into existence, knowledge and values.' }] },
  { word: 'تكنولوجيا', root: '', pos: 'اسم', tags: ['تكنولوجيا', 'علوم'],
    definition: 'التطبيق العلمي للمعرفة في ابتكار الأدوات والوسائل والأنظمة.',
    etymology: 'دخيلة عن اليونانية τέχνη (tékhnē) «صنعة، فن» + λογία (logía) «علم/دراسة»، عبر الفرنسية technologie والإنجليزية technology.',
    translations: [{ lang: 'fr', word: 'technologie' }, { lang: 'en', word: 'technology' }] },
  { word: 'عقل', root: 'ع ق ل', pos: 'اسم', tags: ['فلسفة'], synonyms: ['لبّ', 'نُهى'],
    definition: 'قوة الإدراك والتمييز والفهم عند الإنسان.',
    etymology: 'من الجذر (ع ق ل) الذي يدور حول معنى الربط والمنع، ومنه «عِقال البعير»؛ فالعقل يربط صاحبه عن الانفلات في القول والفعل.',
    translations: [{ lang: 'fr', word: 'raison' }, { lang: 'en', word: 'reason; intellect' }] },
  { word: 'علم', root: 'ع ل م', pos: 'اسم', tags: ['علوم'], synonyms: ['معرفة'],
    definition: 'إدراك الشيء على حقيقته، ثم صار اسماً للمعارف المنظَّمة.',
    etymology: 'من الجذر (ع ل م)؛ ويشاركه معنى العلامة والأثر المهتدى به، ومنه «العَلَم» و«العلامة».',
    translations: [{ lang: 'fr', word: 'science; savoir' }, { lang: 'en', word: 'knowledge; science' }] },
  { word: 'كتاب', root: 'ك ت ب', pos: 'اسم', tags: ['كتب'], synonyms: ['سِفر'],
    definition: 'مجموعة صحائف مكتوبة مجموعة في غلاف واحد.',
    etymology: 'من الجذر (ك ت ب) وأصله الجمع والضمّ، ومنه «الكتيبة» لاجتماع الجند؛ ثم خُصّ بالخط وتدوين الكلام.',
    translations: [{ lang: 'fr', word: 'livre' }, { lang: 'en', word: 'book' }] },
  { word: 'قلم', root: 'ق ل م', pos: 'اسم', tags: ['كتب'],
    definition: 'أداة الكتابة.',
    etymology: 'يُذكر أنها معرَّبة عن اليونانية κάλαμος (kálamos) «القصب» عبر الآرامية، وفي العربية اشتُقّ منها «قلّمَ» أي قطع وهذّب.',
    translations: [{ lang: 'fr', word: 'plume; calame' }, { lang: 'en', word: 'pen; reed pen' }] },
  { word: 'معجم', root: 'ع ج م', pos: 'اسم', tags: ['فقه اللغة'],
    definition: 'كتاب يجمع مفردات اللغة مرتّبة مع شرح معانيها.',
    etymology: 'من الجذر (ع ج م) الدال على الإبهام وعدم الإفصاح؛ و«أعجمتُ الكتاب» أزلتُ عجمته أي إبهامه، فالمعجم ما أُزيل إبهامه بالشرح.',
    translations: [{ lang: 'fr', word: 'dictionnaire; lexique' }, { lang: 'en', word: 'dictionary; lexicon' }] },
  { word: 'إتيميا', root: '', pos: 'اسم', tags: ['فقه اللغة'], synonyms: ['تأثيل'],
    definition: 'اسم هذه المنصة؛ من الجذر الإغريقي الدال على علم أصول الكلمات.',
    etymology: 'من اليونانية ἐτυμολογία (etymología): ἔτυμον (étymon) «المعنى الحقيقي/الأصل» + λόγος «علم، قول».',
    translations: [{ lang: 'fr', word: 'étymologie' }, { lang: 'en', word: 'etymology' }] },
];

(async () => {
  await mongoose.connect(process.env.MONGO_URI);

  const email = (process.env.ADMIN_EMAIL || '').toLowerCase();
  let admin = email && await User.findOne({ email });
  if (!admin && email && process.env.ADMIN_PASSWORD) {
    admin = await User.create({
      name: 'Admin', email, role: 'admin',
      passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 12),
    });
    console.log('✔ أُنشئ حساب المدير:', email);
  }

  for (const w of WORDS) {
    if (await Word.findOne({ word: w.word, visibility: 'public' })) continue;
    await Word.create({ ...w, owner: admin?._id, visibility: 'public' });
  }
  console.log('✔ المصطلحات التجريبية جاهزة (راجع صحتها قبل النشر)');
  await mongoose.disconnect();
})().catch(e => { console.error(e); process.exit(1); });
