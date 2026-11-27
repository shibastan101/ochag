import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = process.env.DATA_FILE
  ? path.resolve(process.env.DATA_FILE)
  : path.join(__dirname, 'data.json');

export const AVATAR_COLORS = ['#C75B4A', '#2F6350', '#B07A2E', '#5C5E8E', '#A34F6B', '#47747D'];

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  try {
    const [salt, hash] = String(stored).split(':');
    if (!salt || !hash) return false;
    const candidate = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hash, 'hex');
    return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}

const daysAgo = (days) => {
  const date = new Date(Date.now() - days * 86_400_000);
  return date.toISOString().slice(0, 10);
};

const daysAhead = (days) => {
  const date = new Date(Date.now() + days * 86_400_000);
  return date.toISOString().slice(0, 10);
};

const hoursAgo = (hours) => new Date(Date.now() - hours * 3_600_000).toISOString();

function seedDatabase() {
  const now = new Date().toISOString();
  const anna = {
    id: 'usr_anna',
    name: 'Аня',
    email: 'anna@ochag.app',
    passwordHash: hashPassword('demo1234'),
    color: AVATAR_COLORS[0],
    createdAt: hoursAgo(24 * 120),
  };
  const max = {
    id: 'usr_max',
    name: 'Максим',
    email: 'max@ochag.app',
    passwordHash: hashPassword('demo1234'),
    color: AVATAR_COLORS[1],
    createdAt: hoursAgo(24 * 118),
  };

  const project = {
    id: 'prj_demo',
    name: 'Ремонт квартиры',
    targetAmount: 1_200_000,
    ownerId: anna.id,
    inviteCode: 'ochag-demo1',
    createdAt: hoursAgo(24 * 120),
  };

  const contributions = [
    ['cnt_1', anna.id, 120_000, 88, 'Стартуем! Отложили с первой зарплаты'],
    ['cnt_2', max.id, 80_000, 74, 'Продал старый велосипед'],
    ['cnt_3', anna.id, 100_000, 51, 'Отпускные'],
    ['cnt_4', max.id, 96_000, 29, 'Ежемесячный взнос'],
    ['cnt_5', anna.id, 72_000, 9, 'Премия за проект'],
  ].map(([id, userId, amount, days, comment]) => ({
    id,
    projectId: project.id,
    userId,
    amount,
    date: daysAgo(days),
    comment,
    createdAt: hoursAgo(days * 24 + 2),
  }));

  const products = [
    {
      id: 'prd_sofa',
      title: 'Диван «Стокгольм»',
      url: 'https://www.ozon.ru/search/?text=диван+стокгольм',
      imageUrl: '/products/sofa.svg',
      gallery: ['/products/sofa.svg'],
      price: 89_990,
      originalPrice: 109_990,
      unitPrice: 89_990,
      description: 'Трёхместный диван с глубокими сиденьями и съёмными чехлами. Каркас из массива бука, обивка — плотный велюр.',
      characteristics: [
        { name: 'Материал обивки', value: 'Велюр' },
        { name: 'Каркас', value: 'Массив бука' },
        { name: 'Ширина', value: '220 см' },
      ],
      quantity: 1,
      priority: 3,
      pinned: true,
      purchased: false,
      createdAt: hoursAgo(24 * 26),
    },
    {
      id: 'prd_table',
      title: 'Обеденный стол из дуба',
      url: 'https://www.wildberries.ru/catalog/0/search.aspx?search=обеденный+стол+дуб',
      imageUrl: '/products/table.svg',
      gallery: ['/products/table.svg'],
      price: 54_500,
      originalPrice: null,
      unitPrice: 54_500,
      description: 'Стол из массива дуба с натуральным маслом. Устойчив к бытовым загрязнениям, подходит для ежедневных завтраков и больших ужинов.',
      characteristics: [
        { name: 'Материал', value: 'Массив дуба' },
        { name: 'Длина', value: '180 см' },
        { name: 'Высота', value: '76 см' },
      ],
      quantity: 1,
      priority: 3,
      pinned: true,
      purchased: false,
      createdAt: hoursAgo(24 * 23),
    },
    {
      id: 'prd_lamp',
      title: 'Светильник Arc',
      url: 'https://market.yandex.ru/search?text=светильник+arc',
      imageUrl: '/products/lamp.svg',
      price: 12_900,
      quantity: 2,
      priority: 2,
      pinned: false,
      purchased: false,
      createdAt: hoursAgo(24 * 17),
    },
    {
      id: 'prd_rug',
      title: 'Ковёр Berber, 200 × 300',
      url: 'https://www.ozon.ru/search/?text=ковёр+berber',
      imageUrl: '/products/rug.svg',
      price: 24_900,
      quantity: 1,
      priority: 2,
      pinned: false,
      purchased: false,
      createdAt: hoursAgo(24 * 12),
    },
    {
      id: 'prd_paint',
      title: 'Краска «Тихий олив»',
      url: 'https://market.yandex.ru/search?text=краска+тихий+олив',
      imageUrl: '/products/paint.svg',
      price: 8_400,
      quantity: 4,
      priority: 1,
      pinned: false,
      purchased: false,
      createdAt: hoursAgo(24 * 7),
    },
    {
      id: 'prd_shelf',
      title: 'Стеллаж для гостиной',
      url: 'https://www.wildberries.ru/catalog/0/search.aspx?search=стеллаж+для+гостиной',
      imageUrl: '/products/shelf.svg',
      price: 7_999,
      quantity: 2,
      priority: 1,
      pinned: false,
      purchased: false,
      createdAt: hoursAgo(24 * 3),
    },
    {
      id: 'prd_chair',
      title: 'Кресло «Пелла»',
      url: 'https://www.ozon.ru/search/?text=кресло+пелла',
      imageUrl: '/products/chair.svg',
      price: 34_990,
      quantity: 1,
      priority: 2,
      pinned: false,
      purchased: true,
      purchasedAt: hoursAgo(24 * 12),
      createdAt: hoursAgo(24 * 35),
    },
  ].map((product) => ({
    projectId: project.id,
    addedBy: product.id === 'prd_lamp' || product.id === 'prd_paint' ? max.id : anna.id,
    updatedAt: product.createdAt,
    purchasedAt: product.purchasedAt || null,
    originalPrice: null,
    unitPrice: product.price,
    description: '',
    characteristics: [],
    gallery: [product.imageUrl],
    ...product,
  }));

  const trip = {
    id: 'trp_sochi',
    projectId: project.id,
    title: 'Поездка в Сочи',
    destination: 'Сочи, Россия',
    startDate: daysAhead(52),
    endDate: daysAhead(59),
    budget: 140_000,
    notes: 'Море, горы и немного лени. Проверить прогноз и взять кроссовки для набережной.',
    coverImage: '',
    pinned: true,
    createdBy: anna.id,
    createdAt: hoursAgo(24 * 8),
    updatedAt: hoursAgo(20),
  };

  const tripItems = [
    {
      id: 'tit_flight',
      tripId: trip.id,
      projectId: project.id,
      type: 'ticket',
      title: 'Авиабилеты Москва — Сочи',
      url: 'https://www.aviasales.ru/',
      imageUrl: '',
      description: 'Вылет из Шереметьево, обратно через неделю. Багаж включён.',
      date: trip.startDate,
      endDate: trip.endDate,
      time: '09:40',
      price: 24_600,
      address: 'SVO → AER',
      confirmation: 'SU 1124',
      pinned: true,
      addedBy: anna.id,
      createdAt: hoursAgo(24 * 7),
      updatedAt: hoursAgo(24 * 7),
    },
    {
      id: 'tit_hotel',
      tripId: trip.id,
      projectId: project.id,
      type: 'hotel',
      title: 'Отель «Морской бриз»',
      url: 'https://www.ozon.ru/travel/',
      imageUrl: '',
      description: 'Номер с балконом и видом на море, завтрак включён.',
      date: trip.startDate,
      endDate: trip.endDate,
      time: '14:00',
      price: 68_000,
      address: 'Сочи, ул. Приморская, 12',
      confirmation: 'BRZ-88421',
      pinned: true,
      addedBy: max.id,
      createdAt: hoursAgo(24 * 6),
      updatedAt: hoursAgo(24 * 6),
    },
    {
      id: 'tit_doc',
      tripId: trip.id,
      projectId: project.id,
      type: 'document',
      title: 'Страховка на поездку',
      url: '',
      imageUrl: '',
      description: 'Медицинская страховка на двоих, покрытие 50 000 €.',
      date: trip.endDate,
      endDate: '',
      time: '',
      price: 3_200,
      address: '',
      confirmation: 'POL-2026-0912',
      pinned: false,
      addedBy: anna.id,
      createdAt: hoursAgo(24 * 5),
      updatedAt: hoursAgo(24 * 5),
    },
    {
      id: 'tit_note',
      tripId: trip.id,
      projectId: project.id,
      type: 'note',
      title: 'Что взять с собой',
      url: '',
      imageUrl: '',
      description: 'Купальники, солнцезащитный крем, кроссовки, лёгкая куртка на вечер, документы в одной папке.',
      date: '',
      endDate: '',
      time: '',
      price: 0,
      address: '',
      confirmation: '',
      pinned: false,
      addedBy: max.id,
      createdAt: hoursAgo(24 * 4),
      updatedAt: hoursAgo(24 * 4),
    },
  ];

  return {
    version: 2,
    users: [anna, max],
    sessions: [],
    projects: [project],
    memberships: [
      { projectId: project.id, userId: anna.id, role: 'owner', joinedAt: project.createdAt },
      { projectId: project.id, userId: max.id, role: 'member', joinedAt: hoursAgo(24 * 117) },
    ],
    contributions,
    products,
    trips: [trip],
    tripItems,
    createdAt: now,
  };
}

