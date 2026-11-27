import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  getDb,
  initStore,
  persist,
  hashPassword,
  verifyPassword,
  validateInviteCode,
  makeId,
  makeInviteCode,
  AVATAR_COLORS,
} from './store.js';
import { fetchMetadata, fetchImage } from './metadata.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8787);
const SESSION_COOKIE = 'ochag_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;
const IMAGE_CACHE = path.join(__dirname, '.cache', 'images');

initStore();
const db = getDb();
fs.mkdirSync(IMAGE_CACHE, { recursive: true });

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const assert = (condition, status, message) => {
  if (!condition) throw new HttpError(status, message);
};

const asyncRoute = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

function parseCookies(header = '') {
  return header.split(';').reduce((cookies, part) => {
    const separator = part.indexOf('=');
    if (separator === -1) return cookies;
    const key = part.slice(0, separator).trim();
    if (!key) return cookies;
    try {
      cookies[key] = decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      cookies[key] = part.slice(separator + 1).trim();
    }
    return cookies;
  }, {});
}

function publicUser(user) {
  return user ? { id: user.id, name: user.name, email: user.email, color: user.color } : null;
}

function getSession(req) {
  const token = parseCookies(req.headers.cookie || '')[SESSION_COOKIE];
  if (!token) return null;
  const session = db.sessions.find((item) => item.token === token);
  if (!session) return null;
  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    db.sessions = db.sessions.filter((item) => item.token !== token);
    persist();
    return null;
  }
  const user = db.users.find((item) => item.id === session.userId);
  return user ? { session, user } : null;
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  db.sessions = db.sessions.filter((session) => new Date(session.expiresAt).getTime() > now);
  db.sessions.push({
    token,
    userId,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
  });
  persist();
  return token;
}

function setSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
    maxAge: SESSION_TTL_MS,
    path: '/',
  });
}

function requireAuth(req, res, next) {
  const session = getSession(req);
  if (!session) return res.status(401).json({ error: 'Нужно войти в аккаунт' });
  req.user = session.user;
  req.session = session.session;
  next();
}

function getMembership(userId, projectId) {
  return db.memberships.find((item) => item.userId === userId && item.projectId === projectId) || null;
}

function memberUsers(projectId) {
  return db.memberships
    .filter((item) => item.projectId === projectId)
    .map((membership) => {
      const user = db.users.find((item) => item.id === membership.userId);
      return user
        ? {
            ...publicUser(user),
            role: membership.role,
            joinedAt: membership.joinedAt,
          }
        : null;
    })
    .filter(Boolean);
}

function projectSummary(project, membership) {
  const saved = db.contributions
    .filter((item) => item.projectId === project.id)
    .reduce((sum, item) => sum + item.amount, 0);
  return {
    id: project.id,
    name: project.name,
    targetAmount: project.targetAmount,
    createdAt: project.createdAt,
    inviteCode: project.inviteCode,
    role: membership.role,
    saved,
    members: memberUsers(project.id),
  };
}

function mePayload(user) {
  const memberships = db.memberships
    .filter((item) => item.userId === user.id)
    .sort((a, b) => String(b.joinedAt).localeCompare(String(a.joinedAt)));
  const projects = memberships
    .map((membership) => {
      const project = db.projects.find((item) => item.id === membership.projectId);
      return project ? projectSummary(project, membership) : null;
    })
    .filter(Boolean);
  return { user: publicUser(user), projects };
}

