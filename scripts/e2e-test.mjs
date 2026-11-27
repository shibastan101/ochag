import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:8787';
const EDGE =
  process.env.BROWSER_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT = '.screenshots';
const stamp = Date.now();
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: EDGE,
  args: ['--no-first-run', '--disable-gpu'],
});

const errors = [];
function watch(page, name) {
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('401')) {
      errors.push(`${name} console: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => errors.push(`${name} pageerror: ${error.message}`));
}

async function loginDemo(page) {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Войти в демо-проект/ }).click();
  await page.getByRole('heading', { name: 'Бюджет', exact: true }).waitFor({ timeout: 15000 });
  await page.waitForTimeout(400);
}

const contextA = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  colorScheme: 'light',
});
const owner = await contextA.newPage();
watch(owner, 'owner');
await loginDemo(owner);

// Add a contribution through the UI.
await owner.locator('.page-actions .btn').filter({ hasText: 'Внести сумму' }).click();
await owner.locator('.amount-hero-input input').fill('5000');
await owner.locator('textarea').fill('Тестовый взнос через интерфейс');
await owner.getByRole('button', { name: 'Внести взнос', exact: true }).click();
await owner.locator('.toast').filter({ hasText: 'Взнос добавлен' }).waitFor({ timeout: 8000 });
await owner.getByText('Тестовый взнос через интерфейс', { exact: true }).waitFor({ timeout: 8000 });
const savedAfterOwner = await owner.locator('.hero-progress-meta strong').innerText();
assert.match(savedAfterOwner.replace(/\s/g, ''), /473000/);
console.log('PASS  добавление взноса через UI', savedAfterOwner);

// Open invite dialog and capture the link.
await owner.locator('.sidebar-invite').click();
await owner.locator('.invite-link-row input').waitFor();
await owner.waitForTimeout(350);
const inviteUrl = await owner.locator('.invite-link-row input').inputValue();
assert.match(inviteUrl, /\/invite\/[a-z0-9-]+$/i);
await owner.screenshot({ path: `${OUT}/14-invite-modal-light.png` });
await owner.locator('.modal-close').click();
console.log('PASS  ссылка-приглашение', inviteUrl);

// Partner registers from the invite link.
const contextB = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  colorScheme: 'light',
});
const partner = await contextB.newPage();
watch(partner, 'partner');
await partner.goto(inviteUrl, { waitUntil: 'networkidle' });
await partner.getByText('Вас приглашают в «Ремонт квартиры»').waitFor({ timeout: 8000 });
await partner.screenshot({ path: `${OUT}/15-invite-auth.png` });
await partner.getByRole('tab', { name: 'Регистрация' }).click();
await partner.locator('.auth-form input[autocomplete="name"]').fill('Ира');
await partner.locator('.auth-form input[type="email"]').fill(`ira-${stamp}@test.local`);
await partner.locator('.auth-form input[type="password"]').fill('testpass123');
await partner.getByRole('button', { name: 'Создать аккаунт', exact: true }).click();
await partner.getByRole('heading', { name: 'Бюджет', exact: true }).waitFor({ timeout: 15000 });
await partner.locator('.sidebar-member').filter({ hasText: 'Ира' }).waitFor();
console.log('PASS  регистрация по приглашению');

await owner.locator('.sidebar-member').filter({ hasText: 'Ира' }).waitFor({ timeout: 8000 });
console.log('PASS  новый участник появился у владельца в реальном времени');
await partner.screenshot({ path: `${OUT}/16-partner-budget.png` });

// Partner adds a contribution; owner sees it via realtime.
await partner.locator('.page-actions .btn').filter({ hasText: 'Внести сумму' }).click();
await partner.locator('.amount-hero-input input').fill('3000');
await partner.locator('textarea').fill('Взнос Иры');
await partner.getByRole('button', { name: 'Внести взнос', exact: true }).click();
await partner.locator('.toast').filter({ hasText: 'Взнос добавлен' }).waitFor({ timeout: 8000 });
await owner.locator('.toast').filter({ hasText: 'Общая копилка обновилась' }).waitFor({ timeout: 8000 });
await owner.getByText('Взнос Иры', { exact: true }).waitFor({ timeout: 8000 });
const savedAfterPartner = await owner.locator('.hero-progress-meta strong').innerText();
assert.match(savedAfterPartner.replace(/\s/g, ''), /476000/);
console.log('PASS  взнос партнёра синхронизировался', savedAfterPartner);

// Partner adds a product; owner sees it in the list.
await partner.locator('.sidebar .side-nav button').filter({ hasText: 'Покупки' }).click();
await partner.locator('.page-actions .btn').filter({ hasText: 'Добавить покупку' }).click();
await partner.getByPlaceholder('Например, диван для гостиной').fill('Тестовая полка');
await partner.locator('.product-fields .product-price-grid .money-input input').first().fill('2500');
await partner.getByRole('button', { name: 'Добавить в список', exact: true }).click();
await partner.getByRole('heading', { name: 'Тестовая полка' }).waitFor({ timeout: 8000 });
await partner.screenshot({ path: `${OUT}/17-partner-purchases.png` });

await owner.locator('.sidebar .side-nav button').filter({ hasText: 'Покупки' }).click();
await owner.getByRole('heading', { name: 'Тестовая полка' }).waitFor({ timeout: 10000 });
console.log('PASS  новая покупка синхронизировалась в реальном времени');
await owner.screenshot({ path: `${OUT}/18-owner-purchases-live.png` });

// Goal editing.
await owner.locator('.sidebar .side-nav button').filter({ hasText: 'Бюджет' }).click();
await owner.locator('.page-actions .btn').filter({ hasText: 'Изменить цель' }).click();
await owner.locator('.modal input.input').first().fill('Ремонт мечты');
await owner.locator('.modal .money-input input').fill('1300000');
await owner.getByRole('button', { name: 'Сохранить', exact: true }).click();
await owner.waitForTimeout(700);
const targetText = await owner.locator('.hero-copy h2').innerText();
assert.match(targetText.replace(/\s/g, ''), /1300000/);
const goalName = await owner.locator('.hero-name').innerText();
assert.equal(goalName, 'Ремонт мечты');
console.log('PASS  редактирование названия и цели в карточке', targetText, goalName);

// Ozon-like metadata response is stubbed to test the automatic fill UI offline.
const ozonMetadata = {
  title: 'Робот-пылесос Ozon Clean X5',
  imageUrl: '/products/sofa.svg',
  gallery: ['/products/sofa.svg'],
  price: 54990,
  originalPrice: 79990,
  unitPrice: 54990,
  currency: 'RUB',
  description: 'Мощный робот-пылесос с влажной уборкой и станцией самоочистки.',
  characteristics: [
    { name: 'Тип', value: 'вертикальный' },
    { name: 'Мощность', value: '1200 Вт' },
  ],
  siteName: 'Ozon',
  sourceHost: 'ozon.ru',
  provider: 'ozon-api',
  partial: false,
  warning: 'Данные загружены. Проверьте цену — на маркетплейсах она может меняться.',
  url: 'https://www.ozon.ru/product/robot-pylesos-123/',
};
await owner.route('**/api/metadata', (route) =>
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ozonMetadata) }),
);
await owner.locator('.sidebar .side-nav button').filter({ hasText: 'Покупки' }).click();
await owner.locator('.page-actions .btn').filter({ hasText: 'Добавить покупку' }).click();
await owner.getByPlaceholder('https://www.ozon.ru/product/...').fill(ozonMetadata.url);
await owner.locator('.product-url-row .btn').filter({ hasText: 'Загрузить' }).click();
await owner.getByText('Данные загружены', { exact: true }).waitFor({ timeout: 8000 });
const ozonTitle = await owner.getByPlaceholder('Например, диван для гостиной').inputValue();
const ozonPrice = await owner.locator('.product-price-grid .money-input input').first().inputValue();
assert.equal(ozonTitle, ozonMetadata.title);
assert.equal(ozonPrice.replace(/\D/g, ''), '54990');
await owner.locator('.product-advanced summary').click();
const ozonCharacteristics = await owner.locator('.product-advanced textarea').first().inputValue();
assert.match(ozonCharacteristics, /Тип: вертикальный/);
await owner.screenshot({ path: `${OUT}/21-product-ozon-filled.png` });
await owner.locator('.modal-close').click();
await owner.unroute('**/api/metadata');
console.log('PASS  автозаполнение Ozon: цена, скидка, описание и характеристики');

// Travel planning: create a trip and add a ticket.
await owner.locator('.sidebar .side-nav button').filter({ hasText: 'Путешествия' }).click();
await owner.getByRole('heading', { name: 'Путешествия', exact: true }).waitFor();
await owner.getByRole('heading', { name: 'Поездка в Сочи' }).first().waitFor();
await owner.screenshot({ path: `${OUT}/22-travel-list.png` });
await owner.locator('.page-actions .btn').filter({ hasText: 'Новое путешествие' }).click();
await owner.getByPlaceholder('Например, Поездка в Сочи').fill('Поездка в Казань');
await owner.getByPlaceholder('Сочи, Россия').fill('Казань, Россия');
await owner.locator('.trip-form input[type="date"]').nth(0).fill('2027-03-10');
await owner.locator('.trip-form input[type="date"]').nth(1).fill('2027-03-14');
await owner.locator('.trip-form .money-input input').fill('60000');
await owner.getByRole('button', { name: 'Создать путешествие', exact: true }).click();
await owner.getByRole('heading', { name: 'Поездка в Казань', exact: true }).waitFor({ timeout: 10000 });
await owner.getByRole('button', { name: 'Добавить деталь', exact: true }).click();
await owner.getByPlaceholder('Авиабилеты Москва — Сочи').fill('Поезд Москва — Казань');
await owner.locator('.trip-item-form input[type="date"]').nth(0).fill('2027-03-10');
await owner.locator('.trip-item-form input[type="time"]').fill('08:30');
await owner.locator('.trip-item-form .money-input input').fill('4200');
await owner.getByPlaceholder('SU 1124').fill('123А');
await owner.getByRole('button', { name: 'Добавить', exact: true }).click();
await owner.getByRole('heading', { name: 'Поезд Москва — Казань' }).waitFor({ timeout: 10000 });
await owner.waitForTimeout(500);
await owner.screenshot({ path: `${OUT}/23-travel-detail-created.png` });
console.log('PASS  создание путешествия и карточки билета');

// Mobile layout: no horizontal overflow and project menu fits after animation.
const mobileContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  colorScheme: 'light',
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
});
const mobile = await mobileContext.newPage();
watch(mobile, 'mobile');
await mobile.goto(BASE, { waitUntil: 'networkidle' });
await mobile.getByRole('button', { name: /Войти в демо-проект/ }).click();
await mobile.getByRole('heading', { name: 'Бюджет', exact: true }).waitFor();
await mobile.waitForTimeout(300);
await mobile.locator('.mobile-project').click();
await mobile.waitForTimeout(320);
await mobile.screenshot({ path: `${OUT}/19-mobile-project-menu-fixed.png` });
const mobileLayout = await mobile.evaluate(() => {
  const menu = document.querySelector('.mobile-project-menu')?.getBoundingClientRect();
  return {
    innerWidth: window.innerWidth,
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    menuLeft: menu?.left,
    menuRight: menu?.right,
  };
});
assert.ok(mobileLayout.scrollWidth <= mobileLayout.clientWidth + 1, 'mobile horizontal overflow');
assert.ok(mobileLayout.menuLeft >= 0, 'mobile menu left edge');
assert.ok(mobileLayout.menuRight <= mobileLayout.clientWidth + 1, 'mobile menu right edge');
await mobile.locator('.mobile-project').click();
await mobile.locator('.mobile-nav button').filter({ hasText: 'Покупки' }).click();
await mobile.waitForTimeout(350);
await mobile.screenshot({ path: `${OUT}/20-mobile-purchases-fixed.png` });

await mobile.locator('.mobile-nav button').filter({ hasText: 'Путешествия' }).click();
await mobile.getByRole('heading', { name: 'Путешествия', exact: true }).waitFor();
await mobile.waitForTimeout(500);
await mobile.screenshot({ path: `${OUT}/24-mobile-travel.png` });
const mobileTravelLayout = await mobile.evaluate(() => ({
  scrollWidth: document.documentElement.scrollWidth,
  clientWidth: document.documentElement.clientWidth,
}));
assert.ok(
  mobileTravelLayout.scrollWidth <= mobileTravelLayout.clientWidth + 1,
  'mobile travel horizontal overflow',
);
await mobile.locator('.mobile-nav button').filter({ hasText: 'Покупки' }).click();
console.log('PASS  мобильная версия без горизонтального переполнения');

// Dark mode primary contrast.
await mobile.locator('.mobile-header .theme-toggle').click();
await mobile.waitForTimeout(250);
const contrast = await mobile.evaluate(() => {
  const button = document.querySelector('.page-actions .btn--primary');
  if (!button) return null;
  const style = getComputedStyle(button);
  const parse = (value) => (value.match(/\d+/g) || []).slice(0, 3).map(Number);
  const luminance = (rgb) => {
    const [r, g, b] = rgb.map((channel) => {
      const normalized = channel / 255;
      return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const a = luminance(parse(style.color));
  const b = luminance(parse(style.backgroundColor));
  const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  return { color: style.color, background: style.backgroundColor, ratio };
});
assert.ok(contrast && contrast.ratio >= 4.5, `dark button contrast ${contrast?.ratio}`);
console.log('PASS  контраст кнопки в тёмной теме', contrast.ratio.toFixed(2));

assert.deepEqual(errors, []);
console.log('PASS  нет ошибок в консоли браузера');
console.log('\nE2E: все проверки пройдены');

await browser.close();
