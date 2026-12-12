
'use strict';

const API = '/api';
const TOKEN_KEY = 'etymia_token';
const IMPORT_KEY = 'etymia_books_imported';

const ROUTES = {
    login: '/auth/login',
    register: '/auth/register',
    logout: '/auth/logout',
    me: '/auth/me',
    forgot: '/auth/forgot',
    reset: '/auth/reset',
    words: '/words/search',
    stats: '/words/stats',
    books: '/books',
    publicBooks: '/library/public',
    uploadBook: '/library/upload',
    importBooks: '/library/import-existing',
    aiSearch: '/ai/search'
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function getToken() {
    try {
        return sessionStorage.getItem(TOKEN_KEY) || '';
    } catch {
        return '';
    }
}

function saveToken(token) {
    try {
        if (token) {
            sessionStorage.setItem(TOKEN_KEY, token);
        } else {
            sessionStorage.removeItem(TOKEN_KEY);
        }
    } catch (error) {
        console.warn('Token storage unavailable:', error);
    }
}

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[char]);
}

function getErrorMessage(data, status) {
    return data?.message ||
        data?.detail ||
        data?.error ||
        `حدث خطأ في الخادم (${status})`;
}

async function apiRequest(path, options = {}) {
    const headers = new Headers(options.headers || {});

    headers.set('Accept', 'application/json');

    if (options.body && !(options.body instanceof FormData)) {
        headers.set('Content-Type', 'application/json');
    }

    const token = getToken();

    if (token) {
        headers.set('Authorization', `Bearer ${token}`);
    }

    let response;

    try {
        response = await fetch(API + path, {
            ...options,
            headers
        });
    } catch {
        throw new Error(
            'تعذر الاتصال بالخادم. تأكد أن Node.js يعمل على المنفذ 3000.'
        );
    }

    const contentType = response.headers.get('content-type') || '';
    let data = {};

    if (contentType.includes('application/json')) {
        data = await response.json().catch(() => ({}));
    } else {
        const raw = await response.text().catch(() => '');
        data = { message: raw || 'استجابة غير متوقعة من الخادم.' };
    }

    if (!response.ok || data.success === false) {
        throw new Error(getErrorMessage(data, response.status));
    }

    return data;
}

function showToast(message) {
    const toast = $('#toast');

    if (!toast) {
        console.info(message);
        return;
    }

    toast.textContent = message;
    toast.classList.remove('hidden');

    clearTimeout(showToast.timer);

    showToast.timer = setTimeout(() => {
        toast.classList.add('hidden');
    }, 4000);
}

function showSearchStatus(message) {
    const status = $('#search-status');
    if (status) status.textContent = message;
}

function authMessage(message, isError = false) {
    const element = $('#auth-msg');
    if (!element) return;

    element.textContent = message;
    element.classList.toggle('error', isError);
}

function formValue(form, name) {
    return String(form.elements[name]?.value || '').trim();
}

function extractUser(response) {
    if (!response) return null;

    return response.user ||
        response.publicUser ||
        response.data?.user ||
        response.data?.publicUser ||
        (response.data?.email ? response.data : null) ||
        (response.email ? response : null);
}

function extractArray(response, possibleKeys = []) {
    if (Array.isArray(response)) return response;

    if (Array.isArray(response?.data)) return response.data;

    for (const key of possibleKeys) {
        if (Array.isArray(response?.[key])) return response[key];

        if (Array.isArray(response?.data?.[key])) {
            return response.data[key];
        }
    }

    return [];
}

/* ==========================================
   استيراد الكتب الموجودة في uploads/books
========================================== */

async function importExistingBooks(force = false) {
    if (!getToken()) return;

    if (document.documentElement.dataset.role !== 'admin') {
        return;
    }

    if (!force && sessionStorage.getItem(IMPORT_KEY) === 'yes') {
        return;
    }

    showSearchStatus(
        'جارٍ تجهيز لسان العرب والقاموس المحيط للبحث...'
    );

    try {
        const result = await apiRequest(ROUTES.importBooks, {
            method: 'POST'
        });

        console.log('ETYMIA books import:', result);

        if (result.success) {
            sessionStorage.setItem(IMPORT_KEY, 'yes');

            const details = (result.results || [])
                .map(item => {
                    if (!item.success) {
                        return `${item.filename || item.title}: ${item.message || 'فشل'}`;
                    }

                    return `${item.title}: ${item.pages} صفحة، ${item.definitions} تعريف`;
                })
                .join(' | ');

            showToast(result.message || 'انتهت معالجة الكتب.');

            if (details) {
                console.info('نتائج استيراد الكتب:', details);
            }

            loadPublicBooks().catch(console.warn);
            loadMyBooks().catch(console.warn);

            showSearchStatus(
                'تم تجهيز الكتب. يمكنك الآن البحث في محتواها.'
            );
        } else {
            throw new Error(result.message || 'لم تكتمل معالجة الكتب.');
        }

    } catch (error) {
        console.error('ETYMIA import error:', error);

        showSearchStatus(
            'تعذر تجهيز الكتب: ' + error.message
        );

        showToast('تعذر استيراد الكتب: ' + error.message);
    }
}

