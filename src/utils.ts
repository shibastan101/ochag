import type { Priority, TripItemType } from './types';

const moneyFormatter = new Intl.NumberFormat('ru-RU', {
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
});

const dateWithYearFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});



export function money(value: number): string {
  return `${moneyFormatter.format(Math.round(value || 0))}\u00a0₽`;
}

export function number(value: number): string {
  return moneyFormatter.format(Math.round(value || 0));
}

export function parseMoneyInput(value: string): number {
  const cleaned = value.replace(/[^\d]/g, '');
  return cleaned ? Number(cleaned) : 0;
}

export function formatDate(value: string, withYear = false): string {
  if (!value) return '';
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return (withYear || !sameYear ? dateWithYearFormatter : dateFormatter).format(date);
}

export function todayInput(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function plural(
  count: number,
  one: string,
  few: string,
  many: string,
): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function productTotal(price: number, quantity: number): number {
  return (price || 0) * (quantity || 1);
}

export function discountPercent(price: number, originalPrice?: number | null): number {
  if (!originalPrice || originalPrice <= price || originalPrice <= 0) return 0;
  return Math.round((1 - price / originalPrice) * 100);
}

export function formatDateRange(startDate: string, endDate: string): string {
  if (!startDate && !endDate) return 'Даты не выбраны';
  if (!endDate) return formatDate(startDate, true);
  if (!startDate) return formatDate(endDate, true);
  const start = new Date(`${startDate}T12:00:00`);
  const end = new Date(`${endDate}T12:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startDate} — ${endDate}`;
  }
  const currentYear = new Date().getFullYear();
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  if (sameMonth) {
    const endMonth = dateFormatter.format(end).replace(/^\d+\s*/, '');
    return `${start.getDate()}–${end.getDate()} ${endMonth}${
      end.getFullYear() === currentYear ? '' : ` ${end.getFullYear()}`
    }`;
  }
  const left = dateFormatter.format(start);
  const right = dateFormatter.format(end);
  const year =
    end.getFullYear() === currentYear ? '' : ` ${end.getFullYear()}`;
  return `${left} — ${right}${year}`;
}

export function imageSrc(url: string): string {
  if (!url) return '';
  if (url.startsWith('/')) return url;
  if (/^https?:\/\//i.test(url)) return `/api/image?url=${encodeURIComponent(url)}`;
  return '';
}

export const PRIORITY_META: Record<Priority, { label: string; short: string; tone: string }> = {
  3: { label: 'Очень важно', short: 'Важно', tone: 'high' },
  2: { label: 'Средне', short: 'Средне', tone: 'medium' },
  1: { label: 'Потом', short: 'Потом', tone: 'low' },
};

export const TRIP_TYPE_META: Record<
  TripItemType,
  {
    label: string;
    plural: string;
    dateLabel: string;
    endDateLabel?: string;
    timeLabel?: string;
    addressLabel?: string;
    confirmationLabel?: string;
    emptyTitle: string;
    emptyHint: string;
  }
> = {
  ticket: {
    label: 'Билет',
    plural: 'Билеты',
    dateLabel: 'Дата отправления',
    endDateLabel: 'Дата возвращения',
    timeLabel: 'Время',
    addressLabel: 'Маршрут',
    confirmationLabel: 'Рейс или поезд',
    emptyTitle: 'Билеты ещё не добавлены',
    emptyHint: 'Сохраните рейс, поезд или другой проездной документ.',
  },
  hotel: {
    label: 'Отель',
    plural: 'Отель и жильё',
    dateLabel: 'Дата заезда',
    endDateLabel: 'Дата выезда',
    timeLabel: 'Время заезда',
    addressLabel: 'Адрес',
    confirmationLabel: 'Номер брони',
    emptyTitle: 'Жильё ещё не выбрано',
    emptyHint: 'Добавьте отель, апартаменты или адрес, где остановитесь.',
  },
  document: {
    label: 'Документ',
    plural: 'Документы',
    dateLabel: 'Действует до',
    confirmationLabel: 'Номер документа',
    emptyTitle: 'Документы не добавлены',
    emptyHint: 'Визы, страховки и другие важные документы с датой окончания.',
  },
  link: {
    label: 'Ссылка',
    plural: 'Ссылки',
    dateLabel: 'Дата',
    emptyTitle: 'Полезных ссылок пока нет',
    emptyHint: 'Карта, гид, сайт ресторана или любая нужная ссылка.',
  },
  note: {
    label: 'Заметка',
    plural: 'Заметки',
    dateLabel: 'Дата',
    emptyTitle: 'Заметок пока нет',
    emptyHint: 'Что взять с собой, куда сходить и что не забыть.',
  },
};

export function hostFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function inviteCodeFromInput(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const parts = parsed.pathname.split('/').filter(Boolean);
    return parts[0] === 'invite' ? parts[1] || '' : '';
  } catch {
    return trimmed.replace(/^#/, '');
  }
}
