import { useState } from 'react';
import { ArrowRight, Home, LogOut, Users } from 'lucide-react';
import type { InviteInfo, User } from '../types';
import { Avatar, Button, InlineError, Logo } from './ui';
import { ThemeToggle, type Theme } from './ThemeToggle';

export function JoinInvitePage({
  invite,
  user,
  theme,
  onToggleTheme,
  onAccept,
  onDecline,
  onLogout,
}: {
  invite: InviteInfo;
  user: User;
  theme: Theme;
  onToggleTheme: () => void;
  onAccept: () => Promise<void>;
  onDecline: () => void;
  onLogout: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const accept = async () => {
    setLoading(true);
    setError('');
    try {
      await onAccept();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Не удалось присоединиться к проекту');
      setLoading(false);
    }
  };

  return (
    <div className="join-page">
      <header className="join-header">
        <Logo />
        <div className="join-header-actions">
          <ThemeToggle theme={theme} onToggle={onToggleTheme} compact />
          <div className="join-user">
            <Avatar name={user.name} color={user.color} size={30} />
            <span>{user.name}</span>
            <button type="button" className="icon-btn" onClick={onLogout} aria-label="Выйти" title="Выйти">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      <main className="join-main">
        <div className="join-card">
          <div className="join-illustration">
            <span className="join-ring join-ring--one" />
            <span className="join-ring join-ring--two" />
            <div className="join-house">
              <Home size={46} strokeWidth={1.25} />
            </div>
            <div className="join-people">
              <Avatar name={user.name} color={user.color} size={42} />
              <span className="join-plus">+</span>
              <span className="join-mystery">
                <Users size={20} />
              </span>
            </div>
          </div>
          <p className="eyebrow">Приглашение в проект</p>
          <h1>
            {invite.alreadyMember ? 'Вы уже в этом проекте' : `Присоединяйтесь к «${invite.projectName}»`}
          </h1>
          <p className="join-lead">
            {invite.ownerName} ведёт общий бюджет и список покупок в Очаге. Вместе вы увидите
            один прогресс, историю взносов и все планы.
          </p>
          <div className="join-details">
            <div>
              <span>Проект</span>
              <strong>{invite.projectName}</strong>
            </div>
            <div>
              <span>Приглашает</span>
              <strong>{invite.ownerName}</strong>
            </div>
            <div>
              <span>Участников</span>
              <strong>{invite.memberCount}</strong>
            </div>
          </div>
          {error && <InlineError>{error}</InlineError>}
          <Button
            size="lg"
            loading={loading}
            onClick={accept}
            icon={<ArrowRight size={18} />}
            className="join-submit"
          >
            {invite.alreadyMember ? 'Открыть проект' : 'Присоединиться к проекту'}
          </Button>
          <button type="button" className="join-decline" onClick={onDecline}>
            Не сейчас, вернуться на главную
          </button>
        </div>
      </main>
      <p className="join-footer">Очаг · личное пространство для общих планов</p>
    </div>
  );
}