window.importExistingBooks = importExistingBooks;

/* ==========================================
   المصادقة
========================================== */

function showAuth(view = 'login') {
    const modal = $('#auth-modal');

    if (!modal) {
        showToast('نافذة تسجيل الدخول غير موجودة.');
        return;
    }

    modal.classList.remove('hidden');

    $$('form[data-view]', modal).forEach(form => {
        form.classList.toggle('hidden', form.dataset.view !== view);
    });

    authMessage('');

    if (view === 'reset') {
        const token = new URLSearchParams(
            window.location.search
        ).get('token');

        const tokenInput = $('[name="token"]', modal);

        if (tokenInput && token) {
            tokenInput.value = token;
        }
    }
}

function closeAuth() {
    $('#auth-modal')?.classList.add('hidden');
}

window.showAuth = showAuth;
window.closeAuth = closeAuth;

/* ==========================================
   واجهة المستخدم
========================================== */

function updateAuthUI(user) {
    const authArea = $('#auth-area');
    const userDashboard = $('#user-dashboard');
    const adminDashboard = $('#admin-dashboard');

    if (!user) {
        if (authArea) {
            authArea.innerHTML = `
                <button type="button" class="btn-outline"
                    onclick="showAuth('login')">
                    تسجيل الدخول
                </button>

                <button type="button" class="btn-cyan"
                    onclick="showAuth('register')">
                    إنشاء حساب
                </button>
            `;
        }

        userDashboard?.classList.add('hidden');
        adminDashboard?.classList.add('hidden');

        document.documentElement.dataset.loggedIn = 'false';
        document.documentElement.dataset.role = 'guest';

        $$('[data-admin-only]').forEach(element => {
            element.classList.add('hidden');
        });

        return;
    }

    const isAdmin = user.role === 'admin';

    if (authArea) {
        authArea.innerHTML = `
            <span class="header-user">
                ${escapeHTML(user.name || user.email || 'الباحث')}
            </span>

            <button type="button" class="btn-outline"
                onclick="document.getElementById('user-dashboard')?.scrollIntoView({behavior:'smooth'})">
                حسابي
            </button>

            <button type="button" class="btn-cyan"
                onclick="etymiaLogout()">
                خروج
            </button>
        `;
    }

    const userName = $('#user-name');
    const userEmail = $('#user-email');
    const userPlan = $('#user-plan');

    if (userName) {
        userName.textContent = user.name || 'الباحث';
    }

    if (userEmail) {
        userEmail.textContent = user.email || '';
    }

    if (userPlan) {
        userPlan.textContent = `الباقة: ${user.plan || 'free'}`;
    }

    userDashboard?.classList.remove('hidden');
    adminDashboard?.classList.toggle('hidden', !isAdmin);

    $$('[data-admin-only]').forEach(element => {
        element.classList.toggle('hidden', !isAdmin);
    });

    document.documentElement.dataset.loggedIn = 'true';
    document.documentElement.dataset.role = user.role || 'user';
}

/* ==========================================
   تحميل المستخدم الحالي
========================================== */

async function loadCurrentUser() {
    if (!getToken()) {
        updateAuthUI(null);
        return null;
    }

    try {
        const response = await apiRequest(ROUTES.me);
        const user = extractUser(response);

        if (!user) {
            throw new Error('لم تصل بيانات المستخدم من الخادم.');
        }

        updateAuthUI(user);

        loadMyBooks().catch(error => {
            console.warn('My books:', error.message);
        });

        return user;

    } catch (error) {
        console.warn('Current user:', error.message);

        saveToken('');
        updateAuthUI(null);

        return null;
    }
}

/* ==========================================
   الدخول والتسجيل واستعادة كلمة المرور
========================================== */

