import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from './api';
import { AlertTriangle } from 'lucide-react';
import type { InviteInfo, MeResponse } from './types';
import { AuthPage } from './components/AuthPage';
import { Onboarding } from './components/Onboarding';
import { Workspace } from './components/Workspace';
import { JoinInvitePage } from './components/JoinInvitePage';
import { Button, Logo, Spinner, ToastViewport, type ToastItem } from './components/ui';
import type { Theme } from './components/ThemeToggle';

const PROJECT_KEY = 'ochag:project';
const THEME_KEY = 'ochag:theme';
const VIEW_KEY = 'ochag:view';

function getInviteCode(pathname: string): string | null {
  const match = pathname.match(/^\/invite\/([^/]+)\/?$/);
  return match ? decodeURIComponent(match[1]) : null;
}

function initialTheme(): Theme {
  const stored = localStorage.getItem(THEME_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export default function App() {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [checking, setChecking] = useState(true);
  const [inviteCode, setInviteCode] = useState<string | null>(() => getInviteCode(location.pathname));
  const [invite, setInvite] = useState<InviteInfo | null>(null);
  const [inviteError, setInviteError] = useState('');
  const [inviteLoading, setInviteLoading] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(() =>
    localStorage.getItem(PROJECT_KEY),
  );
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const notify = useCallback(
    (title: string, message?: string, tone: 'success' | 'error' | 'info' = 'success') => {
      const id = Date.now() + Math.random();
      setToasts((current) => [...current.slice(-2), { id, title, message, tone }]);
      window.setTimeout(() => {
        setToasts((current) => current.filter((toast) => toast.id !== id));
      }, tone === 'error' ? 6000 : 4200);
    },
    [],
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', theme === 'dark' ? '#12150f' : '#f3efe5');
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((current) => (current === 'light' ? 'dark' : 'light'));
  }, []);

  const goHome = useCallback(() => {
    history.pushState({}, '', '/');
    setInviteCode(null);
    setInvite(null);
    setInviteError('');
  }, []);

  const handleSessionExpired = useCallback(() => {
    setMe(null);
    setSelectedProjectId(null);
    localStorage.removeItem(PROJECT_KEY);
    notify('Сессия закончилась', 'Войдите снова, чтобы продолжить.', 'info');
  }, [notify]);

  useEffect(() => {
    const onPopState = () => {
      const code = getInviteCode(location.pathname);
      setInviteCode(code);
      if (!code) {
        setInvite(null);
        setInviteError('');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    let active = true;
    api
      .me()
      .then((result) => {
        if (!active) return;
        setMe(result);
      })
      .catch((error) => {
        if (error instanceof ApiError && error.status !== 401) {
          notify('Не удалось проверить сессию', error.message, 'error');
        }
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [notify]);

  useEffect(() => {
    if (!inviteCode) return;
    let active = true;
    setInviteLoading(true);
    setInviteError('');
    setInvite(null);
    api
      .getInvite(inviteCode)
      .then((result) => {
        if (active) setInvite(result);
      })
      .catch((error) => {
        if (active) {
          setInviteError(
            error instanceof ApiError ? error.message : 'Не удалось проверить приглашение',
          );
        }
      })
      .finally(() => {
        if (active) setInviteLoading(false);
      });
    return () => {
      active = false;
    };
  }, [inviteCode]);

  useEffect(() => {
    if (!me) return;
    const exists = me.projects.some((project) => project.id === selectedProjectId);
    if (!exists) {
      const nextId = me.projects[0]?.id || null;
      setSelectedProjectId(nextId);
      if (nextId) localStorage.setItem(PROJECT_KEY, nextId);
      else localStorage.removeItem(PROJECT_KEY);
    }
  }, [me, selectedProjectId]);

  const selectProject = useCallback((projectId: string) => {
    setSelectedProjectId(projectId);
    localStorage.setItem(PROJECT_KEY, projectId);
    localStorage.setItem(VIEW_KEY, 'budget');
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const result = await api.me();
      setMe(result);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) handleSessionExpired();
    }
  }, [handleSessionExpired]);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // The local session can still be cleared if the server is unreachable.
    }
    setMe(null);
    setSelectedProjectId(null);
    localStorage.removeItem(PROJECT_KEY);
    goHome();
  }, [goHome]);

  const finishAuth = useCallback(
    async (result: MeResponse & { projectId?: string }) => {
      let nextMe: MeResponse = result;
      let preferredProject = result.projectId;
      if (inviteCode) {
        try {
          const accepted = await api.acceptInvite(inviteCode);
          nextMe = await api.me();
          preferredProject = accepted.projectId;
          notify(
            accepted.alreadyMember ? 'С возвращением' : 'Вы присоединились к проекту',
            accepted.alreadyMember
              ? 'Проект уже был в вашем списке.'
              : 'Теперь бюджет и покупки у вас общие.',
          );
        } catch (error) {
          notify(
            'Не удалось присоединиться',
            error instanceof ApiError ? error.message : 'Приглашение больше не действует.',
            'error',
          );
        }
        goHome();
      }
      setMe(nextMe);
      const exists = preferredProject
        ? nextMe.projects.some((project) => project.id === preferredProject)
        : false;
      const nextProjectId = exists
        ? preferredProject!
        : nextMe.projects.find((project) => project.id === selectedProjectId)?.id ||
          nextMe.projects[0]?.id ||
          null;
      setSelectedProjectId(nextProjectId);
      if (nextProjectId) localStorage.setItem(PROJECT_KEY, nextProjectId);
    },
    [goHome, inviteCode, notify, selectedProjectId],
  );

  const acceptInvite = useCallback(async () => {
    if (!inviteCode) return;
    const accepted = await api.acceptInvite(inviteCode);
    const nextMe = await api.me();
    setMe(nextMe);
    setSelectedProjectId(accepted.projectId);
    localStorage.setItem(PROJECT_KEY, accepted.projectId);
    notify(
      accepted.alreadyMember ? 'Проект уже ваш' : 'Добро пожаловать в проект',
      invite ? `«${invite.projectName}» теперь в вашем списке.` : undefined,
    );
    goHome();
  }, [goHome, invite, inviteCode, notify]);

  const declineInvite = useCallback(() => {
    goHome();
  }, [goHome]);

  if (checking) {
    return (
      <div className="app-splash">
        <Logo />
        <Spinner size={22} />
      </div>
    );
  }

  if (inviteCode && !me) {
    return (
      <>
        <AuthPage
          invite={invite}
          inviteError={inviteError}
          onAuthed={finishAuth}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
        <ToastViewport toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (inviteCode && me) {
    if (inviteLoading && !invite) {
      return (
        <div className="app-splash">
          <Logo />
          <Spinner size={22} />
        </div>
      );
    }
    if (invite) {
      return (
        <>
          <JoinInvitePage
            invite={invite}
            user={me.user}
            theme={theme}
            onToggleTheme={toggleTheme}
            onAccept={acceptInvite}
            onDecline={declineInvite}
            onLogout={logout}
          />
          <ToastViewport toasts={toasts} onDismiss={dismissToast} />
        </>
      );
    }
    return (
      <>
        <div className="invite-problem">
          <div className="invite-problem-card">
            <span className="invite-problem-icon">
              <AlertTriangle size={27} />
            </span>
            <h1>Приглашение не сработало</h1>
            <p>
              {inviteError ||
                'Ссылка устарела или была обновлена владельцем проекта. Попросите партнёра прислать новую.'}
            </p>
            <Button onClick={goHome}>Вернуться на главную</Button>
            <button type="button" className="join-decline" onClick={logout}>
              Войти в другой аккаунт
            </button>
          </div>
        </div>
        <ToastViewport toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (!me) {
    return (
      <>
        <AuthPage
          invite={null}
          inviteError=""
          onAuthed={finishAuth}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
        <ToastViewport toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (!me.projects.length) {
    return (
      <>
        <Onboarding
          user={me.user}
          theme={theme}
          onToggleTheme={toggleTheme}
          onCreated={async (result) => {
            setMe(result);
            selectProject(result.projectId);
          }}
          onJoined={async (projectId) => {
            setMe(await api.me());
            selectProject(projectId);
          }}
          onLogout={logout}
          notify={notify}
        />
        <ToastViewport toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const projectId = selectedProjectId || me.projects[0].id;

  return (
    <>
      <Workspace
        key={projectId}
        me={me}
        projectId={projectId}
        theme={theme}
        onToggleTheme={toggleTheme}
        onSelectProject={selectProject}
        onMeUpdated={setMe}
        onRefreshMe={refreshMe}
        onSessionExpired={handleSessionExpired}
        onLogout={logout}
        notify={notify}
      />
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
