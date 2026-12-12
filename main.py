
import os
import json
import hmac
import logging
from typing import List, Optional

import fitz
from dotenv import load_dotenv
from fastapi import FastAPI, UploadFile, File, Header, HTTPException
from pydantic import BaseModel, Field
from openai import OpenAI, OpenAIError


# ==========================================
# إعداد البيئة
# ==========================================

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

load_dotenv(
    os.path.join(BASE_DIR, ".env"),
    override=True
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s"
)

logger = logging.getLogger("etymia-ai")

API_KEY = os.getenv("OPENAI_API_KEY", "").strip()
INTERNAL_KEY = os.getenv("AI_INTERNAL_KEY", "").strip()
MODEL = os.getenv("AI_MODEL", "gpt-4.1-mini").strip()

client = (
    OpenAI(
        api_key=API_KEY,
        timeout=180.0,
        max_retries=2
    )
    if API_KEY else None
)


# ==========================================
# تطبيق FastAPI
# ==========================================

app = FastAPI(
    title="ETYMIA AI",
    version="2.2.0"
)


# ==========================================
# التحقق من المفاتيح
# ==========================================

def check_internal_key(value: Optional[str]):
    received = (value or "").strip()

    if not INTERNAL_KEY:
        logger.error("AI_INTERNAL_KEY is missing")

        raise HTTPException(
            status_code=503,
            detail="AI_INTERNAL_KEY غير مضبوط في ai_service/.env"
        )

    if not received or not hmac.compare_digest(
        received.encode("utf-8"),
        INTERNAL_KEY.encode("utf-8")
    ):
        logger.warning(
            "Internal authentication failed. Header received: %s",
            bool(received)
        )

        raise HTTPException(
            status_code=401,
            detail="مفتاح الخدمة الداخلي غير صحيح"
        )


def check_openai():
    if client is None:
        raise HTTPException(
            status_code=503,
            detail="OPENAI_API_KEY غير مضبوط في ai_service/.env"
        )


# ==========================================
# الصفحة الرئيسية
# ==========================================

@app.get("/")
def home():
    return {
        "success": True,
        "service": "ETYMIA AI",
        "version": "2.2.0"
    }


# ==========================================
# فحص الخدمة
# ==========================================

@app.get("/health")
def health():
    return {
        "ok": True,
        "service": "ETYMIA AI",
        "provider": "OpenAI",
        "model": MODEL,
        "llm": client is not None,
        "internal_key_configured": bool(INTERNAL_KEY)
    }


# ==========================================
# نماذج البيانات
# ==========================================

class PageItem(BaseModel):
    pdfPage: int = Field(ge=1)
    text: str


class ExtractRequest(BaseModel):
    pages: List[PageItem] = Field(default_factory=list)
    lang: str = "ar"


class AskRequest(BaseModel):
    question: str
    passages: List[str] = Field(default_factory=list)
    lang: str = "ar"


# ==========================================
# استخراج نصوص صفحات PDF
# ==========================================

def extract_page_text(document):
    pages = []

    for index, page in enumerate(document):
        text = (page.get_text("text") or "").strip()

        pages.append({
            "pdfPage": index + 1,
            "text": text
        })

    return pages


@app.post("/extract-pages")
async def extract_pages(
    file: UploadFile = File(...),
    x_internal_key: Optional[str] = Header(None)
):
    check_internal_key(x_internal_key)

    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="يجب اختيار ملف PDF"
        )

    content = await file.read()

    if not content:
        raise HTTPException(
            status_code=400,
            detail="ملف PDF فارغ"
        )

    if len(content) > 100 * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail="حجم ملف PDF يتجاوز 100 ميغابايت"
        )

    document = None

    try:
        document = fitz.open(
            stream=content,
            filetype="pdf"
        )

        if document.is_encrypted:
            raise HTTPException(
                status_code=400,
                detail="ملف PDF محمي بكلمة مرور"
            )

        pages = extract_page_text(document)

    except HTTPException:
        raise

    except Exception:
        logger.exception("PDF extraction failed")

        raise HTTPException(
            status_code=400,
            detail="تعذر قراءة ملف PDF. تحقق من سلامة الملف."
        )

    finally:
        if document is not None:
            document.close()

    non_empty = sum(
        1 for page in pages
        if len(page["text"]) >= 20
    )

    return {
        "ok": True,
        "pageCount": len(pages),
        "pagesWithText": non_empty,
        "pages": pages
    }