async function submitAuthForm(form) {
    const view = form.dataset.view;
    const email = formValue(form, 'email').toLowerCase();
    const password = formValue(form, 'password');

    const submitButton = $('button[type="submit"]', form);

    if (submitButton) {
        submitButton.disabled = true;
        submitButton.dataset.originalText = submitButton.textContent;
        submitButton.textContent = 'يرجى الانتظار...';
    }

    try {
        authMessage('جارٍ تنفيذ الطلب...');

        if (view === 'login' || view === 'register') {
            let response;

            if (view === 'login') {
                response = await apiRequest(ROUTES.login, {
                    method: 'POST',
                    body: JSON.stringify({ email, password })
                });
            } else {
                const name = formValue(form, 'name');

                response = await apiRequest(ROUTES.register, {
                    method: 'POST',
                    body: JSON.stringify({ name, email, password })
                });
            }

            const token = response.token || response.data?.token;

            if (token) {
                saveToken(token);

                const user = extractUser(response);

                let currentUser = user;

                if (currentUser) {
                    updateAuthUI(currentUser);
                } else {
                    currentUser = await loadCurrentUser();
                }

                closeAuth();

                showToast(
                    view === 'login'
                        ? 'تم تسجيل الدخول بنجاح.'
                        : 'تم إنشاء الحساب بنجاح.'
                );

                loadMyBooks().catch(console.warn);

                if (currentUser?.role === 'admin') {
                    await importExistingBooks();
                }

            } else if (view === 'register') {
                showAuth('login');
                authMessage('تم إنشاء الحساب. سجّل الدخول الآن.');
            } else {
                throw new Error('لم يُرجع الخادم رمز تسجيل الدخول.');
            }

            return;
        }

        if (view === 'forgot') {
            await apiRequest(ROUTES.forgot, {
                method: 'POST',
                body: JSON.stringify({ email })
            });

            authMessage(
                'إذا كان البريد مسجلًا، فستصلك تعليمات استعادة كلمة المرور.'
            );

            return;
        }

        if (view === 'reset') {
            const token =
                formValue(form, 'token') ||
                new URLSearchParams(window.location.search).get('token') ||
                '';

            if (!token) {
                throw new Error('رابط استعادة كلمة المرور غير مكتمل.');
            }

            await apiRequest(ROUTES.reset, {
                method: 'POST',
                body: JSON.stringify({ token, password })
            });

            form.reset();
            showAuth('login');

            authMessage(
                'تم تحديث كلمة المرور. يمكنك تسجيل الدخول الآن.'
            );

            return;
        }

    } catch (error) {
        console.error('Authentication:', error);
        authMessage(error.message, true);

    } finally {
        if (submitButton) {
            submitButton.disabled = false;

            submitButton.textContent =
                submitButton.dataset.originalText || 'إرسال';
        }
    }
}

function bindAuthForms() {
    $$('form[data-view]').forEach(form => {
        form.addEventListener('submit', event => {
            event.preventDefault();
            submitAuthForm(form);
        });
    });

    $('#auth-modal')?.addEventListener('click', event => {
        if (event.target.id === 'auth-modal') {
            closeAuth();
        }
    });

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') closeAuth();
    });
}

/* ==========================================
   تسجيل الخروج
========================================== */

async function etymiaLogout() {
    try {
        if (getToken()) {
            await apiRequest(ROUTES.logout, {
                method: 'POST'
            });
        }
    } catch (error) {
        console.warn('Logout:', error.message);
    }

    saveToken('');

    try {
        sessionStorage.removeItem(IMPORT_KEY);
    } catch {}

    updateAuthUI(null);

    const books = $('#my-books-list');

    if (books) {
        books.textContent = 'سجّل الدخول لعرض بيانات حسابك.';
    }

    showToast('تم تسجيل الخروج.');
}

window.etymiaLogout = etymiaLogout;

/* ==========================================
   كتب المستخدم
========================================== */

async function loadMyBooks() {
    const list = $('#my-books-list');

    if (!list) return;

    if (!getToken()) {
        list.textContent = 'سجّل الدخول لعرض كتبك.';
        return;
    }

    list.textContent = 'جارٍ تحميل الكتب...';

    try {
        const response = await apiRequest(ROUTES.books);
        const books = extractArray(response, ['books', 'items']);

        if (!books.length) {
            list.textContent = 'لا توجد كتب مرتبطة بحسابك.';
            return;
        }

        list.replaceChildren();

        books.forEach(book => {
            const item = document.createElement('div');
            item.className = 'result-source';

            const title = document.createElement('strong');
            title.textContent = book.title || 'كتاب بلا عنوان';

            const author = document.createElement('p');
            author.textContent = book.author || '';

            const pages = document.createElement('small');

            pages.textContent = book.pageCount
                ? `عدد الصفحات: ${book.pageCount}`
                : '';

            item.append(title, author, pages);
            list.appendChild(item);
        });

    } catch (error) {
        console.error('Books loading:', error);
        list.textContent = `تعذر تحميل الكتب: ${error.message}`;
    }
}