function projectPayload(user, project, membership) {
  const contributions = db.contributions
    .filter((item) => item.projectId === project.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const products = db.products
    .filter((item) => item.projectId === project.id)
    .sort(
      (a, b) =>
        Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
        b.createdAt.localeCompare(a.createdAt),
    );
  const trips = db.trips
    .filter((item) => item.projectId === project.id)
    .sort((a, b) => {
      const pinned = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
      if (pinned) return pinned;
      if (a.startDate && b.startDate) return a.startDate.localeCompare(b.startDate);
      if (a.startDate) return -1;
      if (b.startDate) return 1;
      return b.createdAt.localeCompare(a.createdAt);
    })
    .map((trip) => ({
      ...trip,
      items: db.tripItems
        .filter((item) => item.tripId === trip.id)
        .sort(
          (a, b) =>
            Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
            String(a.date || '9999-12-31').localeCompare(String(b.date || '9999-12-31')) ||
            a.createdAt.localeCompare(b.createdAt),
        ),
    }));
  return {
    project: {
      id: project.id,
      name: project.name,
      targetAmount: project.targetAmount,
      createdAt: project.createdAt,
      inviteCode: project.inviteCode,
      role: membership.role,
    },
    members: memberUsers(project.id),
    contributions,
    products,
    trips,
  };
}

function requireProject(req, res, next) {
  const membership = getMembership(req.user.id, req.params.projectId);
  if (!membership) return res.status(404).json({ error: 'Проект не найден' });
  const project = db.projects.find((item) => item.id === req.params.projectId);
  if (!project) return res.status(404).json({ error: 'Проект не найден' });
  req.project = project;
  req.membership = membership;
  next();
}

function cleanText(value, field, { min = 0, max = 200 } = {}) {
  assert(typeof value === 'string', 400, `Поле «${field}» должно быть текстом`);
  const result = value.trim();
  assert(result.length >= min, 400, `Поле «${field}» слишком короткое`);
  assert(result.length <= max, 400, `Поле «${field}» слишком длинное`);
  return result;
}

function cleanMoney(value, field, { min = 1, max = 1_000_000_000_000 } = {}) {
  const number = Number(value);
  assert(Number.isFinite(number), 400, `Укажите корректную сумму в поле «${field}»`);
  assert(number >= min, 400, `Сумма в поле «${field}» слишком маленькая`);
  assert(number <= max, 400, `Сумма в поле «${field}» слишком большая`);
  return Math.round(number);
}

function cleanOptionalUrl(value, field) {
  if (value === undefined || value === null || value === '') return '';
  const text = String(value).trim();
  if (!text) return '';
  assert(text.length <= 3000, 400, `Ссылка в поле «${field}» слишком длинная`);
  let parsed;
  try {
    parsed = new URL(text);
  } catch {
    throw new HttpError(400, `Некорректная ссылка в поле «${field}»`);
  }
  assert(['http:', 'https:'].includes(parsed.protocol), 400, 'Ссылка должна начинаться с http:// или https://');
  return parsed.toString();
}

function cleanImageUrl(value) {
  if (value === undefined || value === null || value === '') return '';
  const text = String(value).trim();
  if (!text) return '';
  assert(text.length <= 3000, 400, 'Ссылка на изображение слишком длинная');
  if (text.startsWith('/products/') || text.startsWith('/api/image?')) return text;
  return cleanOptionalUrl(text, 'изображение');
}

function cleanDate(value) {
  const text = String(value || '').trim();
  assert(/^\d{4}-\d{2}-\d{2}$/.test(text), 400, 'Укажите корректную дату');
  const parsed = new Date(`${text}T12:00:00Z`);
  assert(!Number.isNaN(parsed.getTime()), 400, 'Укажите корректную дату');
  assert(parsed.toISOString().slice(0, 10) === text, 400, 'Укажите корректную дату');
  return text;
}

function cleanOptionalDate(value, field = 'дата') {
  if (value === undefined || value === null || value === '') return '';
  return cleanDate(value, field);
}

function cleanOptionalMoney(value, field) {
  if (value === undefined || value === null || value === '') return null;
  return cleanMoney(value, field, { min: 0 });
}

function cleanTime(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  assert(/^([01]\d|2[0-3]):[0-5]\d$/.test(text), 400, 'Укажите время в формате ЧЧ:ММ');
  return text;
}

function cleanCharacteristics(value) {
  if (value === undefined || value === null) return [];
  assert(Array.isArray(value), 400, 'Характеристики должны быть списком');
  return value
    .slice(0, 30)
    .map((item) => {
      assert(item && typeof item === 'object', 400, 'Некорректная характеристика');
      const name = String(item.name ?? '').trim().slice(0, 80);
      const characteristicValue = String(item.value ?? '').trim().slice(0, 240);
      return { name, value: characteristicValue };
    })
    .filter((item) => item.name && item.value);
}

function cleanGallery(value) {
  if (value === undefined || value === null) return [];
  assert(Array.isArray(value), 400, 'Галерея должна быть списком ссылок');
  return [...new Set(value.slice(0, 10).map((item) => cleanImageUrl(item)).filter(Boolean))];
}

// ----------------------------- Auth ---------------------------------------

const authAttempts = new Map();
const AUTH_WINDOW = 15 * 60 * 1000;
const AUTH_LIMIT = 30;

function authThrottle(req, res, next) {
  const now = Date.now();
  const key = req.ip || 'unknown';
  const record = authAttempts.get(key);
  if (!record || now > record.resetAt) {
    authAttempts.set(key, { count: 0, resetAt: now + AUTH_WINDOW });
    return next();
  }
  if (record.count >= AUTH_LIMIT) {
    return res.status(429).json({ error: 'Слишком много попыток. Попробуйте через несколько минут.' });
  }
  record.count += 1;
  next();
}

function resetAuthThrottle(req) {
  authAttempts.delete(req.ip || 'unknown');
}

app.post(
  '/api/auth/register',
  authThrottle,
  asyncRoute(async (req, res) => {
    const name = cleanText(req.body?.name, 'имя', { min: 2, max: 50 });
    const email = cleanText(req.body?.email, 'email', { min: 5, max: 120 }).toLowerCase();
    const password = String(req.body?.password ?? '');
    assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 400, 'Введите корректный email');
    assert(
      password.length >= 8 && password.length <= 100,
      400,
      'Пароль должен содержать от 8 до 100 символов',
    );
    assert(!db.users.some((user) => user.email === email), 409, 'Аккаунт с таким email уже существует');

    const user = {
      id: makeId('usr'),
      name,
      email,
      passwordHash: hashPassword(password),
      color: AVATAR_COLORS[db.users.length % AVATAR_COLORS.length],
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
    persist();
    resetAuthThrottle(req);
    setSessionCookie(res, createSession(user.id));
    res.status(201).json(mePayload(user));
  }),
);

app.post(
  '/api/auth/login',
  authThrottle,
  asyncRoute(async (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    assert(email && password, 400, 'Введите email и пароль');
    const user = db.users.find((item) => item.email === email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new HttpError(401, 'Неверный email или пароль');
    }
    resetAuthThrottle(req);
    setSessionCookie(res, createSession(user.id));
    res.json(mePayload(user));
  }),
);

app.post(
  '/api/auth/demo',
  authThrottle,
  asyncRoute(async (req, res) => {
    const user = db.users.find((item) => item.id === 'usr_anna') || db.users[0];
    assert(user, 503, 'Демо-аккаунт не настроен');
    resetAuthThrottle(req);
    setSessionCookie(res, createSession(user.id));
    res.json(mePayload(user));
  }),
);

app.post('/api/auth/logout', requireAuth, (req, res) => {
  db.sessions = db.sessions.filter((session) => session.token !== req.session.token);
  persist();
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json(mePayload(req.user));
});

// --------------------------- Projects -------------------------------------

app.post(
  '/api/projects',
  requireAuth,
  asyncRoute(async (req, res) => {
    const name = cleanText(req.body?.name, 'название', { min: 2, max: 80 });
    const targetAmount = cleanMoney(req.body?.targetAmount, 'цель', { min: 1 });
    let inviteCode = makeInviteCode();
    while (db.projects.some((project) => project.inviteCode === inviteCode)) {
      inviteCode = makeInviteCode();
    }
    const project = {
      id: makeId('prj'),
      name,
      targetAmount,
      ownerId: req.user.id,
      inviteCode,
      createdAt: new Date().toISOString(),
    };
    db.projects.push(project);
    db.memberships.push({
      projectId: project.id,
      userId: req.user.id,
      role: 'owner',
      joinedAt: project.createdAt,
    });
    persist();
    res.status(201).json({ projectId: project.id, project, ...mePayload(req.user) });
  }),
);

app.get('/api/projects/:projectId', requireAuth, requireProject, (req, res) => {
  res.json(projectPayload(req.user, req.project, req.membership));
});

app.patch(
  '/api/projects/:projectId',
  requireAuth,
  requireProject,
  asyncRoute(async (req, res) => {
    if (req.body?.name !== undefined) {
      req.project.name = cleanText(req.body.name, 'название', { min: 2, max: 80 });
    }
    if (req.body?.targetAmount !== undefined) {
      req.project.targetAmount = cleanMoney(req.body.targetAmount, 'цель', { min: 1 });
    }
    persist();
    broadcastToProject(req.project.id, {
      entity: 'project',
      action: 'updated',
      actor: publicUser(req.user),
    });
    res.json(projectPayload(req.user, req.project, req.membership));
  }),
);

app.post(
  '/api/projects/:projectId/invite/rotate',
  requireAuth,
  requireProject,
  asyncRoute(async (req, res) => {
    assert(req.membership.role === 'owner', 403, 'Обновить ссылку может только владелец проекта');
    let inviteCode = makeInviteCode();
    while (db.projects.some((project) => project.inviteCode === inviteCode)) {
      inviteCode = makeInviteCode();
    }
    req.project.inviteCode = inviteCode;
    persist();
    broadcastToProject(req.project.id, {
      entity: 'project',
      action: 'invite-rotated',
      actor: publicUser(req.user),
    });
    res.json({ inviteCode });
  }),
);

// -------------------------- Contributions ---------------------------------

app.post(
  '/api/projects/:projectId/contributions',
  requireAuth,
  requireProject,
  asyncRoute(async (req, res) => {
    const amount = cleanMoney(req.body?.amount, 'сумма');
    const date = cleanDate(req.body?.date || new Date().toISOString().slice(0, 10));
    const comment =
      req.body?.comment === undefined || req.body?.comment === ''
        ? ''
        : cleanText(req.body.comment, 'комментарий', { max: 280 });
    let userId = req.user.id;
    if (req.body?.userId) {
      assert(getMembership(req.body.userId, req.project.id), 400, 'Этот участник не входит в проект');
      userId = req.body.userId;
    }
    const contribution = {
      id: makeId('cnt'),
      projectId: req.project.id,
      userId,
      amount,
      date,
      comment,
      createdAt: new Date().toISOString(),
    };
    db.contributions.push(contribution);
    persist();
    broadcastToProject(req.project.id, {
      entity: 'contribution',
      action: 'created',
      actor: publicUser(req.user),
      subjectUserId: userId,
    });
    res.status(201).json(contribution);
  }),
);

function contributionWithAccess(id, user) {
  const contribution = db.contributions.find((item) => item.id === id);
  assert(contribution, 404, 'Взнос не найден');
  assert(getMembership(user.id, contribution.projectId), 404, 'Взнос не найден');
  return contribution;
}

app.patch(
  '/api/contributions/:id',
  requireAuth,
  asyncRoute(async (req, res) => {
    const contribution = contributionWithAccess(req.params.id, req.user);
    if (req.body?.amount !== undefined) {
      contribution.amount = cleanMoney(req.body.amount, 'сумма');
    }
    if (req.body?.date !== undefined) contribution.date = cleanDate(req.body.date);
    if (req.body?.comment !== undefined) {
      contribution.comment =
        req.body.comment === '' ? '' : cleanText(req.body.comment, 'комментарий', { max: 280 });
    }
    persist();
    broadcastToProject(contribution.projectId, {
      entity: 'contribution',
      action: 'updated',
      actor: publicUser(req.user),
    });
    res.json(contribution);
  }),
);

app.delete(
  '/api/contributions/:id',
  requireAuth,
  asyncRoute(async (req, res) => {
    const contribution = contributionWithAccess(req.params.id, req.user);
    db.contributions = db.contributions.filter((item) => item.id !== contribution.id);
    persist();
    broadcastToProject(contribution.projectId, {
      entity: 'contribution',
      action: 'deleted',
      actor: publicUser(req.user),
    });
    res.json({ ok: true });
  }),
);

// ----------------------------- Products ------------------------------------

const PRIORITIES = new Set([1, 2, 3]);

function normalizeProduct(body, existing = null) {
  const current = existing || {
    title: '',
    url: '',
    imageUrl: '',
    price: 0,
    originalPrice: null,
    unitPrice: null,
    quantity: 1,
    priority: 2,
    pinned: false,
    purchased: false,
    description: '',
    characteristics: [],
    gallery: [],
  };
  const title =
    body.title !== undefined
      ? cleanText(body.title, 'название', { min: 1, max: 160 })
      : current.title;
  const url = body.url !== undefined ? cleanOptionalUrl(body.url, 'ссылка') : current.url;
  const imageUrl = body.imageUrl !== undefined ? cleanImageUrl(body.imageUrl) : current.imageUrl;
  const price =
    body.price !== undefined ? cleanMoney(body.price, 'цена', { min: 0 }) : current.price;
  const originalPrice =
    body.originalPrice !== undefined
      ? cleanOptionalMoney(body.originalPrice, 'цена без скидки')
      : current.originalPrice ?? null;
  const unitPrice =
    body.unitPrice !== undefined
      ? cleanOptionalMoney(body.unitPrice, 'цена за штуку')
      : current.unitPrice ?? null;
  const description =
    body.description !== undefined
      ? cleanText(body.description, 'описание', { max: 4000 })
      : current.description || '';
  const characteristics =
    body.characteristics !== undefined
      ? cleanCharacteristics(body.characteristics)
      : current.characteristics || [];
  const gallery =
    body.gallery !== undefined ? cleanGallery(body.gallery) : current.gallery || [];
  let quantity = current.quantity;
  if (body.quantity !== undefined) {
    quantity = Math.round(Number(body.quantity));
    assert(Number.isFinite(quantity) && quantity >= 1 && quantity <= 99, 400, 'Количество должно быть от 1 до 99');
  }
  let priority = current.priority;
  if (body.priority !== undefined) {
    priority = Number(body.priority);
    assert(PRIORITIES.has(priority), 400, 'Приоритет должен быть от 1 до 3');
  }
  const pinned = body.pinned !== undefined ? Boolean(body.pinned) : current.pinned;
  const purchased = body.purchased !== undefined ? Boolean(body.purchased) : current.purchased;
  return {
    title,
    url,
    imageUrl,
    price,
    originalPrice,
    unitPrice,
    quantity,
    priority,
    pinned,
    purchased,
    description,
    characteristics,
    gallery,
  };
}

app.post(
  '/api/projects/:projectId/products',
  requireAuth,
  requireProject,
  asyncRoute(async (req, res) => {
    const data = normalizeProduct(req.body || {});
    if (!data.gallery.length && data.imageUrl) data.gallery = [data.imageUrl];
    const product = {
      id: makeId('prd'),
      projectId: req.project.id,
      addedBy: req.user.id,
      ...data,
      purchasedAt: data.purchased ? new Date().toISOString() : null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.products.push(product);
    persist();
    broadcastToProject(req.project.id, {
      entity: 'product',
      action: 'created',
      actor: publicUser(req.user),
      title: product.title,
    });
    res.status(201).json(product);
  }),
);

function productWithAccess(id, user) {
  const product = db.products.find((item) => item.id === id);
  assert(product, 404, 'Товар не найден');
  assert(getMembership(user.id, product.projectId), 404, 'Товар не найден');
  return product;
}

app.patch(
  '/api/products/:id',
  requireAuth,
  asyncRoute(async (req, res) => {
    const product = productWithAccess(req.params.id, req.user);
    const wasPurchased = product.purchased;
    const data = normalizeProduct(req.body || {}, product);
    Object.assign(product, data);
    if (data.purchased !== wasPurchased) {
      product.purchasedAt = data.purchased ? new Date().toISOString() : null;
    }
    product.updatedAt = new Date().toISOString();
    persist();
    broadcastToProject(product.projectId, {
      entity: 'product',
      action: data.purchased !== wasPurchased ? (data.purchased ? 'purchased' : 'restored') : 'updated',
      actor: publicUser(req.user),
      title: product.title,
    });
    res.json(product);
  }),
);

app.delete(
  '/api/products/:id',
  requireAuth,
  asyncRoute(async (req, res) => {
    const product = productWithAccess(req.params.id, req.user);
    db.products = db.products.filter((item) => item.id !== product.id);
    persist();
    broadcastToProject(product.projectId, {
      entity: 'product',
      action: 'deleted',
      actor: publicUser(req.user),
      title: product.title,
    });
    res.json({ ok: true });
  }),
);

// ----------------------------- Trips ---------------------------------------

const TRIP_ITEM_TYPES = new Set(['ticket', 'hotel', 'document', 'note', 'link']);

function normalizeTrip(body, existing = null) {
  const current = existing || {
    title: '',
    destination: '',
    startDate: '',
    endDate: '',
    budget: 0,
    notes: '',
    coverImage: '',
    pinned: false,
  };
  const title =
    body.title !== undefined
      ? cleanText(body.title, 'название поездки', { min: 2, max: 120 })
      : current.title;
  const destination =
    body.destination !== undefined
      ? cleanText(body.destination, 'направление', { max: 120 })
      : current.destination || '';
  const startDate =
    body.startDate !== undefined
      ? cleanOptionalDate(body.startDate, 'дата начала')
      : current.startDate || '';
  const endDate =
    body.endDate !== undefined
      ? cleanOptionalDate(body.endDate, 'дата окончания')
      : current.endDate || '';
  const budget =
    body.budget !== undefined
      ? cleanMoney(body.budget, 'бюджет поездки', { min: 0, max: 1_000_000_000 })
      : current.budget || 0;
  const notes =
    body.notes !== undefined
      ? cleanText(body.notes, 'заметки', { max: 2000 })
      : current.notes || '';
  const coverImage =
    body.coverImage !== undefined ? cleanImageUrl(body.coverImage) : current.coverImage || '';
  const pinned = body.pinned !== undefined ? Boolean(body.pinned) : current.pinned;
  assert(
    !startDate || !endDate || endDate >= startDate,
    400,
    'Дата окончания не может быть раньше даты начала',
  );
  return { title, destination, startDate, endDate, budget, notes, coverImage, pinned };
}

function normalizeTripItem(body, existing = null) {
  const current = existing || {
    type: 'note',
    title: '',
    url: '',
    imageUrl: '',
    description: '',
    date: '',
    endDate: '',
    time: '',
    price: 0,
    address: '',
    confirmation: '',
    pinned: false,
  };
  const type = body.type !== undefined ? String(body.type) : current.type;
  assert(TRIP_ITEM_TYPES.has(type), 400, 'Неизвестный тип карточки');
  const title =
    body.title !== undefined
      ? cleanText(body.title, 'название', { min: 1, max: 160 })
      : current.title;
  const url = body.url !== undefined ? cleanOptionalUrl(body.url, 'ссылка') : current.url || '';
  const imageUrl =
    body.imageUrl !== undefined ? cleanImageUrl(body.imageUrl) : current.imageUrl || '';
  const description =
    body.description !== undefined
      ? cleanText(body.description, 'описание', { max: 2000 })
      : current.description || '';
  const date =
    body.date !== undefined ? cleanOptionalDate(body.date, 'дата') : current.date || '';
  const endDate =
    body.endDate !== undefined ? cleanOptionalDate(body.endDate, 'дата окончания') : current.endDate || '';
  const time = body.time !== undefined ? cleanTime(body.time) : current.time || '';
  const price =
    body.price !== undefined ? cleanMoney(body.price, 'стоимость', { min: 0, max: 1_000_000_000 }) : current.price || 0;
  const address =
    body.address !== undefined
      ? cleanText(body.address, 'адрес или маршрут', { max: 300 })
      : current.address || '';
  const confirmation =
    body.confirmation !== undefined
      ? cleanText(body.confirmation, 'номер брони или рейса', { max: 160 })
      : current.confirmation || '';
  const pinned = body.pinned !== undefined ? Boolean(body.pinned) : current.pinned;
  assert(
    !date || !endDate || endDate >= date,
    400,
    'Дата окончания не может быть раньше даты начала',
  );
  return {
    type,
    title,
    url,
    imageUrl,
    description,
    date,
    endDate,
    time,
    price,
    address,
    confirmation,
    pinned,
  };
}

function tripWithAccess(id, user) {
  const trip = db.trips.find((item) => item.id === id);
  assert(trip, 404, 'Путешествие не найдено');
  assert(getMembership(user.id, trip.projectId), 404, 'Путешествие не найдено');
  return trip;
}

function tripItemWithAccess(id, user) {
  const item = db.tripItems.find((entry) => entry.id === id);
  assert(item, 404, 'Карточка не найдена');
  const trip = db.trips.find((entry) => entry.id === item.tripId);
  assert(trip, 404, 'Путешествие не найдено');
  assert(getMembership(user.id, trip.projectId), 404, 'Карточка не найдена');
  return { item, trip };
}

app.post(
  '/api/projects/:projectId/trips',
  requireAuth,
  requireProject,
  asyncRoute(async (req, res) => {
    const data = normalizeTrip(req.body || {});
    const trip = {
      id: makeId('trp'),
      projectId: req.project.id,
      createdBy: req.user.id,
      ...data,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.trips.push(trip);
    persist();
    broadcastToProject(req.project.id, {
      entity: 'trip',
      action: 'created',
      actor: publicUser(req.user),
      title: trip.title,
    });
    res.status(201).json({ ...trip, items: [] });
  }),
);

app.patch(
  '/api/trips/:id',
  requireAuth,
  asyncRoute(async (req, res) => {
    const trip = tripWithAccess(req.params.id, req.user);
    Object.assign(trip, normalizeTrip(req.body || {}, trip));
    trip.updatedAt = new Date().toISOString();
    persist();
    broadcastToProject(trip.projectId, {
      entity: 'trip',
      action: 'updated',
      actor: publicUser(req.user),
      title: trip.title,
    });
    res.json({
      ...trip,
      items: db.tripItems.filter((item) => item.tripId === trip.id),
    });
  }),
);

app.delete(
  '/api/trips/:id',
  requireAuth,
  asyncRoute(async (req, res) => {
    const trip = tripWithAccess(req.params.id, req.user);
    const removedItems = db.tripItems.filter((item) => item.tripId === trip.id).length;
    db.trips = db.trips.filter((item) => item.id !== trip.id);
    db.tripItems = db.tripItems.filter((item) => item.tripId !== trip.id);
    persist();
    broadcastToProject(trip.projectId, {
      entity: 'trip',
      action: 'deleted',
      actor: publicUser(req.user),
      title: trip.title,
    });
    res.json({ ok: true, removedItems });
  }),
);

app.post(
  '/api/trips/:tripId/items',
  requireAuth,
  asyncRoute(async (req, res) => {
    const trip = tripWithAccess(req.params.tripId, req.user);
    const data = normalizeTripItem(req.body || {});
    const item = {
      id: makeId('tit'),
      tripId: trip.id,
      projectId: trip.projectId,
      addedBy: req.user.id,
      ...data,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    db.tripItems.push(item);
    persist();
    broadcastToProject(trip.projectId, {
      entity: 'tripItem',
      action: 'created',
      actor: publicUser(req.user),
      title: item.title,
    });
    res.status(201).json(item);
  }),
);

app.patch(
  '/api/trip-items/:id',
  requireAuth,
  asyncRoute(async (req, res) => {
    const { item, trip } = tripItemWithAccess(req.params.id, req.user);
    Object.assign(item, normalizeTripItem(req.body || {}, item));
    item.updatedAt = new Date().toISOString();
    persist();
    broadcastToProject(trip.projectId, {
      entity: 'tripItem',
      action: 'updated',
      actor: publicUser(req.user),
      title: item.title,
    });
    res.json(item);
  }),
);

app.delete(
  '/api/trip-items/:id',
  requireAuth,
  asyncRoute(async (req, res) => {
    const { item, trip } = tripItemWithAccess(req.params.id, req.user);
    db.tripItems = db.tripItems.filter((entry) => entry.id !== item.id);
    persist();
    broadcastToProject(trip.projectId, {
      entity: 'tripItem',
      action: 'deleted',
      actor: publicUser(req.user),
      title: item.title,
    });
    res.json({ ok: true });
  }),
);

// ----------------------------- Invites -------------------------------------

app.get(
  '/api/invites/:code',
  asyncRoute(async (req, res) => {
    const code = String(req.params.code || '');
    assert(validateInviteCode(code), 404, 'Приглашение не найдено');
    const project = db.projects.find((item) => item.inviteCode === code);
    assert(project, 404, 'Приглашение не найдено или уже недействительно');
    const owner = db.users.find((item) => item.id === project.ownerId);
    const session = getSession(req);
    res.json({
      projectName: project.name,
      ownerName: owner?.name || 'Партнёр',
      memberCount: db.memberships.filter((item) => item.projectId === project.id).length,
      alreadyMember: session ? Boolean(getMembership(session.user.id, project.id)) : false,
    });
  }),
);

app.post(
  '/api/invites/:code/accept',
  requireAuth,
  asyncRoute(async (req, res) => {
    const code = String(req.params.code || '');
    const project = db.projects.find((item) => item.inviteCode === code);
    assert(project, 404, 'Приглашение не найдено или уже недействительно');
    const existing = getMembership(req.user.id, project.id);
    if (!existing) {
      db.memberships.push({
        projectId: project.id,
        userId: req.user.id,
        role: 'member',
        joinedAt: new Date().toISOString(),
      });
      persist();
      broadcastToProject(project.id, {
        entity: 'member',
        action: 'joined',
        actor: publicUser(req.user),
      });
    }
    res.json({ projectId: project.id, alreadyMember: Boolean(existing) });
  }),
);

// ---------------------------- Metadata -------------------------------------

app.post(
  '/api/metadata',
  requireAuth,
  asyncRoute(async (req, res) => {
    const url = cleanOptionalUrl(req.body?.url, 'ссылка');
    assert(url, 400, 'Вставьте ссылку на товар');
    try {
      const metadata = await fetchMetadata(url);
      res.json({ ...metadata, url });
    } catch (error) {
      throw new HttpError(422, error.message || 'Не удалось загрузить данные по ссылке');
    }
  }),
);

const IMAGE_TYPES = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

app.get(
  '/api/image',
  asyncRoute(async (req, res) => {
    const source = String(req.query.url || '');
    assert(source.startsWith('http://') || source.startsWith('https://'), 400, 'Некорректная ссылка');
    const hash = crypto.createHash('sha256').update(source).digest('hex');
    const existing = Object.values(IMAGE_TYPES)
      .map((extension) => path.join(IMAGE_CACHE, `${hash}.${extension}`))
      .find((file) => fs.existsSync(file));
    if (existing) {
      const extension = path.extname(existing).slice(1);
      const type = Object.keys(IMAGE_TYPES).find((key) => IMAGE_TYPES[key] === extension);
      res.setHeader('Content-Type', type);
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      fs.createReadStream(existing).pipe(res);
      return;
    }
    try {
      const { buffer, contentType } = await fetchImage(source);
      const extension = IMAGE_TYPES[contentType];
      assert(extension, 415, 'Этот формат изображения не поддерживается');
      const file = path.join(IMAGE_CACHE, `${hash}.${extension}`);
      fs.writeFileSync(file, buffer);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.send(buffer);
    } catch (error) {
      res.status(404).json({ error: error.message || 'Изображение недоступно' });
    }
  }),
);

app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

// ---------------------------- WebSocket ------------------------------------

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });
const projectSockets = new Map();

function sendJson(socket, payload) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

function onlineUserIds(projectId) {
  const sockets = projectSockets.get(projectId);
  if (!sockets) return [];
  return [...new Set([...sockets].map((socket) => socket.userId))];
}

function broadcastPresence(projectId) {
  const sockets = projectSockets.get(projectId);
  if (!sockets) return;
  const payload = { type: 'presence', projectId, userIds: onlineUserIds(projectId) };
  sockets.forEach((socket) => sendJson(socket, payload));
}

function broadcastToProject(projectId, event) {
  const sockets = projectSockets.get(projectId);
  if (!sockets) return;
  const payload = {
    type: 'project:updated',
    projectId,
    ...event,
    at: new Date().toISOString(),
  };
  sockets.forEach((socket) => sendJson(socket, payload));
}

server.on('upgrade', (req, socket, head) => {
  let url;
  try {
    url = new URL(req.url, 'http://localhost');
  } catch {
    socket.destroy();
    return;
  }
  if (url.pathname !== '/ws') {
    socket.destroy();
    return;
  }
  const session = getSession(req);
  if (!session) {
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
    return;
  }
  const projectId = url.searchParams.get('projectId');
  if (!projectId || !getMembership(session.user.id, projectId)) {
    socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (websocket) => {
    websocket.userId = session.user.id;
    websocket.projectId = projectId;
    websocket.isAlive = true;
    wss.emit('connection', websocket, req);
  });
});

wss.on('connection', (socket) => {
  const projectId = socket.projectId;
  if (!projectSockets.has(projectId)) projectSockets.set(projectId, new Set());
  projectSockets.get(projectId).add(socket);
  sendJson(socket, { type: 'ready', projectId, userIds: onlineUserIds(projectId) });
  broadcastPresence(projectId);

  socket.on('pong', () => {
    socket.isAlive = true;
  });
  socket.on('close', () => {
    const sockets = projectSockets.get(projectId);
    if (sockets) {
      sockets.delete(socket);
      if (sockets.size === 0) projectSockets.delete(projectId);
    }
    broadcastPresence(projectId);
  });
  socket.on('error', () => {
    // The close handler removes the socket.
  });
});

const heartbeat = setInterval(() => {
  wss.clients.forEach((socket) => {
    if (socket.isAlive === false) {
      socket.terminate();
      return;
    }
    socket.isAlive = false;
    socket.ping();
  });
}, 30_000);
wss.on('close', () => clearInterval(heartbeat));

// ----------------------------- Static --------------------------------------

const dist = path.join(ROOT, 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(dist, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.type('text/plain').send('Очаг API запущен. Для интерфейса запустите Vite: npm run dev');
  });
}

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API-метод не найден' });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.status && Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) console.error('[api]', error);
  res.status(status).json({
    error: status >= 500 ? 'Внутренняя ошибка сервера' : error.message,
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Очаг доступен на http://127.0.0.1:${PORT}`);
});
