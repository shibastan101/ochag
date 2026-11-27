import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BedDouble,
  FileCheck2,
  ImageOff,
  Link2,
  Loader2,
  MapPin,
  NotebookPen,
  Plane,
  RefreshCw,
  Sparkles,
  Ticket,
  WandSparkles,
} from 'lucide-react';
import { api, ApiError } from '../api';
import type { Trip, TripItem, TripItemInput, TripItemType } from '../types';
import {
  formatDateRange,
  hostFromUrl,
  imageSrc,
  money,
  number,
  parseMoneyInput,
  TRIP_TYPE_META,
} from '../utils';
import { Button, Field, InlineError, Modal, Toggle } from './ui';

type MetadataState = 'idle' | 'loading' | 'success' | 'error';

const TYPE_ICONS: Record<TripItemType, typeof Plane> = {
  ticket: Ticket,
  hotel: BedDouble,
  document: FileCheck2,
  link: Link2,
  note: NotebookPen,
};

export function TripItemModal({
  open,
  onClose,
  trip,
  initial,
  defaultType = 'ticket',
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  trip: Trip;
  initial?: TripItem | null;
  defaultType?: TripItemType;
  onSave: (input: TripItemInput) => Promise<void>;
}) {
  const [type, setType] = useState<TripItemType>(defaultType);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [time, setTime] = useState('');
  const [price, setPrice] = useState(0);
  const [address, setAddress] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [pinned, setPinned] = useState(false);
  const [metaState, setMetaState] = useState<MetadataState>('idle');
  const [metaMessage, setMetaMessage] = useState('');
  const [sourceHost, setSourceHost] = useState('');
  const [imageBroken, setImageBroken] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const pasteTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setType(initial?.type || defaultType);
    setTitle(initial?.title || '');
    setUrl(initial?.url || '');
    setImageUrl(initial?.imageUrl || '');
    setDescription(initial?.description || '');
    setDate(initial?.date || '');
    setEndDate(initial?.endDate || '');
    setTime(initial?.time || '');
    setPrice(initial?.price || 0);
    setAddress(initial?.address || '');
    setConfirmation(initial?.confirmation || '');
    setPinned(initial?.pinned || false);
    setMetaState('idle');
    setMetaMessage('');
    setSourceHost(initial?.url ? hostFromUrl(initial.url) : '');
    setImageBroken(false);
    setLoading(false);
    setError('');
    // The dialog is keyed by item id, not by a background refresh object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial?.id, defaultType]);

  useEffect(() => {
    setImageBroken(false);
  }, [imageUrl]);

  useEffect(
    () => () => {
      if (pasteTimer.current) window.clearTimeout(pasteTimer.current);
    },
    [],
  );

  const meta = TRIP_TYPE_META[type];
  const TypeIcon = TYPE_ICONS[type];
  const preview = imageSrc(imageUrl);
  const showEndDate = type === 'ticket' || type === 'hotel';
  const showTime = type === 'ticket' || type === 'hotel';
  const showAddress = type === 'ticket' || type === 'hotel';
  const showConfirmation = type === 'ticket' || type === 'hotel' || type === 'document';
  const dateRange = formatDateRange(date, endDate);
  const previewLine =
    [
      date || endDate ? dateRange : '',
      time,
      price > 0 ? money(price) : '',
    ]
      .filter(Boolean)
      .join(' · ') || 'Без даты';

  const loadMetadata = async (rawUrl?: string) => {
    const target = String(rawUrl ?? url).trim();
    if (!/^https?:\/\//i.test(target)) {
      setMetaState('error');
      setMetaMessage('Вставьте полную ссылку, начинающуюся с https://');
      return;
    }
    setMetaState('loading');
    setMetaMessage('');
    try {
      const metadata = await api.metadata(target);
      setUrl(metadata.url || target);
      setSourceHost(metadata.sourceHost || hostFromUrl(target));
      if (metadata.title) setTitle((current) => (current.trim() ? current : metadata.title));
      if (metadata.description) {
        setDescription((current) => (current.trim() ? current : metadata.description));
      }
      if (metadata.imageUrl) setImageUrl(metadata.imageUrl);
      if (metadata.price) setPrice((current) => (current > 0 ? current : metadata.price || 0));
      const hasUsefulData = Boolean(metadata.title || metadata.imageUrl);
      setMetaState(hasUsefulData ? 'success' : 'error');
      setMetaMessage(
        hasUsefulData
          ? metadata.warning || 'Данные загружены — проверьте перед сохранением.'
          : metadata.warning || 'Не удалось загрузить данные. Заполните поля вручную.',
      );
    } catch (caught) {
      setMetaState('error');
      setMetaMessage(
        caught instanceof ApiError
          ? caught.message
          : 'Не удалось загрузить данные. Заполните поля вручную.',
      );
    }
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text').trim();
    if (!/^https?:\/\//i.test(pasted) || initial) return;
    if (pasteTimer.current) window.clearTimeout(pasteTimer.current);
    pasteTimer.current = window.setTimeout(() => loadMetadata(pasted), 80);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!title.trim()) {
      setError('Добавьте название карточки');
      return;
    }
    if (date && endDate && endDate < date) {
      setError('Дата окончания не может быть раньше даты начала');
      return;
    }
    setLoading(true);
    try {
      await onSave({
        type,
        title: title.trim(),
        url: url.trim(),
        imageUrl: imageUrl.trim(),
        description: description.trim(),
        date,
        endDate: showEndDate ? endDate : '',
        time: showTime ? time : '',
        price,
        address: showAddress ? address.trim() : '',
        confirmation: showConfirmation ? confirmation.trim() : '',
        pinned,
      });
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Не удалось сохранить карточку');
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? 'Редактировать деталь' : 'Добавить деталь поездки'}
      subtitle={
        initial
          ? 'Обновите данные — партнёр увидит изменения.'
          : `В путешествие «${trip.title}». Ссылку можно подтянуть автоматически.`
      }
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Отмена
          </Button>
          <Button
            type="submit"
            form="trip-item-form"
            loading={loading}
            variant="travel"
            icon={<TypeIcon size={17} />}
          >
            {initial ? 'Сохранить' : 'Добавить'}
          </Button>
        </>
      }
    >
      <form id="trip-item-form" className="trip-item-form" onSubmit={submit} noValidate>
        <div className="trip-type-picker" role="radiogroup" aria-label="Тип карточки">
          {(Object.keys(TRIP_TYPE_META) as TripItemType[]).map((value) => {
            const Icon = TYPE_ICONS[value];
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={type === value}
                className={`trip-type-option ${type === value ? 'is-active' : ''}`}
                onClick={() => setType(value)}
              >
                <Icon size={18} />
                <span>{TRIP_TYPE_META[value].label}</span>
              </button>
            );
          })}
        </div>

        <div className="product-url-block trip-url-block">
          <span className="product-url-label">
            <Link2 size={15} /> Ссылка
          </span>
          <div className="product-url-row">
            <input
              className="input"
              value={url}
              onChange={(event) => {
                setUrl(event.target.value);
                if (metaState !== 'loading') setMetaState('idle');
              }}
              onPaste={handlePaste}
              placeholder="https://..."
              inputMode="url"
              autoComplete="off"
            />
            <Button
              variant="outline"
              onClick={() => loadMetadata()}
              loading={metaState === 'loading'}
              icon={<WandSparkles size={16} />}
            >
              {metaState === 'loading' ? 'Загружаем' : 'Загрузить'}
            </Button>
          </div>
          <p className="product-url-hint">
            Ссылка на билет, отель, карту или другой сайт. Название и фото подтянутся, если сайт
            это позволяет.
          </p>
          {metaState !== 'idle' && (
            <div className={`metadata-note metadata-note--${metaState}`}>
              {metaState === 'loading' ? (
                <>
                  <Loader2 size={15} className="spin" />
                  <span>Открываем ссылку и ищем данные…</span>
                </>
              ) : (
                <>
                  {metaState === 'success' ? <Sparkles size={15} /> : <ImageOff size={15} />}
                  <div className="metadata-copy">
                    <strong>
                      {metaState === 'success' ? 'Данные загружены' : 'Ошибка загрузки'}
                    </strong>
                    <span>{metaMessage}</span>
                  </div>
                  {sourceHost && <span className="metadata-host">{sourceHost}</span>}
                  {metaState === 'error' && (
                    <button
                      type="button"
                      className="metadata-retry"
                      onClick={() => loadMetadata()}
                      title="Повторить загрузку"
                    >
                      <RefreshCw size={13} /> Ещё раз
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <div className="trip-item-preview-row">
          <div className="trip-item-preview-media">
            {preview && !imageBroken ? (
              <img src={preview} alt="" onError={() => setImageBroken(true)} />
            ) : (
              <TypeIcon size={25} />
            )}
          </div>
          <div>
            <span className="trip-item-preview-type">{meta.label}</span>
            <strong>{title || 'Название карточки'}</strong>
            <span>{previewLine}</span>
          </div>
        </div>

        <Field label="Название">
          <input
            className="input"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={
              type === 'ticket'
                ? 'Авиабилеты Москва — Сочи'
                : type === 'hotel'
                  ? 'Отель «Морской бриз»'
                  : type === 'document'
                    ? 'Страховка на поездку'
                    : 'Например, что взять с собой'
            }
            maxLength={160}
            autoFocus={Boolean(initial)}
          />
        </Field>

        <div className="form-grid">
          <Field label={meta.dateLabel}>
            <input
              type="date"
              className="input"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </Field>
          {showEndDate ? (
            <Field label={meta.endDateLabel || 'Дата окончания'}>
              <input
                type="date"
                className="input"
                value={endDate}
                min={date || undefined}
                onChange={(event) => setEndDate(event.target.value)}
              />
            </Field>
          ) : (
            <Field label="Стоимость" optional>
              <div className="money-input">
                <input
                  className="input"
                  value={price ? number(price) : ''}
                  onChange={(event) => setPrice(parseMoneyInput(event.target.value))}
                  placeholder="0"
                  inputMode="numeric"
                />
                <span>₽</span>
              </div>
            </Field>
          )}
        </div>

        {showTime && (
          <div className="form-grid">
            <Field label={meta.timeLabel || 'Время'} optional>
              <input
                type="time"
                className="input"
                value={time}
                onChange={(event) => setTime(event.target.value)}
              />
            </Field>
            <Field label="Стоимость" optional>
              <div className="money-input">
                <input
                  className="input"
                  value={price ? number(price) : ''}
                  onChange={(event) => setPrice(parseMoneyInput(event.target.value))}
                  placeholder="0"
                  inputMode="numeric"
                />
                <span>₽</span>
              </div>
            </Field>
          </div>
        )}

        {showAddress && (
          <Field label={meta.addressLabel || 'Адрес'} optional>
            <div className="input-with-icon">
              <MapPin size={17} />
              <input
                className="input"
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder={type === 'ticket' ? 'SVO → AER' : 'Город, улица, дом'}
                maxLength={300}
              />
            </div>
          </Field>
        )}

        {showConfirmation && (
          <Field label={meta.confirmationLabel || 'Номер'} optional>
            <input
              className="input"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              placeholder={type === 'hotel' ? 'BRZ-88421' : 'SU 1124'}
              maxLength={160}
            />
          </Field>
        )}

        <Field label="Описание" optional>
          <textarea
            className="input"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Детали, которые важно помнить"
            rows={3}
            maxLength={2000}
          />
        </Field>

        <div className="product-toggles">
          <Toggle
            checked={pinned}
            onChange={setPinned}
            label="Закрепить наверху"
            description="Билет или бронь всегда будут первыми в поездке."
          />
        </div>

        <details className="product-advanced">
          <summary>Ссылка на изображение</summary>
          <div className="product-advanced-body">
            <Field
              label="Фото"
              optional
              hint="Прямая ссылка на картинку. Если пусто, будет показана иконка типа."
            >
              <input
                className="input"
                value={imageUrl}
                onChange={(event) => setImageUrl(event.target.value)}
                placeholder="https://..."
                inputMode="url"
              />
            </Field>
          </div>
        </details>

        {error && <InlineError>{error}</InlineError>}
      </form>
    </Modal>
  );
}