/* ==========================================
   عرض التعريفات المعجمية
========================================== */

function renderWordResults(words) {
    const section = $('#results-section');

    if (!section || !words.length) return;

    const heading = document.createElement('h3');
    heading.textContent = 'نتائج المعجم';

    section.appendChild(heading);

    words.forEach(word => {
        const card = document.createElement('article');
        card.className = 'result-card';

        const title = document.createElement('h3');

        title.textContent =
            word.word || word.term || word.title || 'مصطلح';

        card.appendChild(title);

        const fields = [
            ['الجذر', word.root],
            ['النوع', word.pos],
            ['المجال', word.field],
            ['التعريف', word.definition],
            ['التعريف اللغوي', word.linguisticDefinition],
            ['التعريف الاصطلاحي', word.technicalDefinition],
            ['الأصل والتأثيل', word.etymology],
            ['الشاهد', word.example]
        ];

        fields.forEach(([label, value]) => {
            if (!value) return;

            const paragraph = document.createElement('p');
            const strong = document.createElement('strong');

            strong.textContent = `${label}: `;

            paragraph.append(
                strong,
                document.createTextNode(value)
            );

            card.appendChild(paragraph);
        });

        if (Array.isArray(word.sources)) {
            word.sources.forEach(source => {
                const citation = document.createElement('p');
                citation.className = 'result-source';

                citation.textContent = [
                    source.bookTitle || source.title || 'مصدر معجمي',
                    source.author || '',
                    source.page ? `الصفحة ${source.page}` : '',
                    source.pdfPage ? `صفحة PDF ${source.pdfPage}` : ''
                ].filter(Boolean).join(' — ');

                card.appendChild(citation);
            });
        }

        section.appendChild(card);
    });
}

/* ==========================================
   عرض نتائج الكتب
========================================== */

function getDefinitionType(type) {
    const labels = {
        linguistic: 'التعريف اللغوي',
        technical: 'التعريف الاصطلاحي',
        both: 'تعريف لغوي واصطلاحي'
    };

    return labels[type] || 'نص من الكتاب';
}

function renderBookResults(response) {
    const section = $('#results-section');

    if (!section || !response) return;

    const results = extractArray(response, [
        'results',
        'matches',
        'definitions',
        'sources'
    ]);

    if (response.answer) {
        const answer = document.createElement('article');
        answer.className = 'result-card';

        const heading = document.createElement('h3');
        heading.textContent = 'إجابة من الكتب';

        const paragraph = document.createElement('p');
        paragraph.textContent = response.answer;

        answer.append(heading, paragraph);
        section.appendChild(answer);
    }

    if (results.length) {
        const heading = document.createElement('h3');

        heading.textContent = 'المصادر والشواهد من الكتب';

        section.appendChild(heading);
    }

    results.forEach(item => {
        const card = document.createElement('article');
        card.className = 'result-card';

        const citation = item.citation || {};
        const book = item.book || {};

        const title = document.createElement('h3');

        title.textContent =
            item.term || item.word || 'نتيجة البحث';

        const type = document.createElement('span');
        type.className = 'result-label';

        type.textContent = getDefinitionType(item.definitionType);

        card.append(title, type);

        if (item.definition) {
            const definition = document.createElement('p');

            definition.textContent = item.definition;

            card.appendChild(definition);
        }

        if (item.context) {
            const context = document.createElement('p');

            context.textContent = `السياق: ${item.context}`;

            card.appendChild(context);
        }

        if (item.sourceExcerpt || item.quote || item.excerpt) {
            const quote = document.createElement('blockquote');

            quote.textContent =
                item.sourceExcerpt || item.quote || item.excerpt;

            card.appendChild(quote);
        }

        const sourceBox = document.createElement('div');
        sourceBox.className = 'result-source';

        const sourceHeading = document.createElement('strong');
        sourceHeading.textContent = 'المصدر والتهميش';

        sourceBox.appendChild(sourceHeading);

        const sourceFields = [
            ['الكتاب', citation.bookTitle || item.bookTitle || book.title],
            ['المؤلف', citation.author || item.author || book.author],
            ['الطبعة', citation.edition || book.edition],
            ['صفحة PDF', citation.pdfPage || item.pdfPage],
            ['الصفحة المطبوعة', citation.printedPage]
        ];

        sourceFields.forEach(([label, value]) => {
            if (value === undefined || value === null || value === '') {
                return;
            }

            const paragraph = document.createElement('p');

            paragraph.textContent = `${label}: ${value}`;

            sourceBox.appendChild(paragraph);
        });

        if (sourceBox.children.length > 1) {
            card.appendChild(sourceBox);
        }

        const status = document.createElement('small');

        status.textContent = item.verified
            ? 'تمت مراجعة التعريف علميًا.'
            : 'مقتطف مستخرج آليًا ويحتاج إلى مراجعة علمية.';

        card.appendChild(status);

        section.appendChild(card);
    });

    if (!results.length && !response.answer) {
        const empty = document.createElement('p');

        empty.className = 'result-source';

        empty.textContent = response.message ||
            'لم نعثر على معلومات لهذه الكلمة في الكتب.';

        section.appendChild(empty);
    }

    if (response.aiWarning) {
        const warning = document.createElement('p');

        warning.className = 'result-source';
        warning.textContent = response.aiWarning;

        section.appendChild(warning);
    }
}

