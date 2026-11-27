import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

const MAX_HTML_BYTES = 2_000_000;
const MAX_IMAGE_BYTES = 8_000_000;
const REQUEST_TIMEOUT = 9_000;
const MAX_REDIRECTS = 4;
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function ipv4ToNumber(ip) {
  return ip.split('.').reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

function inIpv4Range(ip, base, mask) {
  const baseNumber = ipv4ToNumber(base);
  const maskNumber = mask === 0 ? 0 : (0xffffffff << (32 - mask)) >>> 0;
  return (ipv4ToNumber(ip) & maskNumber) === (baseNumber & maskNumber);
}

const PRIVATE_IPV4 = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];

export function isPrivateIp(address) {
  if (!address) return true;
  const ip = address.toLowerCase().replace(/^\[|\]$/g, '');
  if (net.isIPv4(ip)) {
    return PRIVATE_IPV4.some(([base, mask]) => inIpv4Range(ip, base, mask));
  }
  if (net.isIPv6(ip)) {
    const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateIp(mapped[1]);
    if (ip === '::' || ip === '::1') return true;
    if (/^f[cd][0-9a-f]{2}:/.test(ip)) return true;
    if (/^fe[89ab][0-9a-f]:/.test(ip)) return true;
    if (/^ff[0-9a-f]{2}:/.test(ip)) return true;
    if (/^2001:db8:/.test(ip)) return true;
    return false;
  }
  return true;
}

export async function assertPublicUrl(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new Error('Некорректная ссылка');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Поддерживаются только ссылки http и https');
  }
  if (url.username || url.password) {
    throw new Error('Ссылка не должна содержать логин и пароль');
  }
  const port = url.port || (url.protocol === 'https:' ? '443' : '80');
  if (!['80', '443'].includes(port)) {
    throw new Error('Поддерживаются только стандартные порты 80 и 443');
  }
  if (/^(localhost|localhost\.localdomain)$/i.test(url.hostname)) {
    throw new Error('Локальные адреса недоступны');
  }
  let addresses;
  try {
    addresses = await dns.lookup(url.hostname, { all: true, verbatim: true });
  } catch {
    throw new Error('Не удалось найти сайт по этой ссылке');
  }
  if (!addresses.length || addresses.some((entry) => isPrivateIp(entry.address))) {
    throw new Error('Этот адрес недоступен для загрузки');
  }
  return url;
}

function requestOnce(url, { maxBytes, accept, binary }) {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === 'https:' ? https : http;
    const request = transport.get(
      url,
      {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: accept,
          'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.7',
          'Accept-Encoding': 'identity',
          'Cache-Control': 'no-cache',
        },
        timeout: REQUEST_TIMEOUT,
        lookup(hostname, options, callback) {
          const all = Boolean(options?.all);
          dns
            .lookup(hostname, { all: true, verbatim: true })
            .then((addresses) => {
              if (!addresses.length || addresses.some((entry) => isPrivateIp(entry.address))) {
                callback(new Error('Этот адрес недоступен для загрузки'));
                return;
              }
              // Node requests `all` addresses for happy-eyeballs; honor its callback shape.
              if (all) callback(null, addresses);
              else callback(null, addresses[0].address, addresses[0].family);
            })
            .catch(callback);
        },
      },
      (response) => {
        const status = response.statusCode || 0;
        if (status >= 300 && status < 400 && response.headers.location) {
          response.resume();
          resolve({
            status,
            location: new URL(response.headers.location, url).toString(),
            headers: response.headers,
          });
          return;
        }
        if (status < 200 || status >= 300) {
          response.resume();
          const error = new Error(
            status === 403 || status === 401
              ? 'Маркетплейс закрыл доступ к странице. Заполните данные вручную.'
              : `Сайт ответил ошибкой ${status}`,
          );
          error.status = status;
          reject(error);
          return;
        }
        const contentLength = Number(response.headers['content-length'] || 0);
        if (contentLength && contentLength > maxBytes) {
          response.destroy();
          reject(new Error('Страница слишком большая для обработки'));
          return;
        }
        const chunks = [];
        let total = 0;
        response.on('data', (chunk) => {
          total += chunk.length;
          if (total > maxBytes) {
            response.destroy();
            reject(new Error('Страница слишком большая для обработки'));
            return;
          }
          chunks.push(chunk);
        });
        response.on('end', () => {
          resolve({
            status,
            headers: response.headers,
            body: Buffer.concat(chunks),
            finalUrl: url.toString(),
            binary,
          });
        });
        response.on('error', reject);
      },
    );
    request.on('timeout', () => request.destroy(new Error('Сайт не ответил вовремя')));
    request.on('error', reject);
  });
}

