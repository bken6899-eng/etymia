// تطبيع النصوص للبحث — يجب أن يطابق دالة norm في ai_service/main.py تماماً
const DIAC = /[̀-ͯؐ-ًؚ-ٰٟۖ-ۭـ]/g;

function norm(s = '') {
  return String(s)
    .normalize('NFKD')
    .replace(DIAC, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const escapeRx = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = { norm, escapeRx };