# ==========================================
# بناء تعليمات استخراج المصطلحات
# ==========================================

def build_prompt(page: PageItem, language: str):

    return f"""
أنت باحث أكاديمي متخصص في المعجمية والمصطلحية
واللسانيات والعلوم الإنسانية.

مهمتك استخراج المصطلحات والتعريفات من النص المقدم
لاستخدامها في منصة المعجم الرقمي الذكي ETYMIA.

القواعد:

1. استخرج المصطلحات الموجودة فعليًا في النص.
2. استخرج المصطلح عندما يقدم النص تعريفًا أو شرحًا له.
3. لا تخترع تعريفات من خارج النص.
4. لا تحول الكلمات العادية إلى مصطلحات دون مبرر.
5. ميّز بين التعريف اللغوي والتعريف الاصطلاحي.
6. استخدم linguistic للتعريف اللغوي.
7. استخدم technical للتعريف الاصطلاحي.
8. استخدم both إذا عرض النص المعنيين بوضوح.
9. احتفظ بالصياغة العلمية للتعريف قدر الإمكان.
10. اجعل sourceExcerpt مقتطفًا حرفيًا من النص.
11. لا تخترع اسم مؤلف أو كتاب أو رقم صفحة مطبوعة.
12. لا تستنتج رقم الصفحة المطبوعة من رقم صفحة PDF.
13. رقم pdfPage يجب أن يساوي رقم الصفحة المعطى.
14. إذا لم تجد تعريفًا واضحًا، أعد قائمة فارغة.
15. لا تكرر المصطلح نفسه دون سبب علمي.
16. أعد JSON صالحًا فقط دون Markdown.

لغة النص: {language}

رقم صفحة PDF: {page.pdfPage}

النص:

{page.text[:12000]}

أعد النتيجة وفق البنية التالية:

{{
    "definitions": [
        {{
            "term": "المصطلح",
            "definitionType": "linguistic",
            "definition": "التعريف المستخرج من النص",
            "context": "السياق العلمي",
            "sourceExcerpt": "مقتطف حرفي من النص",
            "pdfPage": {page.pdfPage}
        }}
    ]
}}
"""


# ==========================================
# استخراج التعريفات بواسطة OpenAI
# ==========================================