/* ==========================================
   البحث في المعجم والكتب
========================================== */

async function searchDictionary(query) {
    const q = String(query || '').trim();

    if (q.length < 2) {
        showSearchStatus('اكتب كلمة تتكون من حرفين على الأقل.');
        return;
    }

    const section = $('#results-section');

    if (section) {
        section.replaceChildren();
        section.classList.remove('hidden');
    }

    showSearchStatus('جارٍ البحث في المعجم والكتب...');

    let wordResults = [];
    let bookResponse = null;

    const errors = [];

    try {
        const response = await apiRequest(
            `${ROUTES.words}?q=${encodeURIComponent(q)}`
        );

        wordResults = extractArray(response, [
            'words',
            'results',
            'items'
        ]);

    } catch (error) {
        console.warn('Dictionary search:', error);
        errors.push(`المعجم: ${error.message}`);
    }

    if (getToken()) {
        try {
            const lang =
                document.documentElement.lang || 'ar';

            bookResponse = await apiRequest(ROUTES.aiSearch, {
                method: 'POST',
                body: JSON.stringify({ q, lang })
            });

        } catch (error) {
            console.warn('Book search:', error);
            errors.push(`الكتب: ${error.message}`);
        }
    }

    renderWordResults(wordResults);

    if (bookResponse) {
        renderBookResults(bookResponse);
    }

    if (!getToken()) {
        const loginCard = document.createElement('article');

        loginCard.className = 'result-card';

        const heading = document.createElement('h3');
        heading.textContent = 'البحث في الكتب المنشورة';

        const paragraph = document.createElement('p');

        paragraph.textContent =
            'سجّل الدخول للوصول إلى التعريفات والمقتطفات من كتب ETYMIA.';

        const button = document.createElement('button');

        button.type = 'button';
        button.className = 'btn-cyan';
        button.textContent = 'تسجيل الدخول';

        button.addEventListener('click', () => showAuth('login'));

        loginCard.append(heading, paragraph, button);

        section?.appendChild(loginCard);
    }

    const bookCount = bookResponse
        ? extractArray(bookResponse, [
            'results',
            'matches',
            'definitions',
            'sources'
        ]).length
        : 0;

    const hasAnswer = Boolean(bookResponse?.answer);
    const total = wordResults.length + bookCount;

    if (total > 0 || hasAnswer) {
        showSearchStatus(
            `اكتمل البحث. نتائج المعجم: ${wordResults.length}، نتائج الكتب: ${bookCount}.`
        );
    } else if (errors.length) {
        showSearchStatus(errors.join(' — '));
    } else {
        showSearchStatus(
            bookResponse?.message ||
            'لم نعثر على معلومات لهذه الكلمة في المصادر المتاحة.'
        );
    }
}

function bindSearch() {
    $('#search-form')?.addEventListener('submit', event => {
        event.preventDefault();

        searchDictionary($('#search-input')?.value);
    });
}

function quickSearch(word) {
    const input = $('#search-input');

    if (!input) return;

    input.value = word;

    $('#search-form')?.requestSubmit();
}

window.quickSearch = quickSearch;
window.searchDictionary = searchDictionary;

