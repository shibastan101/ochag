import { useEffect, useState, type FormEvent } from 'react';
import { CalendarDays, MapPin, Plane } from 'lucide-react';
import type { Trip, TripInput } from '../types';
import { number, parseMoneyInput } from '../utils';
import { Button, Field, InlineError, Modal, Toggle } from './ui';

export function TripModal({
  open,
  onClose,
  mode,
  initial,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  initial?: Trip | null;
  onSave: (input: TripInput) => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [budget, setBudget] = useState(0);
  const [notes, setNotes] = useState('');
  const [pinned, setPinned] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setTitle(initial?.title || '');
    setDestination(initial?.destination || '');
    setStartDate(initial?.startDate || '');
    setEndDate(initial?.endDate || '');
    setBudget(initial?.budget || 0);
    setNotes(initial?.notes || '');
    setPinned(initial?.pinned || false);
    setLoading(false);
    setError('');
    // Keep the form stable when a realtime refresh replaces the trip object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial?.id]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (title.trim().length < 2) {
      setError('Назовите путешествие — например, «Поездка в Сочи»');
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      setError('Дата возвращения не может быть раньше даты начала');
      return;
    }
    setLoading(true);
    try {
      await onSave({
        title: title.trim(),
        destination: destination.trim(),
        startDate,
        endDate,
        budget,
        notes: notes.trim(),
        coverImage: initial?.coverImage || '',
        pinned,
      });
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Не удалось сохранить путешествие');
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'create' ? 'Новое путешествие' : 'Настройки путешествия'}
      subtitle={
        mode === 'create'
          ? 'Соберите билеты, отель и важные детали в одной карточке.'
          : 'Название, даты и бюджет поездки.'
      }
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Отмена
          </Button>
          <Button
            type="submit"
            form="trip-form"
            loading={loading}
            variant="travel"
            icon={<Plane size={17} />}
          >
            {mode === 'create' ? 'Создать путешествие' : 'Сохранить'}
          </Button>
        </>
      }
    >
      <form id="trip-form" className="trip-form" onSubmit={submit} noValidate>
        <div className="trip-form-head">
          <span className="trip-form-icon">
            <Plane size={22} />
          </span>
          <p>
            Всё, что важно в поездке: рейсы, брони, документы и заметки. Ссылки можно
            подтянуть автоматически.
          </p>
        </div>

        <Field label="Название путешествия">
          <input
            className="input"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Например, Поездка в Сочи"
            maxLength={120}
            autoFocus
          />
        </Field>

        <Field label="Куда едем" optional>
          <div className="input-with-icon">
            <MapPin size={17} />
            <input
              className="input"
              value={destination}
              onChange={(event) => setDestination(event.target.value)}
              placeholder="Сочи, Россия"
              maxLength={120}
            />
          </div>
        </Field>

        <div className="form-grid">
          <Field label="Дата начала">
            <div className="input-with-icon">
              <CalendarDays size={17} />
              <input
                type="date"
                className="input"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
              />
            </div>
          </Field>
          <Field label="Дата окончания">
            <div className="input-with-icon">
              <CalendarDays size={17} />
              <input
                type="date"
                className="input"
                value={endDate}
                min={startDate || undefined}
                onChange={(event) => setEndDate(event.target.value)}
              />
            </div>
          </Field>
        </div>

        <Field label="Бюджет поездки" optional hint="Ориентир по расходам. Можно не заполнять.">
          <div className="money-input">
            <input
              className="input"
              value={budget ? number(budget) : ''}
              onChange={(event) => setBudget(parseMoneyInput(event.target.value))}
              placeholder="140 000"
              inputMode="numeric"
            />
            <span>₽</span>
          </div>
        </Field>

        <Field label="Заметки о поездке" optional>
          <textarea
            className="input"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Что хочется успеть, что важно не забыть"
            rows={3}
            maxLength={2000}
          />
        </Field>

        <div className="product-toggles">
          <Toggle
            checked={pinned}
            onChange={setPinned}
            label="Закрепить путешествие"
            description="Будет первым в списке поездок."
          />
        </div>

        {error && <InlineError>{error}</InlineError>}
      </form>
    </Modal>
  );
}
