import { useMemo, useState } from 'react';
import {
  CalendarDays,
  Pencil,
  Plus,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  WalletCards,
} from 'lucide-react';
import type {
  Contribution,
  ContributionInput,
  Member,
  User,
  WorkspaceData,
} from '../types';
import { formatDate, money, plural } from '../utils';
import { Avatar, Button, ConfirmDialog, EmptyState, IconButton, ProgressRing } from './ui';
import { ContributionModal } from './ContributionModal';

export function BudgetPage({
  data,
  currentUser,
  onlineIds,
  onSaveContribution,
  onUpdateContribution,
  onDeleteContribution,
  onEditGoal,
  onOpenInvite,
  notify,
}: {
  data: WorkspaceData;
  currentUser: User;
  onlineIds: string[];
  onSaveContribution: (input: ContributionInput) => Promise<void>;
  onUpdateContribution: (id: string, input: ContributionInput) => Promise<void>;
  onDeleteContribution: (id: string) => Promise<void>;
  onEditGoal: () => void;
  onOpenInvite: () => void;
  notify: (title: string, message?: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [modal, setModal] = useState<{ mode: 'add' } | { mode: 'edit'; item: Contribution } | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<Contribution | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [period, setPeriod] = useState<'all' | 'month' | 'quarter'>('all');

  const { project, members, contributions } = data;
  const saved = contributions.reduce((sum, item) => sum + item.amount, 0);
  const target = project.targetAmount;
  const remaining = Math.max(target - saved, 0);
  const progress = target > 0 ? Math.min(100, (saved / target) * 100) : 0;
  const lastContribution = contributions[0];
  const memberMap = useMemo(
    () => new Map(members.map((member) => [member.id, member])),
    [members],
  );

  const byMember = members.map((member) => {
    const amount = contributions
      .filter((item) => item.userId === member.id)
      .reduce((sum, item) => sum + item.amount, 0);
    return { member, amount, share: saved > 0 ? (amount / saved) * 100 : 0 };
  });

  const filteredContributions = useMemo(() => {
    const now = new Date();
    const cutoff =
      period === 'month'
        ? new Date(now.getFullYear(), now.getMonth(), 1).getTime()
        : period === 'quarter'
          ? now.getTime() - 90 * 86_400_000
          : null;
    return contributions.filter((item) => {
      const matchesMember = memberFilter === 'all' || item.userId === memberFilter;
      const matchesPeriod =
        cutoff === null || new Date(`${item.date}T23:59:59`).getTime() >= cutoff;
      return matchesMember && matchesPeriod;
    });
  }, [contributions, memberFilter, period]);

  const filteredTotal = filteredContributions.reduce((sum, item) => sum + item.amount, 0);

  const saveNew = async (input: ContributionInput) => {
    await onSaveContribution(input);
    notify('Взнос добавлен', `${money(input.amount)} уже в общей копилке.`);
  };

  const saveEdit = async (input: ContributionInput) => {
    if (modal?.mode !== 'edit') return;
    await onUpdateContribution(modal.item.id, input);
    notify('Взнос обновлён', 'История и прогресс пересчитаны.');
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDeleteContribution(deleteTarget.id);
      notify('Взнос удалён', `${money(deleteTarget.amount)} убрано из общей истории.`);
      setDeleteTarget(null);
    } catch (caught) {
      notify(
        'Не удалось удалить взнос',
        caught instanceof Error ? caught.message : undefined,
        'error',
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="page budget-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">
            <WalletCards size={14} /> Общая копилка
          </p>
          <h1>Бюджет</h1>
          <p className="page-subtitle">
            Копим вдвоём на «{project.name}» — каждый взнос виден обоим.
          </p>
        </div>
        <div className="page-actions">
          <Button variant="outline" icon={<Target size={17} />} onClick={onEditGoal}>
            Изменить цель
          </Button>
          <Button icon={<Plus size={18} />} onClick={() => setModal({ mode: 'add' })}>
            Внести сумму
          </Button>
        </div>
      </header>

      <div className="budget-grid">
        <section className="budget-hero">
          <div className="hero-glow" aria-hidden="true" />
          <div className="hero-top">
            <div className="hero-goal-head">
              <span className="hero-label">
                <Target size={15} />
                Общая цель
              </span>
              <h3 className="hero-name">{project.name || 'Общая цель'}</h3>
            </div>
            <button type="button" className="hero-edit" onClick={onEditGoal}>
              <Pencil size={13} /> изменить
            </button>
          </div>

          <div className="hero-main">
            <div className="hero-copy">
              <span className="hero-caption">Собираем на</span>
              <h2>{money(target)}</h2>
              <div className="hero-progress-wrap">
                <div className="hero-progress" aria-hidden="true">
                  <span style={{ width: `${Math.max(progress, 1.5)}%` }} />
                </div>
                <div className="hero-progress-meta">
                  <span>
                    <strong>{money(saved)}</strong> собрано
                  </span>
                  <span>{Math.floor(progress)}%</span>
                </div>
              </div>
              <div className="hero-remaining">
                <span>Осталось собрать</span>
                <strong>{remaining > 0 ? money(remaining) : 'Цель достигнута'}</strong>
              </div>
            </div>

            <div className="hero-ring-wrap">
              <ProgressRing value={progress} size={156} stroke={10} />
            </div>
          </div>

          <div className="hero-foot">
            <div className="hero-people">
              {members.map((member) => (
                <Avatar
                  key={member.id}
                  name={member.name}
                  color={member.color}
                  size={29}
                  online={onlineIds.includes(member.id)}
                  className="hero-avatar"
                />
              ))}
              <span>
                {members.length > 1
                  ? 'Вы копите вместе'
                  : 'Пока копите в одиночку — пригласите партнёра'}
              </span>
            </div>
            {members.length < 2 && (
              <button type="button" className="hero-invite" onClick={onOpenInvite}>
                Пригласить
              </button>
            )}
          </div>
        </section>

        <div className="budget-aside">
          <section className="panel people-panel">
            <header className="panel-head">
              <h3>Кто сколько внёс</h3>
              <span className="panel-meta">
                {contributions.length} {plural(contributions.length, 'взнос', 'взноса', 'взносов')}
              </span>
            </header>
            <div className="people-rows">
              {byMember.map(({ member, amount, share }) => (
                <div className="people-row" key={member.id}>
                  <Avatar
                    name={member.name}
                    color={member.color}
                    size={34}
                    online={onlineIds.includes(member.id)}
                  />
                  <div className="people-row-main">
                    <div className="people-row-top">
                      <span>
                        {member.name}
                        {member.id === currentUser.id && <em>вы</em>}
                      </span>
                      <strong>{money(amount)}</strong>
                    </div>
                    <div className="people-bar">
                      <span
                        style={{
                          width: `${Math.max(share, amount > 0 ? 3 : 0)}%`,
                          background: member.color,
                        }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <p className="panel-footnote">
              Суммы складываются в общую копилку. Внести взнос может каждый участник.
            </p>
          </section>

          <section className="panel last-panel">
            <div className="last-panel-head">
              <span className="last-panel-icon">
                <TrendingUp size={17} />
              </span>
              <span>Последнее движение</span>
            </div>
            {lastContribution ? (
              <div className="last-contribution">
                <Avatar
                  name={memberMap.get(lastContribution.userId)?.name || 'Участник'}
                  color={memberMap.get(lastContribution.userId)?.color || '#888'}
                  size={36}
                />
                <div>
                  <strong>
                    {memberMap.get(lastContribution.userId)?.name || 'Участник'} ·{' '}
                    {money(lastContribution.amount)}
                  </strong>
                  <span>
                    {formatDate(lastContribution.date)} ·{' '}
                    {lastContribution.comment || 'без комментария'}
                  </span>
                </div>
              </div>
            ) : (
              <p className="last-empty">Пока ни одного взноса. Самое время начать.</p>
            )}
            <button
              type="button"
              className="last-action"
              onClick={() => setModal({ mode: 'add' })}
            >
              <Plus size={15} /> Внести ещё
            </button>
          </section>
        </div>
      </div>

      <section className="panel contributions-panel">
        <header className="contributions-head">
          <div>
            <h2>История взносов</h2>
            <p>
              {filteredContributions.length
                ? `${filteredContributions.length} ${plural(
                    filteredContributions.length,
                    'запись',
                    'записи',
                    'записей',
                  )} на ${money(filteredTotal)}`
                : 'Все взносы в одном месте'}
            </p>
          </div>
          <div className="contributions-actions">
            <div className="period-select">
              <CalendarDays size={15} />
              <select value={period} onChange={(event) => setPeriod(event.target.value as typeof period)}>
                <option value="all">За всё время</option>
                <option value="month">За этот месяц</option>
                <option value="quarter">За 3 месяца</option>
              </select>
            </div>
          </div>
        </header>

        <div className="filter-row">
          <div className="person-filters" role="group" aria-label="Фильтр по участнику">
            <button
              type="button"
              className={memberFilter === 'all' ? 'is-active' : ''}
              onClick={() => setMemberFilter('all')}
            >
              Все
            </button>
            {members.map((member) => (
              <button
                key={member.id}
                type="button"
                className={memberFilter === member.id ? 'is-active' : ''}
                onClick={() => setMemberFilter(member.id)}
              >
                <Avatar name={member.name} color={member.color} size={21} />
                {member.name}
              </button>
            ))}
          </div>
        </div>

        {filteredContributions.length ? (
          <div className="contribution-list">
            {filteredContributions.map((item) => {
              const member = memberMap.get(item.userId);
              return (
                <article className="contribution-row" key={item.id}>
                  <Avatar
                    name={member?.name || 'Участник'}
                    color={member?.color || '#888'}
                    size={38}
                    online={onlineIds.includes(item.userId)}
                  />
                  <div className="contribution-main">
                    <div className="contribution-title">
                      <strong>{member?.name || 'Участник'}</strong>
                      {item.userId === currentUser.id && <span className="you-tag">вы</span>}
                      <span className="contribution-date">{formatDate(item.date)}</span>
                    </div>
                    <p>{item.comment || 'Без комментария'}</p>
                  </div>
                  <span className="contribution-amount">+ {money(item.amount)}</span>
                  <div className="contribution-actions">
                    <IconButton
                      label="Редактировать взнос"
                      onClick={() => setModal({ mode: 'edit', item })}
                    >
                      <Pencil size={15} />
                    </IconButton>
                    <IconButton
                      label="Удалить взнос"
                      className="danger-icon"
                      onClick={() => setDeleteTarget(item)}
                    >
                      <Trash2 size={15} />
                    </IconButton>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={<WalletCards size={26} />}
            title="Здесь пока пусто"
            text={
              contributions.length
                ? 'По выбранным фильтрам взносов нет. Попробуйте изменить период или участника.'
                : 'Внесите первую сумму — и прогресс начнёт расти.'
            }
            action={
              !contributions.length ? (
                <Button size="sm" icon={<Plus size={16} />} onClick={() => setModal({ mode: 'add' })}>
                  Внести сумму
                </Button>
              ) : undefined
            }
            compact
          />
        )}
      </section>

      <ContributionModal
        open={modal !== null}
        onClose={() => setModal(null)}
        members={members}
        currentUserId={currentUser.id}
        initial={modal?.mode === 'edit' ? modal.item : null}
        onSave={modal?.mode === 'edit' ? saveEdit : saveNew}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Удалить взнос?"
        description={
          deleteTarget
            ? `${money(deleteTarget.amount)} от ${
                memberMap.get(deleteTarget.userId)?.name || 'участника'
              } исчезнет из истории. Прогресс пересчитается у обоих.`
            : ''
        }
        confirmLabel="Удалить взнос"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
