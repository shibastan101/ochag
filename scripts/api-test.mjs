import assert from 'node:assert/strict';
import WebSocket from 'ws';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:8787';
const stamp = Date.now();
const results = [];

async function request(path, { method = 'GET', body, cookie } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  const setCookies = response.headers.getSetCookie?.() || [];
  const cookieHeader = setCookies[0]?.split(';')[0] || null;
  return { status: response.status, json, cookie: cookieHeader };
}

function pass(name, detail = '') {
  results.push({ name, detail, ok: true });
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
}

function fail(name, error) {
  results.push({ name, detail: error.message, ok: false });
  console.error(`FAIL  ${name} — ${error.message}`);
}

// 1. Register owner
const ownerEmail = `owner-${stamp}@test.local`;
const ownerReg = await request('/api/auth/register', {
  method: 'POST',
  body: { name: 'Тест Владелец', email: ownerEmail, password: 'testpass123' },
});
assert.equal(ownerReg.status, 201);
assert.ok(ownerReg.cookie);
const ownerCookie = ownerReg.cookie;
pass('регистрация владельца', ownerReg.json.user.email);

// 2. Duplicate email rejected
const duplicate = await request('/api/auth/register', {
  method: 'POST',
  body: { name: 'Дубль', email: ownerEmail, password: 'testpass123' },
});
assert.equal(duplicate.status, 409);
pass('защита от повторной регистрации');

// 3. Create project
const created = await request('/api/projects', {
  method: 'POST',
  cookie: ownerCookie,
  body: { name: 'Тестовый проект', targetAmount: 500000 },
});
assert.equal(created.status, 201);
assert.equal(created.json.project.targetAmount, 500000);
const projectId = created.json.projectId;
const inviteCode = created.json.project.inviteCode;
pass('создание проекта', projectId);

// 4. Register partner and accept invite
const partnerEmail = `partner-${stamp}@test.local`;
const partnerReg = await request('/api/auth/register', {
  method: 'POST',
  body: { name: 'Тест Партнёр', email: partnerEmail, password: 'testpass123' },
});
assert.equal(partnerReg.status, 201);
const partnerCookie = partnerReg.cookie;
const inviteInfo = await request(`/api/invites/${inviteCode}`);
assert.equal(inviteInfo.status, 200);
assert.equal(inviteInfo.json.projectName, 'Тестовый проект');
const accepted = await request(`/api/invites/${inviteCode}/accept`, {
  method: 'POST',
  cookie: partnerCookie,
});
assert.equal(accepted.status, 200);
assert.equal(accepted.json.projectId, projectId);
pass('приглашение и вступление партнёра');

// 5. Contributions from both
const ownerContribution = await request(`/api/projects/${projectId}/contributions`, {
  method: 'POST',
  cookie: ownerCookie,
  body: { amount: 100000, date: '2026-11-20', comment: 'Первый взнос' },
});
assert.equal(ownerContribution.status, 201);
const partnerContribution = await request(`/api/projects/${projectId}/contributions`, {
  method: 'POST',
  cookie: partnerCookie,
  body: { amount: 50000, date: '2026-11-21', comment: 'Второй взнос' },
});
assert.equal(partnerContribution.status, 201);

// 6. WebSocket realtime event
const wsEvent = await new Promise((resolve, reject) => {
  const wsBase = BASE.replace(/^http/i, 'ws');
  const socket = new WebSocket(`${wsBase}/ws?projectId=${projectId}`, {
    headers: { Cookie: ownerCookie },
  });
  const timer = setTimeout(() => {
    socket.close();
    reject(new Error('WebSocket не прислал событие за 5 секунд'));
  }, 5000);
  socket.on('message', async (raw) => {
    const message = JSON.parse(raw.toString());
    if (message.type === 'ready') {
      const response = await request(`/api/projects/${projectId}/contributions`, {
        method: 'POST',
        cookie: partnerCookie,
        body: { amount: 25000, date: '2026-11-22', comment: 'Realtime взнос' },
      });
      assert.equal(response.status, 201);
    }
    if (message.type === 'project:updated' && message.entity === 'contribution') {
      clearTimeout(timer);
      socket.close();
      resolve(message);
    }
  });
  socket.on('error', (error) => {
    clearTimeout(timer);
    reject(error);
  });
});
assert.equal(wsEvent.actor.email, partnerEmail);
pass('синхронизация в реальном времени', 'WebSocket project:updated');

const project = await request(`/api/projects/${projectId}`, { cookie: ownerCookie });
assert.equal(project.status, 200);
assert.equal(
  project.json.contributions.reduce((sum, item) => sum + item.amount, 0),
  175000,
);
assert.equal(project.json.members.length, 2);
pass('общий бюджет и участники', '175 000 ₽, 2 участника');

