import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Heart,
  Link2,
  LockKeyhole,
  Mail,
  Sparkles,
  UserRound,
  Users,
} from 'lucide-react';
import { api, ApiError } from '../api';
import type { InviteInfo, MeResponse } from '../types';
import { Logo, Button, InlineError } from './ui';
import { ThemeToggle, type Theme } from './ThemeToggle';

export function AuthPage({
  invite,
  inviteError,
  onAuthed,
  theme,
  onToggleTheme,
}: {
  invite: InviteInfo | null;
  inviteError: string;
  onAuthed: (me: MeResponse) => Promise<void>;
  theme: Theme;
  onToggleTheme: () => void;
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState<'form' | 'demo' | null>(null);
  const [error, setError] = useState('');

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    setError('');
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (mode === 'register' && name.trim().length < 2) {
      setError('Напишите, как вас зовут');
      return;
    }
    if (!email.trim()) {
      setError('Введите email');
      return;
    }
    if (password.length < 8) {
      setError('Пароль должен содержать минимум 8 символов');
      return;
    }
    setLoading('form');
    try {
      const result =
        mode === 'login'
          ? await api.login(email.trim(), password)
          : await api.register(name.trim(), email.trim(), password);
      await onAuthed(result);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Не удалось войти. Попробуйте ещё раз.');
      setLoading(null);
    }
  };

  const enterDemo = async () => {
    setError('');
    setLoading('demo');
    try {
      const result = await api.demo();
      await onAuthed(result);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Демо-доступ временно недоступен.');
      setLoading(null);
    }
  };

  return (
    <div className="auth-page">
      <section className="auth-visual" aria-label="О приложении Очаг">
        <div className="auth-visual-top">
          <Logo light />
          <span className="auth-visual-badge">
            <Heart size={13} fill="currentColor" /> для двоих
          </span>
        </div>

        <div className="auth-visual-copy">
          <p className="eyebrow eyebrow--light">Общий бюджет · общий дом</p>
          <h1>
            Дом начинается
            <br />с общих планов
          </h1>
          <p className="auth-visual-lead">
            Копите вдвоём, выбирайте покупки и следите, как мечта о ремонте
            становится ближе. Без таблиц и путаницы.
          </p>
        </div>

        <div className="auth-demo-board" aria-hidden="true">
          <div className="demo-budget-card">
            <div className="demo-budget-head">
              <span>Ремонт квартиры</span>
              <span className="demo-dots">
                <i />
                <i />
              </span>
            </div>
            <div className="demo-budget-amounts">
              <div>
                <span>Собрано</span>
                <strong>468 000 ₽</strong>
              </div>
              <span className="demo-percent">39%</span>
            </div>
            <div className="demo-progress">
              <span />
            </div>
            <div className="demo-budget-foot">
              <span>из 1 200 000 ₽</span>
              <span>осталось 732 000 ₽</span>
            </div>
          </div>

          <div className="demo-product-card">
            <img src="/products/sofa.svg" alt="" />
            <div>
              <span className="demo-product-label">Очень важно</span>
              <strong>Диван «Стокгольм»</strong>
              <span>89 990 ₽</span>
            </div>
            <span className="demo-pin">
              <Heart size={15} fill="currentColor" />
            </span>
          </div>

          <div className="demo-contribution">
            <span className="demo-avatar">А</span>
            <div>
              <strong>Аня внесла 72 000 ₽</strong>
              <span>Премия за проект</span>
            </div>
            <span className="demo-check">✓</span>
          </div>
        </div>

        <div className="auth-visual-footer">
          <div className="auth-quote">
            <span className="auth-quote-mark">“</span>
            <p>У нас наконец-то появился один план вместо десяти заметок.</p>
          </div>
          <div className="auth-couple">
            <span className="auth-couple-avatar auth-couple-avatar--one">А</span>
            <span className="auth-couple-avatar auth-couple-avatar--two">М</span>
            <span>Аня и Максим</span>
          </div>
        </div>
      </section>

      <section className="auth-form-side">
        <div className="auth-form-topbar">
          <span className="auth-mobile-logo">
            <Logo />
          </span>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} compact />
        </div>

        <div className="auth-form-wrap">
          {invite && (
            <div className="invite-banner">
              <span className="invite-banner-icon">
                <Users size={18} />
              </span>
              <div>
                <strong>Вас приглашают в «{invite.projectName}»</strong>
                <span>
                  {invite.ownerName} уже ведёт этот проект. Войдите или зарегистрируйтесь, чтобы
                  присоединиться.
                </span>
              </div>
            </div>
          )}
          {inviteError && <InlineError>{inviteError}</InlineError>}

          <div className="auth-heading">
            <p className="eyebrow">{mode === 'login' ? 'С возвращением' : 'Начнём с малого'}</p>
            <h2>{mode === 'login' ? 'Войдите в Очаг' : 'Создайте аккаунт'}</h2>
            <p>
              {mode === 'login'
                ? 'Продолжите копить на то, что важно для вас двоих.'
                : 'Один аккаунт — один шаг к общему проекту.'}
            </p>
          </div>

          <div className="auth-switch" role="tablist" aria-label="Вход или регистрация">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={mode === 'login' ? 'is-active' : ''}
              onClick={() => switchMode('login')}
            >
              Вход
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={mode === 'register' ? 'is-active' : ''}
              onClick={() => switchMode('register')}
            >
              Регистрация
            </button>
          </div>

          <form className="auth-form" onSubmit={submit} noValidate>
            {mode === 'register' && (
              <label className="auth-input">
                <span>Как вас зовут</span>
                <div className="auth-input-box">
                  <UserRound size={18} />
                  <input
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Например, Аня"
                    autoComplete="name"
                    maxLength={50}
                  />
                </div>
              </label>
            )}
            <label className="auth-input">
              <span>Email</span>
              <div className="auth-input-box">
                <Mail size={18} />
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  inputMode="email"
                />
              </div>
            </label>
            <label className="auth-input">
              <span>Пароль</span>
              <div className="auth-input-box">
                <LockKeyhole size={18} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={mode === 'register' ? 'Минимум 8 символов' : 'Ваш пароль'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>

            {error && <InlineError>{error}</InlineError>}

            <Button
              type="submit"
              size="lg"
              loading={loading === 'form'}
              disabled={loading !== null}
              icon={<ArrowRight size={18} />}
              className="auth-submit"
            >
              {mode === 'login' ? 'Войти' : 'Создать аккаунт'}
            </Button>
          </form>

          <div className="auth-divider">
            <span>или посмотрите изнутри</span>
          </div>

          <button
            type="button"
            className="demo-button"
            onClick={enterDemo}
            disabled={loading !== null}
          >
            {loading === 'demo' ? (
              <span className="demo-button-loading" />
            ) : (
              <Sparkles size={17} />
            )}
            <span>
              <strong>Войти в демо-проект</strong>
              <small>Готовый ремонт, двое участников и список покупок</small>
            </span>
            <ArrowRight size={17} />
          </button>

          <div className="auth-legal">
            <Link2 size={13} />
            <span>
              Продолжая, вы соглашаетесь с бережным отношением к общим данным и бюджету.
            </span>
          </div>
        </div>

        <p className="auth-bottom-note">
          Очаг · личное пространство для общих планов
        </p>
      </section>
    </div>
  );
}
