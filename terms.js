'use strict';
// 100 مفهوم: عربية|français|English
const LIST = `
اللغة|langue|language;الكلام|parole|speech;اللسان|idiome|tongue;اللفظ|vocable|utterance;المعنى|sens|meaning
الدلالة|signification|signification;الكلمة|mot|word;الجملة|phrase|sentence;الاسم|nom|noun;الفعل|verbe|verb
الحرف|lettre|letter;الصوت|son|sound;المقطع|syllabe|syllable;الصرف|morphologie|morphology;النحو|syntaxe|syntax
الإعراب|déclinaison|declension;الاشتقاق|dérivation|derivation;الجذر|racine|root;الوزن|schème|pattern;المعجم|dictionnaire|dictionary
المصطلح|terme|term;الترادف|synonymie|synonymy;التضاد|antonymie|antonymy;المشترك اللفظي|homonymie|homonymy;تعدد المعنى|polysémie|polysemy
التأثيل|étymologie|etymology;الدخيل|emprunt|loanword;اللهجة|dialecte|dialect;السياق|contexte|context;الخطاب|discours|discourse
النص|texte|text;البلاغة|rhétorique|rhetoric;الفصاحة|éloquence|eloquence;البيان|clarté|expression;البديع|ornement|embellishment
المعاني|stylistique sémantique|semantics of syntax;التشبيه|comparaison|simile;الاستعارة|métaphore|metaphor;الكناية|périphrase|periphrasis;المجاز|figure|trope
الحقيقة|sens propre|literal sense;الجناس|paronomase|paronomasia;الطباق|antithèse|antithesis;السجع|prose rimée|rhymed prose;الإيجاز|concision|brevity
الإطناب|amplification|amplification;الأسلوب|style|style;الأدب|littérature|literature;الشعر|poésie|poetry;النثر|prose|prose
القصيدة|poème|poem;البيت|vers|verse;العروض|métrique|prosody;البحر|mètre|meter;القافية|rime|rhyme
الإيقاع|rythme|rhythm;الغزل|poésie amoureuse|love poetry;المدح|panégyrique|panegyric;الهجاء|satire|satire;الرثاء|élégie|elegy
الفخر|jactance|boast;الزهد|ascétisme|asceticism;الملحمة|épopée|epic;المسرحية|pièce de théâtre|play;الرواية|roman|novel
القصة|nouvelle|short story;الأسطورة|mythe|myth;الحكاية|conte|tale;المثل|proverbe|proverb;الحكمة|sagesse|wisdom
الخطابة|art oratoire|oratory;الرسالة|épître|epistle;المقامة|séance|maqama;السيرة|biographie|biography;النقد|critique|criticism
المنهج|méthode|method;البحث|recherche|research;المصدر|source|source;المرجع|référence|reference;التهميش|annotation|footnoting
الاقتباس|citation|quotation;التحقيق|édition critique|critical edition;المخطوط|manuscrit|manuscript;الترجمة|traduction|translation;التعريب|arabisation|Arabization
العلم|science|knowledge;الفلسفة|philosophie|philosophy;المنطق|logique|logic;الجدل|dialectique|dialectic;القياس|analogie|analogy
التأويل|interprétation|interpretation;التفسير|exégèse|exegesis;الرمز|symbole|symbol;العلامة|signe|sign;اللسانيات|linguistique|linguistics
الفقرة|paragraphe|paragraph;العنوان|titre|title;المؤلف|auteur|author;القارئ|lecteur|reader;الفكرة|idée|idea
`;
// تعريفات مع مصادرها. كل نص يطابَق مع الطبعة قبل وسمه موثقاً (page: null)
const S = (kind, t, book, author, loc) => ({ kind, t, book, author, loc, page: null });
const DEFS = {
  'البلاغة': [
    S('L','البليغ: الفصيح يبلغ بعبارته كنه ضميره.','القاموس المحيط','الفيروزآبادي','مادة (بلغ)'),
    S('L','بلغ الشيءُ: وصل وانتهى.','لسان العرب','ابن منظور','مادة (بلغ)'),
    S('T','كل ما تبلِّغ به المعنى قلبَ السامع فتمكّنه في نفسه، مع صورة مقبولة ومعرض حسن.','كتاب الصناعتين','أبو هلال العسكري','باب حدّ البلاغة'),
    S('T','بلاغة الكلام: مطابقته لمقتضى الحال مع فصاحته.','الإيضاح في علوم البلاغة','الخطيب القزويني','المقدمة')],
  'الفصاحة': [
    S('L','الفاء والصاد والحاء أصل يدل على خلوص في شيء ونقاء من الشوب.','مقاييس اللغة','ابن فارس','مادة (فصح)'),
    S('L','عبارة عن الإبانة والظهور.','التعريفات','الشريف الجرجاني','باب الفاء'),
    S('T','فصاحة المفرد: خلوصه من تنافر الحروف والغرابة ومخالفة القياس.','الإيضاح','الخطيب القزويني','المقدمة')],
  'البيان': [
    S('L','ما بُيِّن به الشيء من الدلالة وغيرها.','لسان العرب','ابن منظور','مادة (بين)'),
    S('T','اسم جامع لكل شيء كشف لك قناع المعنى.','البيان والتبيين','الجاحظ','ج1'),
    S('T','علم يعرف به إيراد المعنى الواحد بطرق مختلفة في وضوح الدلالة عليه.','الإيضاح','الخطيب القزويني','علم البيان')],
  'المجاز': [
    S('L','الجيم والواو والزاي أصلان: قطع الشيء، ووسط الشيء.','مقاييس اللغة','ابن فارس','مادة (جوز)'),
    S('T','كل كلمة أريد بها غير ما وقعت له في وضع واضعها، لملاحظة بين الثاني والأول.','أسرار البلاغة','عبد القاهر الجرجاني','فصل المجاز')],
  'اللغة': [
    S('T','أصوات يعبّر بها كل قوم عن أغراضهم.','الخصائص','ابن جني','باب القول على اللغة'),
    S('T','عبارة المتكلم عن مقصوده.','المقدمة','ابن خلدون','فصل علوم اللسان')],
  'métaphore': [
    S('L','Figure par laquelle on transporte la signification propre d’un mot à une autre (sens résumé).','Dictionnaire de la langue française','É. Littré','s.v. métaphore'),
    S('T','Transport à une chose d’un nom qui en désigne une autre (paraphrase).','Poétique','Aristote','chap. 21')],
  'metaphor': [
    S('L','Use of a word in a sense it cannot literally bear (paraphrase).','A Dictionary of the English Language (1755)','Samuel Johnson','s.v. metaphor'),
    S('T','Giving a thing a name that belongs to something else (paraphrase).','Poetics','Aristotle','ch. 21')]
};
const TERMS = LIST.trim().split(/[;\n]+/).flatMap(row => {
  const [ar, fr, en] = row.split('|');
  return [[ar, 'ar'], [fr, 'fr'], [en, 'en']].map(([word, lang]) => ({
    word, lang, equivalents: [ar, fr, en].filter(w => w !== word), defs: DEFS[word] || []
  }));
});
module.exports = TERMS;