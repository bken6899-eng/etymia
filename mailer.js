const nodemailer = require('nodemailer');

let transporter = null;
if (process.env.SMTP_HOST) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: +process.env.SMTP_PORT || 587,
    secure: +process.env.SMTP_PORT === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
}

async function sendMail({ to, subject, html, text }) {
  if (!transporter) {
    console.log('\n[MAIL - dev mode, SMTP غير مضبوط]\nTo:', to, '\nSubject:', subject, '\n', text, '\n');
    return;
  }
  await transporter.sendMail({ from: process.env.MAIL_FROM, to, subject, html, text });
}

module.exports = { sendMail };
