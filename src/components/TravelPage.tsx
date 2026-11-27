import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BedDouble,
  CalendarDays,
  Clock3,
  Compass,
  FileCheck2,
  Link2,
  MapPin,
  NotebookPen,
  Pencil,
  Pin,
  PinOff,
  Plane,
  Plus,
  Sparkles,
  Ticket,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  Member,
  Trip,
  TripInput,
  TripItem,
  TripItemInput,
  TripItemType,
  User,
  WorkspaceData,
} from '../types';
import {
  formatDate,
  formatDateRange,
  imageSrc,
  money,
  plural,
  TRIP_TYPE_META,
} from '../utils';
import {
  Avatar,
  Button,
  ConfirmDialog,
  EmptyState,
  IconButton,
} from './ui';
import { TripModal } from './TripModal';
import { TripItemModal } from './TripItemModal';

const TYPE_ICONS: Record<TripItemType, typeof Plane> = {
  ticket: Ticket,
  hotel: BedDouble,
  document: FileCheck2,
  link: Link2,
  note: NotebookPen,
};

const TYPE_ORDER: TripItemType[] = ['ticket', 'hotel', 'document', 'link', 'note'];

function tripSpent(trip: Trip): number {
  return trip.items.reduce((sum, item) => sum + (item.price || 0), 0);
}

function daysUntil(date: string): number | null {
  if (!date) return null;
  const target = new Date(`${date}T12:00:00`).getTime();
  if (Number.isNaN(target)) return null;
  return Math.ceil((target - Date.now()) / 86_400_000);
}

