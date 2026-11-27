import assert from 'node:assert/strict';
import {
  assertPublicUrl,
  isOzonHost,
  parseHtml,
  parseOzonPayload,
  parsePrice,
} from '../server/metadata.js';

assert.equal(parsePrice('89 990 ₽'), 89990);
assert.equal(parsePrice('1\u00a0299,00 ₽'), 1299);
assert.equal(parsePrice('12,900.50'), 12901);
assert.equal(parsePrice(54900), 54900);
assert.equal(parsePrice('цена не указана'), null);
console.log('PASS  разбор цен');

const html = `<!doctype html>
<html><head>
  <title>Страница товара — Маркет</title>
  <meta property="og:title" content="Диван «Стокгольм» &amp; подушки" />
  <meta property="og:image" content="/images/sofa.jpg" />
  <meta property="og:site_name" content="Маркет" />
  <meta property="og:description" content="Удобный диван для гостиной" />
  <meta property="product:price:amount" content="89 990" />
  <meta property="product:price:currency" content="RUB" />
</head><body><h1>Товар</h1></body></html>`;

const parsed = parseHtml(html, 'https://shop.example.com/product/123');
assert.equal(parsed.title, 'Диван «Стокгольм» & подушки');
assert.equal(parsed.imageUrl, 'https://shop.example.com/images/sofa.jpg');
assert.equal(parsed.gallery[0], 'https://shop.example.com/images/sofa.jpg');
assert.equal(parsed.price, 89990);
assert.equal(parsed.description, 'Удобный диван для гостиной');
assert.equal(parsed.currency, 'RUB');
assert.equal(parsed.sourceHost, 'shop.example.com');
assert.equal(parsed.provider, 'open-graph');
console.log('PASS  Open Graph и микроразметка');

const jsonLdHtml = `<html><head><title>Товар</title>
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Кресло Pella",
  "image": ["https://cdn.example.com/chair.png", "https://cdn.example.com/chair-2.png"],
  "description": "Мягкое кресло для гостиной",
  "additionalProperty": [
    { "@type": "PropertyValue", "name": "Материал", "value": "Велюр" },
    { "@type": "PropertyValue", "name": "Каркас", "value": "Дуб" }
  ],
  "offers": { "@type": "Offer", "price": "34990.00", "priceCurrency": "RUB" }
}
</script></head><body></body></html>`;

const jsonLdParsed = parseHtml(jsonLdHtml, 'https://market.example.com/item/42');
assert.equal(jsonLdParsed.title, 'Кресло Pella');
assert.equal(jsonLdParsed.gallery[0], 'https://cdn.example.com/chair.png');
assert.equal(jsonLdParsed.price, 34990);
assert.equal(jsonLdParsed.description, 'Мягкое кресло для гостиной');
assert.equal(jsonLdParsed.characteristics.length, 2);
console.log('PASS  JSON-LD Product/Offer, галерея и характеристики');

const ozonPayload = {
  widgetStates: {
    'webProductHeading-123': JSON.stringify({
      title: 'Робот-пылесос Ozon Clean X5',
      name: 'Робот-пылесос Ozon Clean X5',
    }),
    'webPrice-123': JSON.stringify({
      price: '54 990 ₽',
      cardPrice: '52 990 ₽',
      originalPrice: '79 990 ₽',
      unitPrice: '54 990 ₽/шт',
    }),
    'webGallery-123': JSON.stringify({
      coverImage: 'https://ir.ozon.com/cover.jpg',
      images: [
        { src: 'https://ir.ozon.com/cover.jpg' },
        { src: 'https://ir.ozon.com/side.jpg' },
      ],
    }),
    'webDescription-123': JSON.stringify({
      description: '<p>Мощный робот-пылесос с влажной уборкой и станцией самоочистки.</p>',
    }),
    'webCharacteristics-123': JSON.stringify({
      characteristics: [
        { name: 'Тип', values: [{ text: 'вертикальный' }] },
        { name: 'Мощность', value: '1200 Вт' },
      ],
    }),
    'webAspects-123': JSON.stringify({ name: 'Каталог' }),
  },
};

const ozon = parseOzonPayload(ozonPayload, 'https://www.ozon.ru/product/robot-pylesos-123/');
assert.equal(ozon.title, 'Робот-пылесос Ozon Clean X5');
assert.equal(ozon.price, 54990);
assert.equal(ozon.cardPrice, undefined);
assert.equal(ozon.originalPrice, 79990);
assert.equal(ozon.unitPrice, 54990);
assert.equal(ozon.gallery.length, 2);
assert.match(ozon.description, /робот-пылесос/i);
assert.equal(ozon.characteristics.length, 2);
assert.equal(ozon.provider, 'ozon-api');
assert.equal(ozon.sourceHost, 'ozon.ru');
console.log('PASS  Ozon API: цена, скидка, за штуку, галерея, описание и характеристики');

assert.equal(isOzonHost('www.ozon.ru'), true);
assert.equal(isOzonHost('ozon.ru'), true);
assert.equal(isOzonHost('notozon.ru'), false);
console.log('PASS  распознавание домена Ozon');

await assert.rejects(() => assertPublicUrl('http://127.0.0.1:8787/api/health'));
await assert.rejects(() => assertPublicUrl('http://localhost/'));
await assert.rejects(() => assertPublicUrl('http://169.254.169.254/latest/meta-data'));
await assert.rejects(() => assertPublicUrl('file:///etc/passwd'));
console.log('PASS  SSRF-защита отклоняет локальные и служебные адреса');

console.log('\nMetadata: все проверки пройдены');