/* ==========================================
   الكتب المنشورة
========================================== */

async function loadPublicBooks() {
    const list = $('#public-books-list');

    if (!list || !getToken()) return;

    list.textContent = 'جارٍ تحميل الكتب المنشورة...';

    try {
        const response = await apiRequest(ROUTES.publicBooks);

        const books = extractArray(response, [
            'books',
            'items'
        ]);

        list.replaceChildren();

        if (!books.length) {
            list.textContent = 'لا توجد كتب منشورة حاليًا.';
            return;
        }

        books.forEach(book => {
            const item = document.createElement('div');
            item.className = 'result-source';

            const title = document.createElement('strong');
            title.textContent = book.title || 'كتاب';

            const author = document.createElement('p');
            author.textContent = book.author || '';

            item.append(title, author);

            list.appendChild(item);
        });

    } catch (error) {
        list.textContent = `تعذر تحميل الكتب: ${error.message}`;
    }
}

/* ==========================================
   رفع الكتب - المدير فقط
========================================== */

async function uploadAdminBook(form) {
    if (document.documentElement.dataset.role !== 'admin') {
        showToast('هذه العملية مخصصة للمدير.');
        return;
    }

    const fileInput = form.elements.pdf;
    const file = fileInput?.files?.[0];

    if (!file) {
        showToast('اختر ملف PDF أولًا.');
        return;
    }

    const formData = new FormData();

    formData.append('pdf', file);
    formData.append('title', formValue(form, 'title'));
    formData.append('author', formValue(form, 'author'));
    formData.append('edition', formValue(form, 'edition'));

    formData.append(
        'visibility',
        formValue(form, 'visibility') || 'private'
    );

    formData.append(
        'lang',
        document.documentElement.lang || 'ar'
    );

    const button = $('button[type="submit"]', form);

    if (button) {
        button.disabled = true;
        button.textContent = 'جارٍ رفع الكتاب ومعالجته...';
    }

    try {
        const result = await apiRequest(ROUTES.uploadBook, {
            method: 'POST',
            body: formData
        });

        showToast(
            `اكتملت معالجة الكتاب. عدد التعريفات: ${result.extractedDefinitions ?? 0}`
        );

        form.reset();

        loadMyBooks().catch(console.warn);
        loadPublicBooks().catch(console.warn);

    } catch (error) {
        showToast(`تعذرت معالجة الكتاب: ${error.message}`);

        console.error('Book upload:', error);

    } finally {
        if (button) {
            button.disabled = false;
            button.textContent = 'رفع الكتاب ومعالجته';
        }
    }
}

function bindAdminUpload() {
    const form = $('#admin-book-form');

    if (!form) return;

    form.addEventListener('submit', event => {
        event.preventDefault();

        uploadAdminBook(form);
    });
}

/* ==========================================
   الإحصائيات
========================================== */

async function loadStats() {
    try {
        const response = await apiRequest(ROUTES.stats);

        const stats = response.data || response.stats || response;

        const words = $('#stat-words');
        const roots = $('#stat-roots');

        if (words) {
            words.textContent =
                Number(stats.words || 0).toLocaleString();
        }

        if (roots) {
            roots.textContent =
                Number(stats.roots || 0).toLocaleString();
        }

    } catch (error) {
        console.warn('Statistics:', error.message);

        if ($('#stat-words')) {
            $('#stat-words').textContent = '—';
        }

        if ($('#stat-roots')) {
            $('#stat-roots').textContent = '—';
        }
    }
}

/* ==========================================
   اللغة
========================================== */

function syncLanguage() {
    const select = $('#lang-select');

    if (!select) return;

    const current = document.documentElement.lang || 'ar';

    select.value = ['ar', 'fr', 'en'].includes(current)
        ? current
        : 'ar';
}

/* ==========================================
   بدء التطبيق
========================================== */

document.addEventListener('DOMContentLoaded', async () => {
    bindSearch();
    bindAuthForms();
    bindAdminUpload();
    syncLanguage();

    await Promise.allSettled([
        loadStats(),
        loadCurrentUser()
    ]);

    if (getToken()) {
        loadPublicBooks().catch(console.warn);

        if (document.documentElement.dataset.role === 'admin') {
            await importExistingBooks();
        }
    }

    const resetToken = new URLSearchParams(
        window.location.search
    ).get('token');

    if (resetToken) {
        showAuth('reset');

        const tokenInput = $('#auth-modal [name="token"]');

        if (tokenInput) {
            tokenInput.value = resetToken;
        }
    }
});
