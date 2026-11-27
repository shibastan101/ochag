import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Home,
  LogOut,
  Plane,
  Plus,
  Settings2,
  ShoppingBag,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import type { Project, ProjectSummary, User } from '../types';
import { Avatar } from './ui';
import { Logo } from './ui';
import { ThemeToggle, type Theme } from './ThemeToggle';

export function Sidebar({
  user,
  project,
  projects,
  activeView,
  onChangeView,
  onSelectProject,
  onCreateProject,
  onEditProject,
  onOpenInvite,
  onLogout,
  theme,
  onToggleTheme,
  productCount,
  tripCount,
  onlineIds,
}: {
  user: User;
  project: Project;
  projects: ProjectSummary[];
  activeView: 'budget' | 'purchases' | 'travel';
  onChangeView: (view: 'budget' | 'purchases' | 'travel') => void;
  onSelectProject: (projectId: string) => void;
  onCreateProject: () => void;
  onEditProject: () => void;
  onOpenInvite: () => void;
  onLogout: () => void;
  theme: Theme;
  onToggleTheme: () => void;
  productCount: number;
  tripCount: number;
  onlineIds: string[];
}) {
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);
  const currentSummary = projects.find((item) => item.id === project.id);
  const members = currentSummary?.members || [];

  useEffect(() => {
    if (!switcherOpen) return;
    const onClick = (event: MouseEvent) => {
      if (!switcherRef.current?.contains(event.target as Node)) setSwitcherOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSwitcherOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [switcherOpen]);

  return (
    <aside className="sidebar">
      <div className="sidebar-top">
        <div className="sidebar-brand">
          <Logo />
        </div>

        <div className="project-switcher" ref={switcherRef}>
          <button
            type="button"
            className={`project-trigger ${switcherOpen ? 'is-open' : ''}`}
            onClick={() => setSwitcherOpen((value) => !value)}
            aria-expanded={switcherOpen}
            aria-haspopup="menu"
          >
            <span className="project-trigger-icon">
              <Home size={17} />
            </span>
            <span className="project-trigger-copy">
              <span>{project.name}</span>
              <small>Общий проект</small>
            </span>
            <ChevronDown size={16} className="project-trigger-chevron" />
          </button>

          {switcherOpen && (
            <div className="project-menu" role="menu">
              <p className="project-menu-label">Ваши проекты</p>
              {projects.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  className={`project-menu-item ${item.id === project.id ? 'is-active' : ''}`}
                  onClick={() => {
                    setSwitcherOpen(false);
                    onSelectProject(item.id);
                  }}
                >
                  <span className="project-menu-icon">
                    <Home size={15} />
                  </span>
                  <span>
                    <strong>{item.name}</strong>
                    <small>
                      {item.members.length === 1
                        ? 'Только вы'
                        : `${item.members.length} участника`}
                    </small>
                  </span>
                  {item.id === project.id && <span className="project-menu-check">✓</span>}
                </button>
              ))}
              <div className="project-menu-actions">
                <button type="button" onClick={() => { setSwitcherOpen(false); onCreateProject(); }}>
                  <Plus size={15} /> Новый проект
                </button>
                <button type="button" onClick={() => { setSwitcherOpen(false); onEditProject(); }}>
                  <Settings2 size={15} /> Настройки
                </button>
              </div>
            </div>
          )}
        </div>

        <nav className="side-nav" aria-label="Основная навигация">
          <button
            type="button"
            className={activeView === 'budget' ? 'is-active' : ''}
            onClick={() => onChangeView('budget')}
          >
            <Wallet size={19} />
            <span>Бюджет</span>
          </button>
          <button
            type="button"
            className={activeView === 'purchases' ? 'is-active' : ''}
            onClick={() => onChangeView('purchases')}
          >
            <ShoppingBag size={19} />
            <span>Покупки</span>
            {productCount > 0 && <span className="side-nav-count">{productCount}</span>}
          </button>
          <button
            type="button"
            className={`side-nav-travel ${activeView === 'travel' ? 'is-active' : ''}`}
            onClick={() => onChangeView('travel')}
          >
            <Plane size={19} />
            <span>Путешествия</span>
            {tripCount > 0 && (
              <span className="side-nav-count side-nav-count--travel">{tripCount}</span>
            )}
          </button>
        </nav>
      </div>

      <div className="sidebar-middle">
        <div className="sidebar-section-title">
          <span>Участники</span>
          <button type="button" onClick={onOpenInvite} aria-label="Пригласить партнёра" title="Пригласить партнёра">
            <UserPlus size={16} />
          </button>
        </div>
        <div className="sidebar-members">
          {members.map((member) => (
            <div className="sidebar-member" key={member.id}>
              <Avatar
                name={member.name}
                color={member.color}
                size={34}
                online={onlineIds.includes(member.id)}
              />
              <div>
                <span>
                  {member.name}
                  {member.id === user.id && <em>вы</em>}
                </span>
                <small>
                  {onlineIds.includes(member.id)
                    ? 'сейчас в сети'
                    : member.role === 'owner'
                      ? 'владелец проекта'
                      : 'участник'}
                </small>
              </div>
            </div>
          ))}
        </div>

        <button type="button" className="sidebar-invite" onClick={onOpenInvite}>
          <span className="sidebar-invite-icon">
            <Users size={17} />
          </span>
          <span>
            <strong>{members.length > 1 ? 'Пригласить ещё' : 'Пригласить партнёра'}</strong>
            <small>Одна ссылка — и вы вместе</small>
          </span>
          <Plus size={16} />
        </button>
      </div>

      <div className="sidebar-bottom">
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        <div className="sidebar-profile">
          <Avatar name={user.name} color={user.color} size={36} />
          <div>
            <strong>{user.name}</strong>
            <span>{user.email}</span>
          </div>
          <button type="button" className="icon-btn" onClick={onLogout} aria-label="Выйти" title="Выйти">
            <LogOut size={17} />
          </button>
        </div>
      </div>
    </aside>
  );
}
