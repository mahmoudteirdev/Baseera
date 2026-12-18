import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

const SITE_URL = 'https://baseera-app.vercel.app';
const SITE_TITLE = 'بصيرة · Baseerah — رحلتك في طلب العلم الشرعي';
const SITE_DESC =
  'منصة بصيرة التعليمية الإسلامية: قرآن كريم كامل مع التفسير والملاحظات الملوّنة، أكاديمية مراحل للعلوم الشرعية، مكتبة وصوتيات، أذكار ومواقيت صلاة واتجاه قبلة — مجانية وبلا إعلانات.';

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebApplication',
      '@id': `${SITE_URL}/#app`,
      name: 'بصيرة · Baseerah',
      url: SITE_URL,
      inLanguage: 'ar',
      applicationCategory: 'EducationalApplication',
      operatingSystem: 'Web, Android, iOS',
      isAccessibleForFree: true,
      description: SITE_DESC,
      keywords:
        'القرآن الكريم, تفسير القرآن, العلوم الشرعية, العقيدة, الفقه, الحديث, مواقيت الصلاة, القبلة, الأذكار, Islamic Academy, Quran',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
      sameAs: ['https://github.com/mahmoudteirdev/Baseera'],
    },
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#org`,
      name: 'بصيرة · Baseerah',
      url: SITE_URL,
      logo: `${SITE_URL}/og-image.png`,
      sameAs: ['https://github.com/mahmoudteirdev/Baseera'],
    },
  ],
};

/**
 * Web document shell (static rendering). The whole site is Arabic and right-to-left,
 * so `dir="rtl"` and `lang="ar"` are set on <html> for correct bidi, shaping and screen readers.
 */
export default function Root({ children }: PropsWithChildren) {
  const { headNodes, bodyNodes, htmlAttributes, bodyAttributes } = useServerDocumentContext();
  return (
    <html {...htmlAttributes} lang="ar" dir="rtl">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover" />
        <title>{SITE_TITLE}</title>
        <meta name="description" content={SITE_DESC} />
        <meta name="keywords" content="بصيرة, Baseerah, القرآن الكريم, تفسير, العقيدة, الفقه, الحديث, مواقيت الصلاة, الأذكار, القبلة, دفتر الفوائد, أكاديمية شرعية" />
        <meta name="theme-color" content="#145C4B" />
        <link rel="canonical" href={SITE_URL} />
        <link rel="alternate" type="text/plain" href={`${SITE_URL}/llms.txt`} title="Baseerah LLMs Guide" />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="بصيرة · Baseerah" />
        <meta property="og:url" content={SITE_URL} />
        <meta property="og:title" content={SITE_TITLE} />
        <meta property="og:description" content={SITE_DESC} />
        <meta property="og:image" content={`${SITE_URL}/og-image.png`} />
        <meta property="og:locale" content="ar_AR" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={SITE_TITLE} />
        <meta name="twitter:description" content={SITE_DESC} />
        <meta name="twitter:image" content={`${SITE_URL}/og-image.png`} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: css }} />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}

const css = `
html, body { background-color: #FAF8F2; }
@media (prefers-color-scheme: dark) { html, body { background-color: #0E2A25; } }
body { -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
input, textarea { font-family: inherit; outline: none; }
input:focus, textarea:focus, input:focus-visible, textarea:focus-visible { outline: none; }
*:focus:not(:focus-visible) { outline: none; }
[role="button"]:focus-visible, [role="tab"]:focus-visible, a:focus-visible { outline: 2px solid #145C4B; outline-offset: 2px; }
@media (prefers-color-scheme: dark) {
  [role="button"]:focus-visible, [role="tab"]:focus-visible, a:focus-visible { outline-color: #C4A66A; }
}
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; } }
`;