function sortTrips(trips: Trip[]): Trip[] {
  return [...trips].sort((a, b) => {
    if (a.pinned !== b.pinned) return Number(b.pinned) - Number(a.pinned);
    if (a.startDate && b.startDate) return a.startDate.localeCompare(b.startDate);
    if (a.startDate) return -1;
    if (b.startDate) return 1;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

function TripItemRow({
  item,
  onEdit,
  onDelete,
  onTogglePin,
}: {
  item: TripItem;
  onEdit: () => void;
  onDelete: () => void;
  onTogglePin: () => void;
}) {
  const Icon = TYPE_ICONS[item.type];
  const meta = TRIP_TYPE_META[item.type];
  const image = imageSrc(item.imageUrl);
  const expiryDays = item.type === 'document' ? daysUntil(item.date) : null;
  const dateText = item.endDate
    ? formatDateRange(item.date, item.endDate)
    : item.date
      ? formatDate(item.date)
      : '';
  const secondary = [
    dateText,
    item.time,
    item.address,
    item.confirmation ? `${meta.confirmationLabel || 'Номер'}: ${item.confirmation}` : '',
  ].filter(Boolean);

  return (
    <article className="trip-item-row">
      <div className={`trip-item-icon trip-item-icon--${item.type}`}>
        {image ? <img src={image} alt="" /> : <Icon size={19} />}
      </div>
      <div className="trip-item-main">
        <div className="trip-item-title-row">
          <h4>{item.title}</h4>
          <span className={`trip-type-chip trip-type-chip--${item.type}`}>
            <Icon size={12} /> {meta.label}
          </span>
          {item.pinned && (
            <span className="trip-pinned-mark">
              <Pin size={11} fill="currentColor" /> закреплено
            </span>
          )}
        </div>
        {secondary.length > 0 && (
          <div className="trip-item-meta">
            {item.date && (
              <span>
                <CalendarDays size={13} />
                {dateText}
              </span>
            )}
            {item.time && (
              <span>
                <Clock3 size={13} />
                {item.time}
              </span>
            )}
            {item.address && (
              <span>
                <MapPin size={13} />
                {item.address}
              </span>
            )}
            {item.confirmation && (
              <span className="trip-confirmation">
                {meta.confirmationLabel || 'Номер'}: {item.confirmation}
              </span>
            )}
            {expiryDays !== null && expiryDays >= 0 && expiryDays <= 30 && (
              <span className="trip-expiry trip-expiry--soon">
                {expiryDays === 0 ? 'истекает сегодня' : `осталось ${expiryDays} дн.`}
              </span>
            )}
            {expiryDays !== null && expiryDays < 0 && (
              <span className="trip-expiry trip-expiry--expired">срок истёк</span>
            )}
          </div>
        )}
        {item.description && <p className="trip-item-description">{item.description}</p>}
        {item.url && (
          <a
            className="trip-item-link"
            href={item.url}
            target="_blank"
            rel="noreferrer noopener"
          >
            Открыть ссылку <ArrowUpRight size={13} />
          </a>
        )}
      </div>
      <div className="trip-item-side">
        {item.price > 0 && <strong>{money(item.price)}</strong>}
        <div className="trip-item-actions">
          <IconButton label="Редактировать деталь" onClick={onEdit}>
            <Pencil size={14} />
          </IconButton>
          <IconButton label="Удалить деталь" className="danger-icon" onClick={onDelete}>
            <Trash2 size={14} />
          </IconButton>
          <button
            type="button"
            className={`trip-pin-toggle ${item.pinned ? 'is-active' : ''}`}
            onClick={onTogglePin}
            aria-label={item.pinned ? 'Открепить деталь' : 'Закрепить деталь'}
            title={item.pinned ? 'Открепить' : 'Закрепить наверху'}
          >
            {item.pinned ? <Pin size={14} fill="currentColor" /> : <PinOff size={14} />}
          </button>
        </div>
      </div>
    </article>
  );
}

function TripCard({
  trip,
  member,
  onOpen,
  onEdit,
  onDelete,
  onTogglePin,
}: {
  trip: Trip;
  member?: Member;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onTogglePin: () => void;
}) {
  const spent = tripSpent(trip);
  const progress = trip.budget > 0 ? Math.min(100, (spent / trip.budget) * 100) : 0;
  const image = imageSrc(trip.coverImage);

  return (
    <article
      className={`trip-card ${trip.pinned ? 'is-pinned' : ''}`}
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen();
        }
      }}
    >
      <div className="trip-cover">
        {image ? (
          <img src={image} alt="" />
        ) : (
          <div className="trip-cover-art" aria-hidden="true">
            <span className="trip-sun" />
            <span className="trip-cloud trip-cloud--one" />
            <span className="trip-cloud trip-cloud--two" />
            <span className="trip-route" />
            <Plane className="trip-plane" size={32} strokeWidth={1.5} />
          </div>
        )}
        <div className="trip-cover-overlay" />
        <div className="trip-card-top">
          <span className="trip-cover-badge">
            {trip.pinned ? <Pin size={11} fill="currentColor" /> : <Plane size={11} />}
            {trip.pinned ? 'Закреплено' : 'Путешествие'}
          </span>
          <div className="trip-card-actions" onClick={(event) => event.stopPropagation()}>
            <button
              type="button"
              className={`trip-pin-toggle ${trip.pinned ? 'is-active' : ''}`}
              onClick={onTogglePin}
              aria-label={trip.pinned ? 'Открепить путешествие' : 'Закрепить путешествие'}
              title={trip.pinned ? 'Открепить' : 'Закрепить'}
            >
              {trip.pinned ? <Pin size={14} fill="currentColor" /> : <PinOff size={14} />}
            </button>
            <button type="button" onClick={onEdit} aria-label="Редактировать путешествие" title="Редактировать">
              <Pencil size={14} />
            </button>
            <button
              type="button"
              className="danger-icon"
              onClick={onDelete}
              aria-label="Удалить путешествие"
              title="Удалить"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
        <div className="trip-cover-copy">
          <span>
            <MapPin size={12} /> {trip.destination || 'Куда угодно'}
          </span>
          <h3>{trip.title}</h3>
          <p>
            <CalendarDays size={13} />
            {formatDateRange(trip.startDate, trip.endDate)}
          </p>
        </div>
      </div>
      <div className="trip-card-body">
        <div className="trip-card-stat">
          <span>{trip.budget > 0 ? 'Бюджет поездки' : 'Запланировано'}</span>
          <strong>{trip.budget > 0 ? money(trip.budget) : money(spent)}</strong>
        </div>
        <div className="trip-card-stat">
          <span>Уже в плане</span>
          <strong>{money(spent)}</strong>
        </div>
        <div className="trip-card-stat">
          <span>Деталей</span>
          <strong>{trip.items.length}</strong>
        </div>
        {trip.budget > 0 && (
          <div className="trip-budget-line">
            <span style={{ width: `${Math.max(progress, 2)}%` }} />
          </div>
        )}
        <div className="trip-card-foot">
          <div className="trip-card-types">
            {TYPE_ORDER.filter((type) => trip.items.some((item) => item.type === type))
              .slice(0, 4)
              .map((type) => {
                const Icon = TYPE_ICONS[type];
                const count = trip.items.filter((item) => item.type === type).length;
                return (
                  <span key={type} className={`trip-mini-type trip-mini-type--${type}`}>
                    <Icon size={12} /> {count}
                  </span>
                );
              })}
            {trip.items.length === 0 && <span className="trip-empty-hint">Деталей пока нет</span>}
          </div>
          {member && (
            <span className="trip-card-author">
              <Avatar name={member.name} color={member.color} size={21} />
              {member.name}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

export function TravelPage({
  data,
  currentUser,
  onlineIds,
  onAddTrip,
  onUpdateTrip,
  onDeleteTrip,
  onAddTripItem,
  onUpdateTripItem,
  onDeleteTripItem,
  notify,
}: {
  data: WorkspaceData;
  currentUser: User;
  onlineIds: string[];
  onAddTrip: (input: TripInput) => Promise<Trip>;
  onUpdateTrip: (id: string, input: Partial<TripInput>) => Promise<Trip>;
  onDeleteTrip: (id: string) => Promise<void>;
  onAddTripItem: (tripId: string, input: TripItemInput) => Promise<TripItem>;
  onUpdateTripItem: (id: string, input: Partial<TripItemInput>) => Promise<TripItem>;
  onDeleteTripItem: (id: string) => Promise<void>;
  notify: (title: string, message?: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [tripModal, setTripModal] = useState<
    { mode: 'create' } | { mode: 'edit'; trip: Trip } | null
  >(null);
  const [itemModal, setItemModal] = useState<
    | { mode: 'add'; trip: Trip; type: TripItemType }
    | { mode: 'edit'; trip: Trip; item: TripItem }
    | null
  >(null);
  const [deleteTrip, setDeleteTrip] = useState<Trip | null>(null);
  const [deleteItem, setDeleteItem] = useState<{ trip: Trip; item: TripItem } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const trips = useMemo(() => sortTrips(data.trips || []), [data.trips]);
  const selectedTrip = selectedTripId ? trips.find((trip) => trip.id === selectedTripId) : null;
  const memberMap = useMemo(() => new Map(data.members.map((member) => [member.id, member])), [data.members]);

  const today = new Date().toISOString().slice(0, 10);
  const upcoming = trips.filter((trip) => !trip.startDate || trip.startDate >= today);
  const totalBudget = trips.reduce((sum, trip) => sum + (trip.budget || 0), 0);
  const totalSpent = trips.reduce((sum, trip) => sum + tripSpent(trip), 0);
  const nextTrip = upcoming[0];
  const totalItems = trips.reduce((sum, trip) => sum + trip.items.length, 0);

  const saveTrip = async (input: TripInput) => {
    if (tripModal?.mode === 'create') {
      const created = await onAddTrip(input);
      setSelectedTripId(created.id);
      notify('Путешествие создано', `«${input.title}» готово к планированию.`);
      return;
    }
    if (tripModal?.mode === 'edit') {
      await onUpdateTrip(tripModal.trip.id, input);
      notify('Путешествие обновлено', input.title);
    }
  };

  const saveItem = async (input: TripItemInput) => {
    if (!itemModal) return;
    if (itemModal.mode === 'add') {
      await onAddTripItem(itemModal.trip.id, input);
      notify('Деталь добавлена', input.title);
    } else {
      await onUpdateTripItem(itemModal.item.id, input);
      notify('Деталь обновлена', input.title);
    }
  };

  const toggleTripPin = async (trip: Trip) => {
    try {
      await onUpdateTrip(trip.id, { pinned: !trip.pinned });
    } catch (caught) {
      notify('Не удалось закрепить путешествие', caught instanceof Error ? caught.message : undefined, 'error');
    }
  };

  const toggleItemPin = async (item: TripItem) => {
    try {
      await onUpdateTripItem(item.id, { pinned: !item.pinned });
    } catch (caught) {
      notify('Не удалось закрепить деталь', caught instanceof Error ? caught.message : undefined, 'error');
    }
  };

  const confirmDeleteTrip = async () => {
    if (!deleteTrip) return;
    setDeleting(true);
    try {
      await onDeleteTrip(deleteTrip.id);
      if (selectedTripId === deleteTrip.id) setSelectedTripId(null);
      notify('Путешествие удалено', deleteTrip.title);
      setDeleteTrip(null);
    } catch (caught) {
      notify('Не удалось удалить путешествие', caught instanceof Error ? caught.message : undefined, 'error');
    } finally {
      setDeleting(false);
    }
  };

  const confirmDeleteItem = async () => {
    if (!deleteItem) return;
    setDeleting(true);
    try {
      await onDeleteTripItem(deleteItem.item.id);
      notify('Деталь удалена', deleteItem.item.title);
      setDeleteItem(null);
    } catch (caught) {
      notify('Не удалось удалить деталь', caught instanceof Error ? caught.message : undefined, 'error');
    } finally {
      setDeleting(false);
    }
  };

  const openAddItem = (trip: Trip, type: TripItemType = 'ticket') => {
    setItemModal({ mode: 'add', trip, type });
  };

  const renderDetail = (trip: Trip) => {
    const spent = tripSpent(trip);
    const progress = trip.budget > 0 ? Math.min(100, (spent / trip.budget) * 100) : 0;
    const pinnedItems = trip.items.filter((item) => item.pinned);
    const unpinned = trip.items.filter((item) => !item.pinned);

    return (
      <>
        <button type="button" className="travel-back" onClick={() => setSelectedTripId(null)}>
          <ArrowLeft size={16} /> Все путешествия
        </button>

        <section className="trip-detail-hero">
          <div className="trip-detail-decor" aria-hidden="true">
            <span />
            <Plane size={58} strokeWidth={1.1} />
          </div>
          <div className="trip-detail-head">
            <div className="trip-detail-copy">
              <p className="eyebrow eyebrow--travel">
                <Plane size={14} /> {trip.pinned ? 'Закреплённое путешествие' : 'Путешествие'}
              </p>
              <h1>{trip.title}</h1>
              <div className="trip-detail-meta">
                <span>
                  <MapPin size={14} /> {trip.destination || 'Направление не указано'}
                </span>
                <span>
                  <CalendarDays size={14} /> {formatDateRange(trip.startDate, trip.endDate)}
                </span>
                <span>
                  <Users size={14} /> {trip.items.length}{' '}
                  {plural(trip.items.length, 'деталь', 'детали', 'деталей')}
                </span>
              </div>
            </div>
            <div className="trip-detail-actions">
              <button
                type="button"
                className={`trip-detail-icon ${trip.pinned ? 'is-active' : ''}`}
                onClick={() => toggleTripPin(trip)}
                aria-label={trip.pinned ? 'Открепить путешествие' : 'Закрепить путешествие'}
                title={trip.pinned ? 'Открепить' : 'Закрепить'}
              >
                {trip.pinned ? <Pin size={17} fill="currentColor" /> : <PinOff size={17} />}
              </button>
              <button
                type="button"
                className="trip-detail-icon"
                onClick={() => setTripModal({ mode: 'edit', trip })}
                aria-label="Редактировать путешествие"
                title="Редактировать"
              >
                <Pencil size={17} />
              </button>
              <button
                type="button"
                className="trip-detail-icon danger"
                onClick={() => setDeleteTrip(trip)}
                aria-label="Удалить путешествие"
                title="Удалить"
              >
                <Trash2 size={17} />
              </button>
            </div>
          </div>

          <div className="trip-detail-stats">
            <div>
              <span>Бюджет поездки</span>
              <strong>{trip.budget > 0 ? money(trip.budget) : 'Не задан'}</strong>
            </div>
            <div>
              <span>Уже в плане</span>
              <strong>{money(spent)}</strong>
            </div>
            <div>
              <span>Осталось</span>
              <strong>{trip.budget > 0 ? money(Math.max(0, trip.budget - spent)) : '—'}</strong>
            </div>
            {trip.budget > 0 && (
              <div className="trip-detail-progress">
                <span style={{ width: `${Math.max(progress, 1.5)}%` }} />
              </div>
            )}
          </div>
        </section>

        {trip.notes && (
          <div className="trip-notes">
            <Sparkles size={17} />
            <p>{trip.notes}</p>
          </div>
        )}

        <div className="trip-items-heading">
          <div>
            <p className="eyebrow eyebrow--travel">
              <Compass size={14} /> Всё по порядку
            </p>
            <h2>Детали поездки</h2>
          </div>
          <Button
            variant="travel"
            icon={<Plus size={17} />}
            onClick={() => openAddItem(trip)}
          >
            Добавить деталь
          </Button>
        </div>

        {trip.items.length === 0 ? (
          <div className="panel trip-empty-detail">
            <EmptyState
              icon={<Compass size={28} />}
              title="Соберите поездку по кусочкам"
              text="Добавьте билеты, отель, документы и заметки — всё важное будет на одном экране."
              action={
                <Button variant="travel" icon={<Plus size={16} />} onClick={() => openAddItem(trip)}>
                  Добавить первую деталь
                </Button>
              }
            />
          </div>
        ) : (
          <div className="trip-items-wrap">
            {pinnedItems.length > 0 && (
              <section className="trip-items-section">
                <div className="trip-items-section-head">
                  <h3>
                    <Pin size={15} /> Закреплено
                  </h3>
                  <span>{pinnedItems.length}</span>
                </div>
                <div className="trip-items-list">
                  {pinnedItems.map((item) => (
                    <TripItemRow
                      key={item.id}
                      item={item}
                      onEdit={() => setItemModal({ mode: 'edit', trip, item })}
                      onDelete={() => setDeleteItem({ trip, item })}
                      onTogglePin={() => toggleItemPin(item)}
                    />
                  ))}
                </div>
              </section>
            )}

            {TYPE_ORDER.map((type) => {
              const items = unpinned.filter((item) => item.type === type);
              if (!items.length) return null;
              const Icon = TYPE_ICONS[type];
              return (
                <section className="trip-items-section" key={type}>
                  <div className="trip-items-section-head">
                    <h3>
                      <Icon size={15} /> {TRIP_TYPE_META[type].plural}
                    </h3>
                    <div>
                      <span>{items.length}</span>
                      <button
                        type="button"
                        className="trip-section-add"
                        onClick={() => openAddItem(trip, type)}
                        aria-label={`Добавить: ${TRIP_TYPE_META[type].plural}`}
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </div>
                  <div className="trip-items-list">
                    {items.map((item) => (
                      <TripItemRow
                        key={item.id}
                        item={item}
                        onEdit={() => setItemModal({ mode: 'edit', trip, item })}
                        onDelete={() => setDeleteItem({ trip, item })}
                        onTogglePin={() => toggleItemPin(item)}
                      />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </>
    );
  };

  return (
    <div className="page travel-page">
      {selectedTrip ? (
        renderDetail(selectedTrip)
      ) : (
        <>
          <header className="page-heading">
            <div>
              <p className="eyebrow eyebrow--travel">
                <Plane size={14} /> Поездки вдвоём
              </p>
              <h1>Путешествия</h1>
              <p className="page-subtitle">
                Билеты, отели, документы и маленькие заметки — всё, что делает поездку спокойнее.
              </p>
            </div>
            <div className="page-actions">
              <Button
                variant="travel"
                icon={<Plus size={18} />}
                onClick={() => setTripModal({ mode: 'create' })}
              >
                Новое путешествие
              </Button>
            </div>
          </header>

          <section className="travel-hero">
            <div className="travel-hero-copy">
              <span className="travel-hero-badge">
                <Compass size={13} /> Меньше суеты, больше дороги
              </span>
              <h2>Соберите поездку,<br />пока она ещё мечта</h2>
              <p>
                Билеты, брони и важные мелочи в одном месте. Открывайте карточку — и всё нужное
                под рукой.
              </p>
            </div>
            <div className="travel-hero-art" aria-hidden="true">
              <span className="travel-hero-sun" />
              <span className="travel-hero-cloud travel-hero-cloud--one" />
              <span className="travel-hero-cloud travel-hero-cloud--two" />
              <span className="travel-hero-route" />
              <Plane size={64} strokeWidth={1.05} className="travel-hero-plane" />
              <span className="travel-hero-stamp">КУДА ДАЛЬШЕ?</span>
            </div>
            <div className="travel-hero-stats">
              <div>
                <span>Поездок</span>
                <strong>{trips.length}</strong>
              </div>
              <div>
                <span>Бюджет на поездки</span>
                <strong>{totalBudget > 0 ? money(totalBudget) : '—'}</strong>
              </div>
              <div>
                <span>В планах</span>
                <strong>{money(totalSpent)}</strong>
              </div>
              <div>
                <span>Деталей</span>
                <strong>{totalItems}</strong>
              </div>
            </div>
          </section>

          {nextTrip && (
            <div className="travel-next-note">
              <span className="travel-next-icon">
                <CalendarDays size={16} />
              </span>
              <span>
                Ближайшая поездка: <strong>{nextTrip.title}</strong> ·{' '}
                {formatDateRange(nextTrip.startDate, nextTrip.endDate)}
              </span>
              <button type="button" onClick={() => setSelectedTripId(nextTrip.id)}>
                Открыть <ArrowUpRight size={14} />
              </button>
            </div>
          )}

          {trips.length === 0 ? (
            <div className="panel travel-empty-panel">
              <EmptyState
                icon={<Plane size={29} />}
                title="Пока никуда не едем"
                text="Создайте первое путешествие — добавьте билеты, отель и то, что боитесь забыть."
                action={
                  <Button
                    variant="travel"
                    icon={<Plus size={17} />}
                    onClick={() => setTripModal({ mode: 'create' })}
                  >
                    Создать путешествие
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="trip-grid">
              {trips.map((trip) => (
                <TripCard
                  key={trip.id}
                  trip={trip}
                  member={memberMap.get(trip.createdBy)}
                  onOpen={() => setSelectedTripId(trip.id)}
                  onEdit={() => setTripModal({ mode: 'edit', trip })}
                  onDelete={() => setDeleteTrip(trip)}
                  onTogglePin={() => toggleTripPin(trip)}
                />
              ))}
            </div>
          )}

          <p className="travel-footnote">
            <Users size={13} /> Путешествия видят все участники проекта — как и общий бюджет.
            {data.members.some(
              (member) => member.id !== currentUser.id && onlineIds.includes(member.id),
            ) && ' Партнёр сейчас онлайн.'}
          </p>
        </>
      )}

      <TripModal
        open={tripModal !== null}
        onClose={() => setTripModal(null)}
        mode={tripModal?.mode === 'edit' ? 'edit' : 'create'}
        initial={tripModal?.mode === 'edit' ? tripModal.trip : null}
        onSave={saveTrip}
      />

      {itemModal && (
        <TripItemModal
          open
          onClose={() => setItemModal(null)}
          trip={itemModal.trip}
          initial={itemModal.mode === 'edit' ? itemModal.item : null}
          defaultType={itemModal.mode === 'add' ? itemModal.type : 'ticket'}
          onSave={saveItem}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTrip)}
        title="Удалить путешествие?"
        description={
          deleteTrip
            ? `«${deleteTrip.title}» и все его карточки исчезнут у обоих участников.`
            : ''
        }
        confirmLabel="Удалить путешествие"
        loading={deleting}
        onConfirm={confirmDeleteTrip}
        onClose={() => setDeleteTrip(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteItem)}
        title="Удалить деталь?"
        description={deleteItem ? `«${deleteItem.item.title}» исчезнет из поездки.` : ''}
        confirmLabel="Удалить деталь"
        loading={deleting}
        onConfirm={confirmDeleteItem}
        onClose={() => setDeleteItem(null)}
      />
    </div>
  );
}