async function fetchWithRedirects(input, options) {
  let url = await assertPublicUrl(input);
  for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect += 1) {
    const result = await requestOnce(url, options);
    if (result.status >= 300 && result.status < 400 && result.location) {
      url = await assertPublicUrl(result.location);
      continue;
    }
    return result;
  }
  throw new Error('Слишком много перенаправлений');
}

function decodeEntities(value = '') {
  return String(value)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&laquo;/gi, '«')
    .replace(/&raquo;/gi, '»')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)));
}

function stripTags(value = '') {
  return decodeEntities(String(value).replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function parseAttributes(tag) {
  const attributes = {};
  const regex = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let match;
  while ((match = regex.exec(tag))) {
    attributes[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? '');
  }
  return attributes;
}

export function parsePrice(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.round(value);
  }
  if (value === null || value === undefined) return null;
  let cleaned = String(value)
    .replace(/\u00a0|\s/g, '')
    .replace(/[^\d.,]/g, '');
  if (!cleaned) return null;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (cleaned.includes(',')) {
    const [whole, fraction = ''] = cleaned.split(',');
    cleaned = fraction.length === 1 || fraction.length === 2 ? `${whole}.${fraction}` : `${whole}${fraction}`;
  }
  const number = Number.parseFloat(cleaned);
  if (!Number.isFinite(number) || number <= 0) return null;
  return Math.round(number);
}

function imageUrls(value) {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return list
    .map((item) => {
      if (typeof item === 'string') return item;
      if (item && typeof item === 'object') return item.url || item.contentUrl || item.src || '';
      return '';
    })
    .filter(Boolean);
}

function walkJsonLd(node, products) {
  if (!node) return;
  if (Array.isArray(node)) {
    node.forEach((item) => walkJsonLd(item, products));
    return;
  }
  if (typeof node !== 'object') return;
  const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
  if (types.some((type) => String(type).toLowerCase() === 'product')) {
    const offers = Array.isArray(node.offers) ? node.offers[0] : node.offers;
    const properties = Array.isArray(node.additionalProperty) ? node.additionalProperty : [];
    products.push({
      title: typeof node.name === 'string' ? node.name : null,
      images: imageUrls(node.image),
      price: offers?.price ?? offers?.lowPrice ?? node.price ?? null,
      originalPrice: offers?.highPrice && offers?.lowPrice ? offers.highPrice : null,
      currency: offers?.priceCurrency ?? node.priceCurrency ?? null,
      description: typeof node.description === 'string' ? node.description : '',
      characteristics: properties
        .map((property) => ({
          name: String(property?.name ?? property?.property ?? '').trim(),
          value: String(property?.value ?? property?.description ?? '').trim(),
        }))
        .filter((property) => property.name && property.value),
    });
  }
  Object.values(node).forEach((value) => {
    if (value && typeof value === 'object') walkJsonLd(value, products);
  });
}

export function parseHtml(html, pageUrl) {
  const meta = new Map();
  const metaRegex = /<meta\b[^>]*>/gi;
  let match;
  while ((match = metaRegex.exec(html))) {
    const attributes = parseAttributes(match[0]);
    const key = (attributes.property || attributes.name || attributes.itemprop || '').toLowerCase();
    if (key && attributes.content !== undefined) {
      if (!meta.has(key)) meta.set(key, attributes.content);
    }
  }

  const pageTitle = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const microdataPrice =
    html.match(/itemprop\s*=\s*["']price["'][^>]*content\s*=\s*["']([^"']+)["']/i)?.[1] ||
    html.match(/content\s*=\s*["']([^"']+)["'][^>]*itemprop\s*=\s*["']price["']/i)?.[1];

  const jsonLdProducts = [];
  const jsonLdRegex = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  while ((match = jsonLdRegex.exec(html))) {
    try {
      walkJsonLd(JSON.parse(decodeEntities(match[1]).trim()), jsonLdProducts);
    } catch {
      // Broken JSON-LD is common; Open Graph and microdata still work.
    }
  }
  const jsonLd = jsonLdProducts.find((item) => item.title || item.price || item.images?.length) || {};

  const title =
    meta.get('og:title') ||
    meta.get('twitter:title') ||
    jsonLd.title ||
    (pageTitle ? stripTags(pageTitle) : '');
  const image =
    meta.get('og:image:secure_url') ||
    meta.get('og:image:url') ||
    meta.get('og:image') ||
    meta.get('twitter:image') ||
    '';
  const priceValue =
    meta.get('product:price:amount') ||
    meta.get('og:price:amount') ||
    meta.get('twitter:data1') ||
    microdataPrice ||
    jsonLd.price ||
    null;
  const originalPriceValue =
    meta.get('product:original_price:amount') ||
    meta.get('og:original_price:amount') ||
    jsonLd.originalPrice ||
    null;
  const unitPriceValue =
    meta.get('product:unit_price:amount') ||
    meta.get('og:unit_price:amount') ||
    null;
  const currency =
    meta.get('product:price:currency') ||
    meta.get('og:price:currency') ||
    jsonLd.currency ||
    'RUB';

  const resolveImages = (values) =>
    [...new Set(values)]
      .filter(Boolean)
      .map((value) => {
        try {
          const candidate = new URL(value, pageUrl);
          return ['http:', 'https:'].includes(candidate.protocol) ? candidate.toString() : '';
        } catch {
          return '';
        }
      })
      .filter(Boolean);

  const gallery = resolveImages([image, ...(jsonLd.images || [])]);
  const description = stripTags(
    meta.get('og:description') || meta.get('description') || jsonLd.description || '',
  ).slice(0, 2000);

  const cleanTitle = stripTags(title).slice(0, 220);
  let siteName = meta.get('og:site_name') || '';
  if (!siteName) {
    try {
      siteName = new URL(pageUrl).hostname.replace(/^www\./, '');
    } catch {
      siteName = '';
    }
  }

  return {
    title: cleanTitle,
    imageUrl: gallery[0] || '',
    gallery,
    price: parsePrice(priceValue),
    originalPrice: parsePrice(originalPriceValue),
    unitPrice: parsePrice(unitPriceValue),
    currency: /^[A-Z]{3}$/i.test(currency) ? currency.toUpperCase() : 'RUB',
    description,
    characteristics: jsonLd.characteristics || [],
    siteName,
    sourceHost: (() => {
      try {
        return new URL(pageUrl).hostname.replace(/^www\./, '');
      } catch {
        return '';
      }
    })(),
    provider: 'open-graph',
  };
}

function decodeBody(buffer, contentType) {
  const charset = String(contentType || '').match(/charset\s*=\s*["']?([\w-]+)/i)?.[1];
  try {
    return new TextDecoder(charset || 'utf-8').decode(buffer);
  } catch {
    return new TextDecoder('utf-8').decode(buffer);
  }
}

function parseJsonish(value) {
  if (typeof value !== 'string') return value;
  const text = value.trim();
  if (!text || (!text.startsWith('{') && !text.startsWith('['))) return value;
  try {
    return JSON.parse(text);
  } catch {
    return value;
  }
}

function collectPrimitiveValues(node, keys, out, depth = 0) {
  if (!node || depth > 12 || out.length > 120) return;
  if (Array.isArray(node)) {
    node.forEach((item) => collectPrimitiveValues(item, keys, out, depth + 1));
    return;
  }
  if (typeof node !== 'object') return;
  for (const [key, value] of Object.entries(node)) {
    if (keys.has(key) && (typeof value === 'string' || typeof value === 'number')) {
      out.push({ key, value });
    }
    if (value && typeof value === 'object') {
      collectPrimitiveValues(value, keys, out, depth + 1);
    }
  }
}

function collectImageValues(node, out, depth = 0) {
  if (!node || depth > 10 || out.length > 40) return;
  if (typeof node === 'string') {
    if (/^https?:\/\//i.test(node)) out.push(node);
    return;
  }
  if (Array.isArray(node)) {
    node.forEach((item) => collectImageValues(item, out, depth + 1));
    return;
  }
  if (typeof node !== 'object') return;
  for (const [key, value] of Object.entries(node)) {
    if (
      ['images', 'image', 'coverImage', 'imageUrl', 'src', 'gallery', 'images360', 'photos'].includes(
        key,
      )
    ) {
      collectImageValues(value, out, depth + 1);
    } else if (value && typeof value === 'object') {
      collectImageValues(value, out, depth + 1);
    }
  }
}

function collectDescriptionValues(node, out, depth = 0) {
  if (!node || depth > 10) return;
  if (Array.isArray(node)) {
    node.forEach((item) => collectDescriptionValues(item, out, depth + 1));
    return;
  }
  if (typeof node !== 'object') return;
  for (const [key, value] of Object.entries(node)) {
    if (
      ['description', 'richAnnotation', 'annotation', 'shortDescription', 'text', 'content'].includes(
        key,
      ) &&
      typeof value === 'string'
    ) {
      out.push(value);
    }
    if (value && typeof value === 'object') collectDescriptionValues(value, out, depth + 1);
  }
}

function addCharacteristic(out, name, rawValue) {
  if (out.length >= 20) return;
  const values = Array.isArray(rawValue) ? rawValue : [rawValue];
  const text = values
    .map((value) => {
      if (typeof value === 'string' || typeof value === 'number') return String(value);
      if (value && typeof value === 'object') return value.text || value.value || value.name || '';
      return '';
    })
    .filter(Boolean)
    .join(', ')
    .trim();
  if (name && text && text.length <= 300) {
    out.push({ name: String(name).slice(0, 80), value: text.slice(0, 240) });
  }
}

function collectCharacteristics(node, out, depth = 0) {
  if (!node || depth > 12 || out.length >= 20) return;
  if (Array.isArray(node)) {
    node.forEach((item) => collectCharacteristics(item, out, depth + 1));
    return;
  }
  if (typeof node !== 'object') return;
  if (typeof node.name === 'string' && (node.value !== undefined || node.values !== undefined)) {
    addCharacteristic(out, node.name, node.value ?? node.values);
  } else if (typeof node.key === 'string' && node.value !== undefined) {
    addCharacteristic(out, node.key, node.value);
  }
  Object.values(node).forEach((value) => {
    if (value && typeof value === 'object') collectCharacteristics(value, out, depth + 1);
  });
}

export function isOzonHost(hostname) {
  return /(^|\.)ozon\.(ru|by|kz)$/i.test(String(hostname || ''));
}

function ozonProductPath(url) {
  const match = url.pathname.match(/^\/product\/[^/]+/i);
  return match ? match[0] : '';
}

export function parseOzonPayload(payload, pageUrl) {
  const states = parseJsonish(payload?.widgetStates ?? payload?.widgets ?? payload);
  const entries = states && typeof states === 'object' && !Array.isArray(states)
    ? Object.entries(states).map(([key, value]) => ({ key, value: parseJsonish(value) }))
    : Array.isArray(states)
      ? states.map((item, index) => ({
          key: String(item?.key || index),
          value: parseJsonish(item?.value ?? item),
        }))
      : [];

  const headingStates = entries.filter((entry) => /heading|product.*title/i.test(entry.key));
  const headingTitles = [];
  headingStates.forEach((entry) =>
    collectPrimitiveValues(entry.value, new Set(['title', 'name', 'productName']), headingTitles),
  );
  const allTitles = [];
  entries.forEach((entry) =>
    collectPrimitiveValues(
      entry.value,
      new Set(['title', 'name', 'productName', 'offerName']),
      allTitles,
    ),
  );
  const titleCandidate =
    headingTitles
      .map((item) => String(item.value).trim())
      .find((value) => value.length >= 3 && value.length <= 220) ||
    allTitles
      .map((item) => String(item.value).trim())
      .find(
        (value) =>
          value.length >= 3 &&
          value.length <= 220 &&
          !/^(ozon|каталог|главная|товары|акции)$/i.test(value),
      ) ||
    '';

  const priceStates = entries.filter((entry) => /price/i.test(entry.key));
  const priceValues = [];
  priceStates.forEach((entry) =>
    collectPrimitiveValues(
      entry.value,
      new Set([
        'price',
        'cardPrice',
        'finalPrice',
        'originalPrice',
        'oldPrice',
        'priceWithoutDiscount',
        'unitPrice',
        'pricePerUnit',
        'pricePerItem',
      ]),
      priceValues,
    ),
  );
  const plucked = new Map();
  priceValues.forEach(({ key, value }) => {
    const parsed = parsePrice(value);
    if (parsed && !plucked.has(key)) plucked.set(key, parsed);
  });
  let price =
    plucked.get('price') ??
    plucked.get('finalPrice') ??
    plucked.get('cardPrice') ??
    null;
  let originalPrice =
    plucked.get('originalPrice') ??
    plucked.get('oldPrice') ??
    plucked.get('priceWithoutDiscount') ??
    null;
  if (price && originalPrice && price > originalPrice) {
    [price, originalPrice] = [originalPrice, price];
  }
  const unitPrice =
    plucked.get('unitPrice') ??
    plucked.get('pricePerUnit') ??
    plucked.get('pricePerItem') ??
    null;

  const descriptionCandidates = [];
  entries
    .filter((entry) => /description|annotation/i.test(entry.key))
    .forEach((entry) => collectDescriptionValues(entry.value, descriptionCandidates));
  if (!descriptionCandidates.length) {
    entries.forEach((entry) => collectDescriptionValues(entry.value, descriptionCandidates));
  }
  const description = descriptionCandidates
    .map((value) => stripTags(value))
    .filter((value) => value.length > 20)
    .sort((a, b) => b.length - a.length)[0]
    ?.slice(0, 2000) || '';

  const characteristics = [];
  entries
    .filter((entry) => /characteristic|attribute|property/i.test(entry.key))
    .forEach((entry) => collectCharacteristics(entry.value, characteristics));
  if (!characteristics.length) {
    entries.forEach((entry) => collectCharacteristics(entry.value, characteristics));
  }
  const dedupedCharacteristics = [];
  const seenCharacteristics = new Set();
  characteristics.forEach((item) => {
    const key = `${item.name.toLowerCase()}::${item.value.toLowerCase()}`;
    if (!seenCharacteristics.has(key)) {
      seenCharacteristics.add(key);
      dedupedCharacteristics.push(item);
    }
  });

  const imageValues = [];
  entries
    .filter((entry) => /gallery|image|photo|media/i.test(entry.key))
    .forEach((entry) => collectImageValues(entry.value, imageValues));
  if (!imageValues.length) {
    entries.forEach((entry) => collectImageValues(entry.value, imageValues));
  }
  const gallery = [...new Set(
    imageValues
      .map((value) => {
        try {
          const candidate = new URL(value, pageUrl);
          return ['http:', 'https:'].includes(candidate.protocol) ? candidate.toString() : '';
        } catch {
          return '';
        }
      })
      .filter(Boolean),
  )].slice(0, 8);

  let sourceHost = '';
  try {
    sourceHost = new URL(pageUrl).hostname.replace(/^www\./, '');
  } catch {
    sourceHost = 'ozon.ru';
  }

  return {
    title: stripTags(titleCandidate).slice(0, 220),
    imageUrl: gallery[0] || '',
    gallery,
    price,
    originalPrice,
    unitPrice,
    currency: 'RUB',
    description,
    characteristics: dedupedCharacteristics.slice(0, 12),
    siteName: 'Ozon',
    sourceHost,
    provider: 'ozon-api',
  };
}

function finalizeMetadata(metadata, provider, notes = []) {
  const title = metadata.title || '';
  const price = metadata.price ?? null;
  const missing = [];
  if (!title) missing.push('название');
  if (!price) missing.push('цену');
  const extraMissing = [];
  if (provider.startsWith('ozon')) {
    if (!metadata.description) extraMissing.push('описание');
    if (!metadata.characteristics?.length) extraMissing.push('характеристики');
  }
  let warning;
  if (missing.length) {
    warning = `Ошибка загрузки: не удалось получить ${missing.join(' и ')}. Заполните данные вручную.`;
  } else if (extraMissing.length) {
    warning = `Данные загружены, но ${extraMissing.join(' и ')} не найдены. Проверьте и дополните вручную.`;
  } else {
    warning =
      notes[0] ||
      'Данные загружены. Проверьте цену — на маркетплейсах она может меняться.';
  }
  return {
    ...metadata,
    title,
    price,
    provider,
    partial: missing.length > 0,
    warning,
  };
}

async function fetchOzonMetadata(url) {
  const path = ozonProductPath(url);
  if (!path) return null;
  const api = new URL('https://api.ozon.ru/composer-api.bx/page/json/v2');
  api.searchParams.set('url', path);
  const result = await fetchWithRedirects(api.toString(), {
    maxBytes: 4_000_000,
    accept: 'application/json,text/plain,*/*',
    binary: false,
  });
  const payload = JSON.parse(decodeBody(result.body, result.headers['content-type']));
  return parseOzonPayload(payload, url.toString());
}

function mergeMetadata(htmlMetadata, apiMetadata, provider) {
  if (!apiMetadata) return { ...htmlMetadata, provider };
  return {
    ...htmlMetadata,
    provider,
    title: htmlMetadata.title || apiMetadata.title,
    imageUrl: htmlMetadata.imageUrl || apiMetadata.imageUrl,
    gallery: htmlMetadata.gallery?.length ? htmlMetadata.gallery : apiMetadata.gallery || [],
    price: htmlMetadata.price ?? apiMetadata.price,
    originalPrice: htmlMetadata.originalPrice ?? apiMetadata.originalPrice,
    unitPrice: htmlMetadata.unitPrice ?? apiMetadata.unitPrice,
    description: htmlMetadata.description || apiMetadata.description,
    characteristics: htmlMetadata.characteristics?.length
      ? htmlMetadata.characteristics
      : apiMetadata.characteristics || [],
  };
}

export async function fetchMetadata(input) {
  let inputUrl;
  try {
    inputUrl = new URL(input);
  } catch {
    throw new Error('Некорректная ссылка');
  }

  let ozonAttempt = null;
  let ozonError = null;
  if (isOzonHost(inputUrl.hostname) && ozonProductPath(inputUrl)) {
    try {
      ozonAttempt = await fetchOzonMetadata(inputUrl);
    } catch (error) {
      ozonError = error;
    }
  }

  if (ozonAttempt && (ozonAttempt.title || ozonAttempt.price)) {
    return finalizeMetadata(ozonAttempt, 'ozon-api');
  }

  let result;
  try {
    result = await fetchWithRedirects(input, {
      maxBytes: MAX_HTML_BYTES,
      accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      binary: false,
    });
  } catch (error) {
    if (ozonError) {
      throw new Error(
        'Ozon не отдал данные автоматически: сработала антибот-защита или сайт недоступен. Заполните поля вручную.',
      );
    }
    throw error;
  }

  const html = decodeBody(result.body, result.headers['content-type']);
  const finalUrl = result.finalUrl || input;
  const finalHost = (() => {
    try {
      return new URL(finalUrl).hostname;
    } catch {
      return '';
    }
  })();
  const isOzon = isOzonHost(finalHost);
  const htmlMetadata = parseHtml(html, finalUrl);
  const metadata = mergeMetadata(
    htmlMetadata,
    ozonAttempt,
    isOzon ? (ozonAttempt ? 'ozon-api' : 'ozon-html') : 'open-graph',
  );
  return finalizeMetadata(metadata, metadata.provider);
}

export async function fetchImage(input) {
  const result = await fetchWithRedirects(input, {
    maxBytes: MAX_IMAGE_BYTES,
    accept: 'image/avif,image/webp,image/png,image/jpeg,image/svg+xml,image/*;q=0.8,*/*;q=0.5',
    binary: true,
  });
  const contentType = String(result.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!contentType.startsWith('image/')) {
    throw new Error('По ссылке находится не изображение');
  }
  return { buffer: result.body, contentType };
}
