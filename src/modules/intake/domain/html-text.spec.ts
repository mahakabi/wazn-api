import { htmlToText } from './html-text';

describe('htmlToText', () => {
  it('puts the share caption first and drops scripts and tags', () => {
    const html = `<html><head><title>Fit Gym</title>
      <meta property="og:description" content="عرض اليوم الوطني: سنة بـ 1499 &amp; كود FIT20">
      <script>var price = 1;</script><style>.a{}</style></head>
      <body><h1>Offers</h1><p>3 months&nbsp;399 SAR</p></body></html>`;
    const text = htmlToText(html, 1000);
    expect(text.startsWith('Fit Gym\n\nعرض اليوم الوطني: سنة بـ 1499 & كود FIT20')).toBe(true);
    expect(text).toContain('3 months 399 SAR');
    expect(text).not.toContain('var price');
  });

  it('caps the length', () => {
    expect(htmlToText(`<p>${'a'.repeat(500)}</p>`, 100)).toHaveLength(100);
  });
});