@app.post("/extract-terms")
def extract_terms(
    request: ExtractRequest,
    x_internal_key: Optional[str] = Header(None)
):
    check_internal_key(x_internal_key)
    check_openai()

    if not request.pages:
        return {
            "ok": True,
            "definitions": [],
            "processedPages": 0,
            "failedPages": [],
            "count": 0
        }

    language = request.lang or "ar"

    output = []
    processed_pages = 0
    failed_pages = []
    eligible_pages = 0

    for page in request.pages:

        text = (page.text or "").strip()

        if len(text) < 20:
            continue

        eligible_pages += 1

        try:
            response = client.chat.completions.create(
                model=MODEL,

                response_format={
                    "type": "json_object"
                },

                messages=[
                    {
                        "role": "system",
                        "content": (
                            "أنت مساعد معجمي أكاديمي متخصص. "
                            "استخرج التعريفات من النص المقدم فقط. "
                            "لا تخترع معلومات أو مراجع. "
                            "أعد JSON صالحًا."
                        )
                    },
                    {
                        "role": "user",
                        "content": build_prompt(page, language)
                    }
                ],

                temperature=0.1
            )

            raw = response.choices[0].message.content or "{}"

            data = json.loads(raw)

            definitions = data.get("definitions", [])

            if not isinstance(definitions, list):
                raise ValueError(
                    "استجابة AI لا تحتوي على قائمة definitions صحيحة"
                )

            processed_pages += 1

            for item in definitions:

                if not isinstance(item, dict):
                    continue

                term = str(
                    item.get("term", "")
                ).strip()

                definition = str(
                    item.get("definition", "")
                ).strip()

                kind = str(
                    item.get("definitionType", "")
                ).strip()

                if not term or not definition:
                    continue

                if kind not in (
                    "linguistic",
                    "technical",
                    "both"
                ):
                    continue

                excerpt = str(
                    item.get("sourceExcerpt", "")
                ).strip()

                context = str(
                    item.get("context", "")
                ).strip()

                output.append({
                    "term": term[:200],
                    "definitionType": kind,
                    "definition": definition[:5000],
                    "context": context[:2000],
                    "sourceExcerpt": excerpt[:500],
                    "pdfPage": page.pdfPage
                })

        except OpenAIError as error:

            logger.exception(
                "OpenAI error on PDF page %s",
                page.pdfPage
            )

            failed_pages.append({
                "pdfPage": page.pdfPage,
                "error": str(error)[:1000]
            })

        except (json.JSONDecodeError, ValueError, TypeError) as error:

            logger.exception(
                "Invalid AI response on PDF page %s",
                page.pdfPage
            )

            failed_pages.append({
                "pdfPage": page.pdfPage,
                "error": str(error)[:1000]
            })

        except Exception as error:

            logger.exception(
                "Unexpected extraction error on page %s",
                page.pdfPage
            )

            failed_pages.append({
                "pdfPage": page.pdfPage,
                "error": str(error)[:1000]
            })

    if eligible_pages > 0 and processed_pages == 0:

        raise HTTPException(
            status_code=502,
            detail={
                "message": "فشلت معالجة جميع صفحات المجموعة بواسطة OpenAI",
                "failedPages": failed_pages
            }
        )

    return {
        "ok": True,
        "definitions": output,
        "processedPages": processed_pages,
        "failedPages": failed_pages,
        "count": len(output)
    }


# ==========================================
# الإجابة عن أسئلة المستخدم من الكتب
# ==========================================

@app.post("/ask")
def ask(
    request: AskRequest,
    x_internal_key: Optional[str] = Header(None)
):
    check_internal_key(x_internal_key)
    check_openai()

    question = request.question.strip()

    if not question:
        raise HTTPException(
            status_code=400,
            detail="اكتب السؤال أولاً"
        )

    if not request.passages:
        return {
            "ok": True,
            "answer": "لا توجد نصوص موثقة للإجابة عن هذا السؤال."
        }

    context = "\n\n".join(
        str(passage)[:5000]
        for passage in request.passages[:10]
    )

    try:
        response = client.chat.completions.create(
            model=MODEL,

            messages=[
                {
                    "role": "system",
                    "content": (
                        "أنت مساعد بحث أكاديمي في منصة ETYMIA. "
                        "أجب اعتمادًا على النصوص المقدمة فقط. "
                        "لا تخترع تعريفات أو مراجع أو أرقام صفحات. "
                        "إذا لم تتضمن النصوص الإجابة فصرح بذلك."
                    )
                },
                {
                    "role": "user",
                    "content": (
                        f"السؤال:\n{question}\n\n"
                        f"اللغة:\n{request.lang}\n\n"
                        f"النصوص المستخرجة من الكتب:\n{context}"
                    )
                }
            ],

            temperature=0.2
        )

        answer = (
            response.choices[0].message.content or ""
        ).strip()

        return {
            "ok": True,
            "answer": answer
        }

    except OpenAIError:

        logger.exception("OpenAI ask request failed")

        raise HTTPException(
            status_code=502,
            detail="تعذر الاتصال بخدمة OpenAI للإجابة عن السؤال."
        )

    except Exception:

        logger.exception("Unexpected ask error")

        raise HTTPException(
            status_code=500,
            detail="حدث خطأ أثناء إنشاء الإجابة."
        )
