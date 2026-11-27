import { chromium } from 'playwright-core';
import fs from 'node:fs';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:8787';
const EDGE =
  process.env.BROWSER_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT = '.screenshots';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: EDGE,
  args: ['--no-first-run', '--disable-gpu'],
});
const errors = [];
const watch = (page, label) => {
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('401')) {
      errors.push(`${label}: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => errors.push(`${label}: ${error.message}`));
};

const desktopContext = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  colorScheme: 'light',
  deviceScaleFactor: 1,
});
const page = await desktopContext.newPage();
watch(page, 'desktop');
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(600);
await page.screenshot({ path: `${OUT}/final-login-desktop.png` });

await page.getByRole('button', { name: /Войти в демо-проект/ }).click();
await page.getByRole('heading', { name: 'Бюджет', exact: true }).waitFor();
await page.waitForTimeout(900);
await page.screenshot({ path: `${OUT}/final-budget-desktop.png` });
await page.screenshot({ path: `${OUT}/final-budget-desktop-full.png`, fullPage: true });

await page.locator('.page-actions .btn').filter({ hasText: 'Внести сумму' }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}/final-contribution-modal.png` });
await page.locator('.modal-close').click();

await page.locator('.sidebar .side-nav button').filter({ hasText: 'Покупки' }).click();
await page.waitForTimeout(800);
await page.screenshot({ path: `${OUT}/final-purchases-desktop.png` });

await page.locator('.page-actions .btn').filter({ hasText: 'Добавить покупку' }).click();
await page.waitForTimeout(450);
await page.screenshot({ path: `${OUT}/final-product-modal.png` });
await page.locator('.modal-close').click();

await page.locator('.sidebar-invite').click();
await page.waitForTimeout(450);
await page.screenshot({ path: `${OUT}/final-invite-modal.png` });
await page.locator('.modal-close').click();

await page.locator('.sidebar .side-nav button').filter({ hasText: 'Путешествия' }).click();
await page.waitForTimeout(800);
await page.screenshot({ path: `${OUT}/final-travel-desktop.png` });
await page.locator('.trip-card').first().click();
await page.waitForTimeout(650);
await page.screenshot({ path: `${OUT}/final-travel-detail.png` });
await page.getByRole('button', { name: 'Добавить деталь', exact: true }).click();
await page.waitForTimeout(450);
await page.screenshot({ path: `${OUT}/final-trip-item-modal.png` });
await page.locator('.modal-close').click();
await page.locator('.travel-back').click();
await page.waitForTimeout(400);

await page.locator('.sidebar .theme-toggle').click();
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}/final-travel-dark.png` });
await page.locator('.sidebar .side-nav button').filter({ hasText: 'Покупки' }).click();
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}/final-purchases-dark.png` });
await page.locator('.sidebar .side-nav button').filter({ hasText: 'Бюджет' }).click();
await page.waitForTimeout(600);
await page.screenshot({ path: `${OUT}/final-budget-dark.png` });

const desktopMetrics = await page.evaluate(() => {
  const primary = document.querySelector('.page-actions .btn--primary');
  const style = primary ? getComputedStyle(primary) : null;
  return {
    theme: document.documentElement.dataset.theme,
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    primaryColor: style?.color,
    primaryBackground: style?.backgroundColor,
  };
});

const authMobileContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  colorScheme: 'light',
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const authMobile = await authMobileContext.newPage();
watch(authMobile, 'auth-mobile');
await authMobile.goto(BASE, { waitUntil: 'networkidle' });
await authMobile.evaluate(() => document.fonts.ready);
await authMobile.waitForTimeout(500);
await authMobile.screenshot({ path: `${OUT}/final-login-mobile.png` });

const mobileContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  colorScheme: 'light',
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const mobile = await mobileContext.newPage();
watch(mobile, 'mobile');
await mobile.goto(BASE, { waitUntil: 'networkidle' });
await mobile.getByRole('button', { name: /Войти в демо-проект/ }).click();
await mobile.getByRole('heading', { name: 'Бюджет', exact: true }).waitFor();
await mobile.waitForTimeout(900);
await mobile.screenshot({ path: `${OUT}/final-budget-mobile.png` });
await mobile.screenshot({ path: `${OUT}/final-budget-mobile-full.png`, fullPage: true });
await mobile.locator('.mobile-nav button').filter({ hasText: 'Покупки' }).click();
await mobile.waitForTimeout(700);
await mobile.screenshot({ path: `${OUT}/final-purchases-mobile.png` });
await mobile.locator('.page-actions .btn').filter({ hasText: 'Добавить покупку' }).click();
await mobile.waitForTimeout(450);
await mobile.screenshot({ path: `${OUT}/final-product-modal-mobile.png` });
await mobile.getByRole('button', { name: 'Закрыть' }).click();
await mobile.locator('.mobile-nav button').filter({ hasText: 'Путешествия' }).click();
await mobile.waitForTimeout(650);
await mobile.screenshot({ path: `${OUT}/final-travel-mobile.png` });
await mobile.locator('.trip-card').first().click();
await mobile.waitForTimeout(550);
await mobile.screenshot({ path: `${OUT}/final-travel-detail-mobile.png` });
await mobile.locator('.mobile-project').click();
await mobile.waitForTimeout(350);
await mobile.screenshot({ path: `${OUT}/final-project-menu-mobile.png` });

const mobileMetrics = await mobile.evaluate(() => ({
  scrollWidth: document.documentElement.scrollWidth,
  clientWidth: document.documentElement.clientWidth,
  serviceWorker: Boolean(navigator.serviceWorker?.controller),
  manifest: Boolean(document.querySelector('link[rel="manifest"]')),
}));

console.log(JSON.stringify({ desktopMetrics, mobileMetrics, errors }, null, 2));
await browser.close();
if (errors.length) process.exitCode = 1;