// 7. Products
const product = await request(`/api/projects/${projectId}/products`, {
  method: 'POST',
  cookie: ownerCookie,
  body: {
    title: 'Тестовый диван',
    url: 'https://www.ozon.ru/search/?text=диван',
    imageUrl: '/products/sofa.svg',
    price: 45000,
    originalPrice: 59000,
    unitPrice: 45000,
    quantity: 2,
    priority: 3,
    pinned: true,
    description: 'Тестовое описание товара',
    characteristics: [{ name: 'Материал', value: 'Рогожка' }],
    gallery: ['/products/sofa.svg'],
  },
});
assert.equal(product.status, 201);
assert.equal(product.json.originalPrice, 59000);
assert.equal(product.json.description, 'Тестовое описание товара');
assert.equal(product.json.characteristics.length, 1);
assert.equal(product.json.gallery.length, 1);
const productId = product.json.id;
const patched = await request(`/api/products/${productId}`, {
  method: 'PATCH',
  cookie: partnerCookie,
  body: { purchased: true },
});
assert.equal(patched.status, 200);
assert.equal(patched.json.purchased, true);
const projectAfterProduct = await request(`/api/projects/${projectId}`, { cookie: partnerCookie });
assert.equal(projectAfterProduct.json.products[0].purchased, true);
pass('товары, Ozon-поля и совместное редактирование');

// 8. Travel CRUD and isolation.
const strangerEmail = `stranger-${stamp}@test.local`;
const strangerReg = await request('/api/auth/register', {
  method: 'POST',
  body: { name: 'Посторонний', email: strangerEmail, password: 'testpass123' },
});
const strangerCookie = strangerReg.cookie;
const trip = await request(`/api/projects/${projectId}/trips`, {
  method: 'POST',
  cookie: ownerCookie,
  body: {
    title: 'Тестовая поездка',
    destination: 'Казань',
    startDate: '2027-03-10',
    endDate: '2027-03-14',
    budget: 60000,
    notes: 'Проверить поездку',
    pinned: true,
  },
});
assert.equal(trip.status, 201);
assert.equal(trip.json.title, 'Тестовая поездка');
const tripId = trip.json.id;
const ticket = await request(`/api/trips/${tripId}/items`, {
  method: 'POST',
  cookie: partnerCookie,
  body: {
    type: 'ticket',
    title: 'Поезд Москва — Казань',
    date: '2027-03-10',
    time: '08:30',
    price: 4200,
    confirmation: '123А',
    pinned: true,
  },
});
assert.equal(ticket.status, 201);
assert.equal(ticket.json.type, 'ticket');
const tripPatch = await request(`/api/trips/${tripId}`, {
  method: 'PATCH',
  cookie: ownerCookie,
  body: { budget: 70000 },
});
assert.equal(tripPatch.status, 200);
const projectWithTrip = await request(`/api/projects/${projectId}`, { cookie: ownerCookie });
const loadedTrip = projectWithTrip.json.trips.find((item) => item.id === tripId);
assert.equal(loadedTrip.budget, 70000);
assert.equal(loadedTrip.items[0].confirmation, '123А');
const strangerTrip = await request(`/api/trips/${tripId}`, {
  method: 'PATCH',
  cookie: strangerCookie,
  body: { title: 'Чужая поездка' },
});
assert.equal(strangerTrip.status, 404);
const tripDelete = await request(`/api/trips/${tripId}`, {
  method: 'DELETE',
  cookie: ownerCookie,
});
assert.equal(tripDelete.status, 200);
assert.equal(tripDelete.json.removedItems, 1);
pass('путешествия, карточки билетов и изоляция проекта');

// 9. Access isolation
const forbidden = await request(`/api/projects/${projectId}`, { cookie: strangerCookie });
assert.equal(forbidden.status, 404);
pass('изоляция чужого проекта');

// 9. Goal edit
const goalEdit = await request(`/api/projects/${projectId}`, {
  method: 'PATCH',
  cookie: ownerCookie,
  body: { targetAmount: 750000 },
});
assert.equal(goalEdit.status, 200);
assert.equal(goalEdit.json.project.targetAmount, 750000);
pass('изменение цели проекта');

// 10. Validation and auth
const badLogin = await request('/api/auth/login', {
  method: 'POST',
  body: { email: ownerEmail, password: 'wrong-password' },
});
assert.equal(badLogin.status, 401);
const badInvite = await request('/api/invites/not-a-real-code');
assert.equal(badInvite.status, 404);
const badProduct = await request(`/api/projects/${projectId}/products`, {
  method: 'POST',
  cookie: ownerCookie,
  body: { title: '', price: 1 },
});
assert.equal(badProduct.status, 400);
pass('валидация и ошибки авторизации');

// 11. SSRF protection for metadata and image proxy
const localMetadata = await request('/api/metadata', {
  method: 'POST',
  cookie: ownerCookie,
  body: { url: 'http://127.0.0.1:8787/api/health' },
});
assert.equal(localMetadata.status, 422);
const localImage = await request('/api/image?url=http%3A%2F%2F127.0.0.1%3A8787%2Ffavicon.svg');
assert.equal(localImage.status, 404);
pass('защита от SSRF', 'локальные адреса заблокированы');

// 12. External metadata — network may be unavailable, record result without failing.
const externalMetadata = await request('/api/metadata', {
  method: 'POST',
  cookie: ownerCookie,
  body: { url: 'https://example.com/' },
});
console.log(
  `INFO  внешний парсинг: HTTP ${externalMetadata.status}` +
    (externalMetadata.json?.title ? `, title="${externalMetadata.json.title}"` : ''),
);
pass('эндпоинт метаданных отвечает', `HTTP ${externalMetadata.status}`);

const failures = results.filter((item) => !item.ok);
console.log(`\n${results.length - failures.length}/${results.length} проверок пройдено`);
if (failures.length) process.exitCode = 1;
