
'use strict';

const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

// تحميل ملف .env الموجود في جذر المشروع
dotenv.config({
  path: path.join(__dirname, '..', '.env'),
  override: true
});

const BASE = () => (
  process.env.AI_URL || 'http://127.0.0.1:8000'
).trim().replace(/\/+$/, '');

const KEY = () => {
  const key = (process.env.AI_INTERNAL_KEY || '').trim();

  if (!key) {
    throw new Error('AI_INTERNAL_KEY غير موجود في ملف .env الرئيسي');
  }

  return {
    'X-Internal-Key': key
  };
};

async function handle(response) {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const detail = data.detail;

    const message = typeof detail === 'string'
      ? detail
      : detail
        ? JSON.stringify(detail)
        : data.message || `AI service error: ${response.status}`;

    throw new Error(message);
  }

  return data;
}

async function post(endpoint, body) {
  const response = await fetch(`${BASE()}${endpoint}`, {
    method: 'POST',
    headers: {
      ...KEY(),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(300000)
  });

  return handle(response);
}

async function extractPages(filePath) {
  const buffer = await fs.promises.readFile(filePath);

  const form = new FormData();

  form.append(
    'file',
    new Blob([buffer], {
      type: 'application/pdf'
    }),
    path.basename(filePath)
  );

  const response = await fetch(`${BASE()}/extract-pages`, {
    method: 'POST',
    headers: KEY(),
    body: form,
    signal: AbortSignal.timeout(300000)
  });

  return handle(response);
}

async function extractTerms(pages, lang = 'ar') {
  if (!Array.isArray(pages)) {
    throw new Error('بيانات الصفحات غير صحيحة');
  }

  return post('/extract-terms', {
    pages,
    lang
  });
}

async function ask(question, passages, lang = 'ar') {
  return post('/ask', {
    question,
    passages,
    lang
  });
}

module.exports = {
  extractPages,
  extractTerms,
  ask
};
