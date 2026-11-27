import { useEffect, useState, type FormEvent } from 'react';
import { FolderPlus, Settings2 } from 'lucide-react';
import type { Project } from '../types';
import { number, parseMoneyInput } from '../utils';
import { Button, Field, InlineError, Modal } from './ui';

export function ProjectModal({
  open,
  onClose,
  mode,
  initial,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  initial?: Project | null;
  onSave: (name: string, targetAmount: number) => Promise<void>;
}) {
  const [name, setName] = useState(initial?.name || 'Ремонт квартиры');
  const [target, setTarget] = useState(initial?.targetAmount || 1_200_000);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setName(initial?.name || 'Ремонт квартиры');
    setTarget(initial?.targetAmount || 1_200_000);
    setLoading(false);
    setError('');
    // Intentionally keyed by project id: background realtime refreshes must not reset the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial?.id]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (name.trim().length < 2) {
      setError('Название должно содержать хотя бы 2 символа');
      return;
    }
    if (target < 1) {
      setError('Укажите целевую сумму');
      return;
    }
    setLoading(true);
    try {
      await onSave(name.trim(), target);
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Не удалось сохранить проект');
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'create' ? 'Новый проект' : 'Настройки проекта'}
      subtitle={
        mode === 'create'
          ? 'Отдельное пространство для ещё одной общей цели.'
          : 'Название и цель видны обоим участникам.'
      }
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Отмена
          </Button>
          <Button type="submit" form="project-form" loading={loading}>
            {mode === 'create' ? 'Создать проект' : 'Сохранить'}
          </Button>
        </>
      }
    >
      <form id="project-form" className="modal-form" onSubmit={submit} noValidate>
        <div className="modal-illustration">
          <span>
            {mode === 'create' ? <FolderPlus size={22} /> : <Settings2 size={22} />}
          </span>
          <p>
            {mode === 'create'
              ? 'Добавляйте взносы и покупки — прогресс будет общим.'
              : 'Если изменить цель, прогресс пересчитается автоматически.'}
          </p>
        </div>
        <Field label="Название">
          <input
            className="input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ремонт квартиры"
            maxLength={80}
            autoFocus
          />
        </Field>
        <Field label="Целевая сумма" hint="Общая стоимость ремонта или отдельного этапа.">
          <div className="money-input">
            <input
              className="input"
              value={target ? number(target) : ''}
              onChange={(event) => setTarget(parseMoneyInput(event.target.value))}
              placeholder="1 200 000"
              inputMode="numeric"
            />
            <span>₽</span>
          </div>
        </Field>
        {error && <InlineError>{error}</InlineError>}
      </form>
    </Modal>
  );
}
