import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Link2,
  LogOut,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { api, ApiError } from '../api';
import type { MeResponse, User } from '../types';
import { number, parseMoneyInput } from '../utils';
import { Avatar, Button, InlineError, Logo } from './ui';
import { ThemeToggle, type Theme } from './ThemeToggle';

export function Onboarding({
  user,
  theme,
  onToggleTheme,
  onCreated,
  onJoined,
  onLogout,
  notify,
}: {
  user: User;
  theme: Theme;
  onToggleTheme: () => void;
  onCreated: (me: MeResponse & { projectId: string }) => Promise<void>;
  onJoined: (projectId: string) => Promise<void>;
  onLogout: () => void;
  notify: (title: string, message?: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [name, setName] = useState('Ремонт квартиры');
  const [target, setTarget] = useState(1_200_000);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [inviteValue, setInviteValue] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');

  const createProject = async (event: FormEvent) => {
    event.preventDefault();
    setCreateError('');
    if (name.trim().length < 2) {
      setCreateError('Назовите проект — например, «Ремонт квартиры»');
      return;
    }
    if (target < 1000) {
      setCreateError('Укажите цель хотя бы от 1 000 ₽');
      return;
    }
    setCreating(true);
    try {
      const result = await api.createProject(name.trim(), target);
      notify('Проект создан', `«${name.trim()}» готов к первым взносам.`);
      await onCreated(result);
    } catch (caught) {
      setCreateError(caught instanceof ApiError ? caught.message : 'Не удалось создать проект');
      setCreating(false);
    }
  };

  const joinProject = async (event: FormEvent) => {
    event.preventDefault();
    setJoinError('');
    const trimmed = inviteValue.trim();
    if (!trimmed) {
      setJoinError('Вставьте ссылку-приглашение от партнёра');
      return;
    }
    let code = trimmed;
    try {
      const parsed = new URL(trimmed);
      const parts = parsed.pathname.split('/').filter(Boolean);
      code = parts[parts.length - 1] || '';
    } catch {
      // A bare invite code is fine too.
    }
    if (!code) {
      setJoinError('Не удалось распознать ссылку. Скопируйте её целиком.');
      return;
    }
    setJoining(true);
    try {
      const info = await api.getInvite(code);
      if (info.alreadyMember) {
        await onJoined((await api.acceptInvite(code)).projectId);
        return;
      }
      const accepted = await api.acceptInvite(code);
      notify('Вы в проекте', `Теперь вы вместе ведёте «${info.projectName}».`);
      await onJoined(accepted.projectId);
    } catch (caught) {
      setJoinError(caught instanceof ApiError ? caught.message : 'Не удалось присоединиться');
      setJoining(false);
    }
  };

  return (
    <div className="onboarding-page">
      <header className="onboarding-header">
        <Logo />
        <div className="onboarding-header-actions">
          <ThemeToggle theme={theme} onToggle={onToggleTheme} compact />
          <div className="onboarding-user">
            <Avatar name={user.name} color={user.color} size={32} />
            <span>{user.name}</span>
            <button type="button" className="icon-btn" onClick={onLogout} aria-label="Выйти" title="Выйти">
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </header>

      <main className="onboarding-main">
        <div className="onboarding-intro">
          <p className="eyebrow">
            <Sparkles size={14} /> Первый шаг
          </p>
          <h1>
            Создайте пространство
            <br />
            для общих планов
          </h1>
          <p>
            Назовите цель и сумму — остальное добавите по пути. Второго участника можно
            пригласить сразу после создания.
          </p>
        </div>

        <div className="onboarding-grid">
          <section className="onboarding-card">
            <div className="onboarding-card-head">
              <span className="onboarding-step">01</span>
              <div>
                <h2>Новый проект</h2>
                <p>Например, ремонт, переезд или большая покупка.</p>
              </div>
            </div>

            <form onSubmit={createProject} className="onboarding-form" noValidate>
              <label className="field">
                <span className="field-label">Название проекта</span>
                <input
                  className="input"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Ремонт квартиры"
                  maxLength={80}
                />
              </label>
              <label className="field">
                <span className="field-label">Целевая сумма</span>
                <div className="money-input">
                  <input
                    className="input"
                    value={target ? number(target) : ''}
                    onChange={(event) => setTarget(parseMoneyInput(event.target.value))}
                    placeholder="1 200 000"
                    inputMode="numeric"
                    aria-describedby="target-hint"
                  />
                  <span>₽</span>
                </div>
                <span className="field-hint" id="target-hint">
                  Можно изменить в любой момент — прогресс пересчитается.
                </span>
              </label>
              {createError && <InlineError>{createError}</InlineError>}
              <Button
                type="submit"
                size="lg"
                loading={creating}
                icon={<ArrowRight size={18} />}
                className="onboarding-submit"
              >
                Создать проект
              </Button>
            </form>

            <div className="onboarding-divider">
              <span>или</span>
            </div>

            <form onSubmit={joinProject} className="onboarding-join" noValidate>
              <div className="onboarding-join-title">
                <Link2 size={16} />
                <span>Есть приглашение от партнёра?</span>
              </div>
              <div className="onboarding-join-row">
                <input
                  className="input"
                  value={inviteValue}
                  onChange={(event) => setInviteValue(event.target.value)}
                  placeholder="Вставьте ссылку-приглашение"
                  aria-label="Ссылка-приглашение"
                />
                <Button type="submit" variant="outline" loading={joining}>
                  Присоединиться
                </Button>
              </div>
              {joinError && <InlineError>{joinError}</InlineError>}
            </form>
          </section>

          <aside className="onboarding-aside">
            <div className="onboarding-aside-visual">
              <div className="aside-house">
                <span className="aside-house-roof" />
                <span className="aside-house-body">
                  <span className="aside-window aside-window--one" />
                  <span className="aside-window aside-window--two" />
                  <span className="aside-door" />
                </span>
                <span className="aside-plant" />
              </div>
              <div className="aside-progress-card">
                <span>Общая цель</span>
                <strong>Дом, в который хочется возвращаться</strong>
                <div className="aside-progress">
                  <span />
                </div>
              </div>
            </div>
            <div className="onboarding-features">
              <div>
                <span>
                  <Wallet size={17} />
                </span>
                <p>
                  <strong>Общий бюджет</strong>
                  Взносы и прогресс в одном месте.
                </p>
              </div>
              <div>
                <span>
                  <ShoppingBag size={17} />
                </span>
                <p>
                  <strong>Список покупок</strong>
                  Ссылки, цены и приоритеты.
                </p>
              </div>
              <div>
                <span>
                  <RefreshCw size={17} />
                </span>
                <p>
                  <strong>Синхронизация</strong>
                  Изменения сразу видны обоим.
                </p>
              </div>
            </div>
            <div className="onboarding-tip">
              <CheckCircle2 size={18} />
              <p>После создания вы получите личную ссылку для приглашения партнёра.</p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
