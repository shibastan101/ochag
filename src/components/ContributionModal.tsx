import { useEffect, useState, type FormEvent } from 'react';
import { CalendarDays, MessageSquareText, Wallet } from 'lucide-react';
import type { Contribution, ContributionInput, Member } from '../types';
import { money, number, parseMoneyInput, todayInput } from '../utils';
import { Avatar, Button, Field, InlineError, Modal } from './ui';

const QUICK_AMOUNTS = [5_000, 10_000, 25_000, 50_000];

export function ContributionModal({
  open,
  onClose,
  members,
  currentUserId,
  initial,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  members: Member[];
  currentUserId: string;
  initial?: Contribution | null;
  onSave: (input: ContributionInput) => Promise<void>;
}) {
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(todayInput());
  const [comment, setComment] = useState('');
  const [userId, setUserId] = useState(currentUserId);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setAmount(initial?.amount || 0);
    setDate(initial?.date || todayInput());
    setComment(initial?.comment || '');
    setUserId(initial?.userId || currentUserId);
    setLoading(false);
    setError('');
  }, [open, initial, currentUserId]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (amount <= 0) {
      setError('Введите сумму больше нуля');
      return;
    }
    if (!date) {
      setError('Выберите дату взноса');
      return;
    }
    setLoading(true);
    try {
      await onSave({
        amount,
        date,
        comment: comment.trim(),
        ...(initial ? {} : { userId }),
      });
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Не удалось сохранить взнос');
      setLoading(false);
    }
  };

  const selectedMember = members.find((member) => member.id === userId) || members[0];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? 'Изменить взнос' : 'Внести сумму'}
      subtitle={
        initial
          ? 'Исправьте детали — общий прогресс обновится у обоих.'
          : 'Каждый взнос приближает вас к цели.'
      }
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Отмена
          </Button>
          <Button type="submit" form="contribution-form" loading={loading} icon={<Wallet size={17} />}>
            {initial ? 'Сохранить' : 'Внести взнос'}
          </Button>
        </>
      }
    >
      <form id="contribution-form" className="contribution-form" onSubmit={submit} noValidate>
        <div className="amount-hero">
          <span className="amount-hero-label">Сумма взноса</span>
          <div className="amount-hero-input">
            <input
              value={amount ? number(amount) : ''}
              onChange={(event) => setAmount(parseMoneyInput(event.target.value))}
              placeholder="0"
              inputMode="numeric"
              autoFocus
              aria-label="Сумма взноса"
            />
            <span>₽</span>
          </div>
          <div className="quick-amounts">
            {QUICK_AMOUNTS.map((value) => (
              <button
                key={value}
                type="button"
                className={amount === value ? 'is-active' : ''}
                onClick={() => setAmount(value)}
              >
                + {number(value)}
              </button>
            ))}
          </div>
          {amount > 0 && <span className="amount-hero-preview">{money(amount)}</span>}
        </div>

        <div className="form-grid">
          <Field label="Дата">
            <div className="input-with-icon">
              <CalendarDays size={17} />
              <input
                type="date"
                className="input"
                value={date}
                max={todayInput()}
                onChange={(event) => setDate(event.target.value)}
              />
            </div>
          </Field>
          <Field label="Кто внёс">
            {initial ? (
              <div className="static-member">
                <Avatar name={selectedMember?.name || '?'} color={selectedMember?.color || '#888'} size={26} />
                <span>{selectedMember?.name || 'Участник'}</span>
              </div>
            ) : (
              <div className="select-wrap">
                <select
                  className="input"
                  value={userId}
                  onChange={(event) => setUserId(event.target.value)}
                >
                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name}
                      {member.id === currentUserId ? ' (вы)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </Field>
        </div>

        <Field label="Комментарий" optional hint="Например: «Отложили с премии».">
          <div className="input-with-icon input-with-icon--textarea">
            <MessageSquareText size={17} />
            <textarea
              className="input"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Добавьте заметку к взносу"
              rows={3}
              maxLength={280}
            />
          </div>
        </Field>

        {error && <InlineError>{error}</InlineError>}
        <div className="form-note">
          <span className="form-note-dot" />
          Взнос появится в общей истории и сразу обновит прогресс у партнёра.
        </div>
      </form>
    </Modal>
  );
}