let db = null;

export function initStore() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  if (fs.existsSync(DATA_FILE)) {
    try {
      db = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      db.sessions = db.sessions || [];
      db.memberships = db.memberships || [];
      db.contributions = db.contributions || [];
      db.products = db.products || [];
      db.trips = db.trips || [];
      db.tripItems = db.tripItems || [];
      db.products = db.products.map((product) => ({
        originalPrice: null,
        unitPrice: null,
        description: '',
        characteristics: [],
        gallery: product.imageUrl ? [product.imageUrl] : [],
        ...product,
      }));
      db.trips = db.trips.map((trip) => ({
        destination: '',
        startDate: '',
        endDate: '',
        budget: 0,
        notes: '',
        coverImage: '',
        pinned: false,
        ...trip,
      }));
      db.tripItems = db.tripItems.map((item) => ({
        type: 'link',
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
        ...item,
      }));
      db.version = Math.max(db.version || 1, 2);
    } catch (error) {
      throw new Error(`Не удалось прочитать базу данных ${DATA_FILE}: ${error.message}`);
    }
  } else {
    db = seedDatabase();
    persist();
  }
  return db;
}

export function getDb() {
  if (!db) initStore();
  return db;
}

export function persist() {
  const temporary = `${DATA_FILE}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(temporary, DATA_FILE);
}

export function validateInviteCode(code) {
  return typeof code === 'string' && /^[a-z0-9-]{4,40}$/i.test(code);
}

export function makeId(prefix) {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

export function makeInviteCode() {
  return crypto.randomBytes(5).toString('hex').slice(0, 9);
}
