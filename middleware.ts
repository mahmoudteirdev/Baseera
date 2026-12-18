/**
 * Vercel Routing Middleware (Web Standard Request/Response, zero Next.js deps).
 * Serves clean Markdown when AI agents request `Accept: text/markdown` on `/` or missing routes,
 * while passing normal browser `Accept: text/html` requests straight through with `Vary: Accept`.
 */
const SITE_URL = 'https://baseera-app.vercel.app';

const HOME_MARKDOWN = `# بصيرة · Baseerah

منصة تعليمية إسلامية مجانية وبلا إعلانات، مبنية على الكتاب والسنة بفهم السلف الصالح (عربية RTL، متاحة على الويب وأندرويد وiOS).

- **الموقع:** ${SITE_URL}
- **المصدر وإصدارات Android APK:** https://github.com/mahmoudteirdev/Baseera
- **دليل الوكلاء والذكاء الاصطناعي (llms.txt):** ${SITE_URL}/llms.txt
- **خريطة الموقع (sitemap.xml):** ${SITE_URL}/sitemap.xml

## الأقسام الرئيسية

- **القرآن الكريم** (${SITE_URL}/quran): 114 سورة بالرسم العثماني (صفحات مصحف المدينة)، بحث فوري بدون تشكيل، 8 قرّاء، ملاحظات وتنبيهات ملوّنة، ختمة، وبصائر التوحيد.
- **ملاحظات وبصائر القرآن** (${SITE_URL}/quran/notes): فهرس موحّد وبحث ذكي للفوائد العقدية والتفسيرية والفقهية والمصطلحات.
- **بصائر التوحيد في القرآن** (${SITE_URL}/quran/tawheed-verses): 138 آية موثّقة في النفي والإثبات والبراهين العقلية والحصر والتنزيه وإبطال الشرك.
- **الأكاديمية الشرعية** (${SITE_URL}/academy): مراحل دراسية متدرجة في العقيدة والفقه والتفسير والحديث والسيرة واللغة العربية والأصول.
- **المكتبة والصوتيات** (${SITE_URL}/library): كتب ومجلدات موسوعية وتسجيلات علمية مع التوثيق المباشر إلى دفتر الفوائد.
- **بوابات التوحيد** (${SITE_URL}/tawheed): دراسة تفاعلية للقرآن والسنة ورد الشبهات وتثبيت المعرفة.
- **أسماء الله الحسنى** (${SITE_URL}/names): 104 أسماء ثابتة من القرآن وصحيح السنة مع البيان والدليل.
- **الصلاة والقبلة والأذكار** (${SITE_URL}/prayer): مواقيت الصلاة، بوصلة القبلة، والأذكار والأدعية والسنن الموثّقة.
- **دفتر الفوائد** (${SITE_URL}/account/notebook): تدوين وتعديل وبحث عربي مطبّع وإدراج الآيات ومشاركة الفوائد كنص أو بطاقة صورة.
`;

function notFoundMarkdown(pathname: string): string {
  return `# 404 — الصفحة غير موجودة (${pathname})

المسار المطلوب \`${pathname}\` غير متاح على منصة بصيرة.

روابط مفيدة:
- [الصفحة الرئيسية](${SITE_URL}/)
- [القرآن الكريم](${SITE_URL}/quran)
- [الأكاديمية](${SITE_URL}/academy)
- [دليل الموقع للوكلاء (llms.txt)](${SITE_URL}/llms.txt)
- [خريطة الموقع (sitemap.xml)](${SITE_URL}/sitemap.xml)
`;
}

export const config = {
  matcher: ['/((?!_expo/|assets/|favicon\\.ico|og-image\\.png|robots\\.txt|sitemap\\.xml|llms\\.txt).*)'],
};

export default async function middleware(request: Request): Promise<Response> {
  const accept = (request.headers.get('accept') || '').toLowerCase();
  const wantsMarkdown = accept.includes('text/markdown');
  const isProbe = request.headers.get('x-baseera-md-probe') === '1';

  if (!wantsMarkdown || isProbe) {
    return new Response(null, {
      headers: {
        'x-middleware-next': '1',
        vary: 'Accept',
      },
    });
  }

  const url = new URL(request.url);
  if (url.pathname === '/' || url.pathname === '') {
    return new Response(HOME_MARKDOWN, {
      status: 200,
      headers: {
        'content-type': 'text/markdown; charset=utf-8',
        'cache-control': 'public, max-age=300',
        vary: 'Accept',
      },
    });
  }

  try {
    const upstream = await fetch(url.toString(), {
      method: 'HEAD',
      headers: {
        accept: 'text/html',
        'x-baseera-md-probe': '1',
      },
    });
    if (upstream.status === 404) {
      return new Response(notFoundMarkdown(url.pathname), {
        status: 404,
        headers: {
          'content-type': 'text/markdown; charset=utf-8',
          vary: 'Accept',
        },
      });
    }
  } catch {
    // Fall through cleanly on upstream fetch errors
  }

  return new Response(null, {
    headers: {
      'x-middleware-next': '1',
      vary: 'Accept',
    },
  });
}
