import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  FolderPlus,
  Home,
  LogOut,
  Plane,
  RefreshCw,
  ShoppingBag,
  Wallet,
  WifiOff,
} from 'lucide-react';
import { api, ApiError } from '../api';
import type {
  ContributionInput,
  MeResponse,
  ProductInput,
  Trip,
  TripInput,
  TripItem,
  TripItemInput,
  WorkspaceData,
} from '../types';
import { Avatar, Button, Logo, Spinner } from './ui';
import { Sidebar } from './Sidebar';
import { BudgetPage } from './BudgetPage';
import { PurchasesPage } from './PurchasesPage';
import { TravelPage } from './TravelPage';
import { ProjectModal } from './ProjectModal';
import { InviteModal } from './InviteModal';
import { ThemeToggle, type Theme } from './ThemeToggle';

type LiveStatus = 'connecting' | 'online' | 'offline';

function eventToast(payload: {
  entity: string;
  action: string;
  actor?: { name: string };
  title?: string;
}): { title: string; message?: string } {
  const actor = payload.actor?.name || 'Партнёр';
  switch (payload.entity) {
    case 'contribution':
      return {
        title: payload.action === 'deleted' ? 'Взнос удалён' : 'Общая копилка обновилась',
        message:
          payload.action === 'created'
            ? `${actor}: новый взнос в общей истории.`
            : `${actor}: история взносов обновлена.`,
      };
    case 'product':
      if (payload.action === 'purchased') {
        return { title: 'Покупка отмечена купленной', message: `${actor}: ${payload.title || 'товар'}` };
      }
      if (payload.action === 'deleted') {
        return { title: 'Покупка удалена', message: payload.title || actor };
      }
      return {
        title: payload.action === 'created' ? 'Новая покупка' : 'Покупка обновлена',
        message: `${actor}: ${payload.title || 'список покупок'}`,
      };
    case 'trip':
      return {
        title:
          payload.action === 'deleted'
            ? 'Путешествие удалено'
            : payload.action === 'created'
              ? 'Новое путешествие'
              : 'Путешествие обновлено',
        message: payload.title ? `${actor}: ${payload.title}` : `${actor}: изменения в поездках.`,
      };
    case 'tripItem':
      return {
        title: payload.action === 'deleted' ? 'Деталь удалена' : 'Детали поездки обновились',
        message: payload.title ? `${actor}: ${payload.title}` : `${actor}: изменения в поездке.`,
      };
    case 'member':
      return { title: 'В проекте новый участник', message: `${actor} теперь с вами в проекте.` };
    default:
      return { title: 'Проект обновлён', message: `${actor}: изменены настройки проекта.` };
  }
}

export function Workspace({
  me,
  projectId,
  theme,
  onToggleTheme,
  onSelectProject,
  onMeUpdated,
  onRefreshMe,
  onSessionExpired,
  onLogout,
  notify,
}: {
  me: MeResponse;
  projectId: string;
  theme: Theme;
  onToggleTheme: () => void;
  onSelectProject: (projectId: string) => void;
  onMeUpdated: (me: MeResponse) => void;
  onRefreshMe: () => Promise<void>;
  onSessionExpired: () => void;
  onLogout: () => void;
  notify: (title: string, message?: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const projectSummary = me.projects.find((project) => project.id === projectId) || me.projects[0];
  const [data, setData] = useState<WorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeView, setActiveView] = useState<'budget' | 'purchases' | 'travel'>(() => {
    const saved = localStorage.getItem('ochag:view');
    return saved === 'purchases' || saved === 'travel' ? saved : 'budget';
  });
  const [liveStatus, setLiveStatus] = useState<LiveStatus>('connecting');
  const [onlineIds, setOnlineIds] = useState<string[]>([me.user.id]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [projectModal, setProjectModal] = useState<'create' | 'edit' | null>(null);
  const [mobileSwitcherOpen, setMobileSwitcherOpen] = useState(false);
  const mobileSwitcherRef = useRef<HTMLDivElement>(null);
  const refreshTimer = useRef<number | null>(null);

  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true);
      setLoadError('');
      try {
        const result = await api.getProject(projectId);
        setData(result);
      } catch (caught) {
        if (caught instanceof ApiError && caught.status === 401) {
          onSessionExpired();
          return;
        }
        setLoadError(caught instanceof Error ? caught.message : 'Не удалось загрузить проект');
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [projectId, onSessionExpired],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    localStorage.setItem('ochag:view', activeView);
  }, [activeView]);

  useEffect(() => {
    if (!mobileSwitcherOpen) return;
    const onClick = (event: MouseEvent) => {
      if (!mobileSwitcherRef.current?.contains(event.target as Node)) setMobileSwitcherOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [mobileSwitcherOpen]);

  useEffect(() => {
    let stopped = false;
    let socket: WebSocket | null = null;
    let retryTimer: number | null = null;

    const connect = () => {
      if (stopped) return;
      setLiveStatus('connecting');
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      socket = new WebSocket(`${protocol}//${window.location.host}/ws?projectId=${encodeURIComponent(projectId)}`);

      socket.onopen = () => {
        if (!stopped) setLiveStatus('online');
      };
      socket.onmessage = (event) => {
        let payload: {
          type: string;
          userIds?: string[];
          entity?: string;
          action?: string;
          actor?: { id: string; name: string };
          title?: string;
        };
        try {
          payload = JSON.parse(event.data);
        } catch {
          return;
        }
        if (payload.type === 'presence' || payload.type === 'ready') {
          setOnlineIds(payload.userIds || []);
          return;
        }
        if (payload.type === 'project:updated') {
          if (payload.actor?.id && payload.actor.id !== me.user.id) {
            const toast = eventToast({
              entity: payload.entity || '',
              action: payload.action || '',
              actor: payload.actor,
              title: payload.title,
            });
            notify(toast.title, toast.message, 'info');
          }
          if (payload.entity === 'member') void onRefreshMe();
          if (refreshTimer.current) window.clearTimeout(refreshTimer.current);
          refreshTimer.current = window.setTimeout(() => void load(true), 120);
        }
      };
      socket.onclose = () => {
        if (stopped) return;
        setLiveStatus('offline');
        setOnlineIds([me.user.id]);
        retryTimer = window.setTimeout(connect, 3500);
      };
      socket.onerror = () => {
        socket?.close();
      };
    };

    connect();
    return () => {
      stopped = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      if (refreshTimer.current) window.clearTimeout(refreshTimer.current);
      socket?.close();
    };
  }, [projectId, me.user.id, load, notify, onRefreshMe]);

  const activeProducts = useMemo(
    () => data?.products.filter((product) => !product.purchased).length || 0,
    [data],
  );
  const tripCount = data?.trips?.length || 0;

  const saveContribution = async (input: ContributionInput) => {
    await api.addContribution(projectId, input);
    await load(true);
    void onRefreshMe();
  };

  const updateContribution = async (id: string, input: ContributionInput) => {
    await api.updateContribution(id, input);
    await load(true);
    void onRefreshMe();
  };

  const deleteContribution = async (id: string) => {
    await api.deleteContribution(id);
    await load(true);
    void onRefreshMe();
  };

  const addProduct = async (input: ProductInput) => {
    await api.addProduct(projectId, input);
    await load(true);
  };

  const updateProduct = async (id: string, input: Partial<ProductInput>) => {
    await api.updateProduct(id, input);
    await load(true);
  };

  const deleteProduct = async (id: string) => {
    await api.deleteProduct(id);
    await load(true);
  };

  const addTrip = async (input: TripInput): Promise<Trip> => {
    const trip = await api.addTrip(projectId, input);
    await load(true);
    return trip;
  };

  const updateTrip = async (id: string, input: Partial<TripInput>): Promise<Trip> => {
    const trip = await api.updateTrip(id, input);
    await load(true);
    return trip;
  };

  const deleteTrip = async (id: string) => {
    await api.deleteTrip(id);
    await load(true);
  };

  const addTripItem = async (tripId: string, input: TripItemInput): Promise<TripItem> => {
    const item = await api.addTripItem(tripId, input);
    await load(true);
    return item;
  };

  const updateTripItem = async (id: string, input: Partial<TripItemInput>): Promise<TripItem> => {
    const item = await api.updateTripItem(id, input);
    await load(true);
    return item;
  };

  const deleteTripItem = async (id: string) => {
    await api.deleteTripItem(id);
    await load(true);
  };

  const saveProject = async (name: string, targetAmount: number) => {
    if (!data) return;
    if (projectModal === 'create') {
      const result = await api.createProject(name, targetAmount);
      onMeUpdated(result);
      onSelectProject(result.projectId);
      notify('Проект создан', `«${name}» готов к первым взносам.`);
      return;
    }
    await api.updateProject(projectId, { name, targetAmount });
    await load(true);
    await onRefreshMe();
    notify('Проект обновлён', 'Название и цель сохранены.');
  };

  const rotateInvite = async () => {
    const result = await api.rotateInvite(projectId);
    setData((current) =>
      current ? { ...current, project: { ...current.project, inviteCode: result.inviteCode } } : current,
    );
    await onRefreshMe();
  };

  if (!projectSummary) {
    return (
      <div className="workspace-error">
        <p>Проект не найден.</p>
        <Button onClick={() => window.location.reload()}>Обновить</Button>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <Sidebar
        user={me.user}
        project={data?.project || projectSummary}
        projects={me.projects}
        activeView={activeView}
        onChangeView={setActiveView}
        onSelectProject={onSelectProject}
        onCreateProject={() => setProjectModal('create')}
        onEditProject={() => setProjectModal('edit')}
        onOpenInvite={() => setInviteOpen(true)}
        onLogout={onLogout}
        theme={theme}
        onToggleTheme={onToggleTheme}
        productCount={activeProducts}
        tripCount={tripCount}
        onlineIds={onlineIds}
      />

      <div className="app-main-wrap">
        <header className="mobile-header">
          <Logo compact />
          <div className="mobile-project-wrap" ref={mobileSwitcherRef}>
            <button
              type="button"
              className="mobile-project"
              onClick={() => setMobileSwitcherOpen((value) => !value)}
              aria-expanded={mobileSwitcherOpen}
            >
              <span>{data?.project.name || projectSummary.name}</span>
              <ChevronDown size={14} />
            </button>
            {mobileSwitcherOpen && (
              <div className="mobile-project-menu">
                <p>Проекты</p>
                {me.projects.map((project) => (
                  <button
                    key={project.id}
                    type="button"
                    className={project.id === projectId ? 'is-active' : ''}
                    onClick={() => {
                      setMobileSwitcherOpen(false);
                      onSelectProject(project.id);
                    }}
                  >
                    <Home size={15} />
                    <span>{project.name}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setMobileSwitcherOpen(false);
                    setProjectModal('create');
                  }}
                >
                  <FolderPlus size={15} />
                  <span>Новый проект</span>
                </button>
              </div>
            )}
          </div>
          <div className="mobile-header-actions">
            <span
              className={`live-dot live-dot--${liveStatus}`}
              title={
                liveStatus === 'online'
                  ? 'Синхронизация активна'
                  : liveStatus === 'connecting'
                    ? 'Подключаемся'
                    : 'Нет соединения'
              }
            />
            <ThemeToggle theme={theme} onToggle={onToggleTheme} compact />
          </div>
        </header>

        <main className="app-main">
          {loading && !data ? (
            <WorkspaceSkeleton />
          ) : loadError && !data ? (
            <div className="workspace-error panel">
              <WifiOff size={28} />
              <h2>Не удалось загрузить проект</h2>
              <p>{loadError}</p>
              <Button icon={<RefreshCw size={16} />} onClick={() => void load()}>
                Попробовать снова
              </Button>
            </div>
          ) : data ? (
            activeView === 'budget' ? (
              <BudgetPage
                data={data}
                currentUser={me.user}
                onlineIds={onlineIds}
                onSaveContribution={saveContribution}
                onUpdateContribution={updateContribution}
                onDeleteContribution={deleteContribution}
                onEditGoal={() => setProjectModal('edit')}
                onOpenInvite={() => setInviteOpen(true)}
                notify={notify}
              />
            ) : activeView === 'purchases' ? (
              <PurchasesPage
                data={data}
                currentUser={me.user}
                onAddProduct={addProduct}
                onUpdateProduct={updateProduct}
                onDeleteProduct={deleteProduct}
                notify={notify}
              />
            ) : (
              <TravelPage
                data={data}
                currentUser={me.user}
                onlineIds={onlineIds}
                onAddTrip={addTrip}
                onUpdateTrip={updateTrip}
                onDeleteTrip={deleteTrip}
                onAddTripItem={addTripItem}
                onUpdateTripItem={updateTripItem}
                onDeleteTripItem={deleteTripItem}
                notify={notify}
              />
            )
          ) : null}
          {data && liveStatus === 'offline' && (
            <div className="offline-note">
              <WifiOff size={14} /> Нет соединения в реальном времени. Пробуем переподключиться…
            </div>
          )}
        </main>

        <nav className="mobile-nav" aria-label="Основная навигация">
          <button
            type="button"
            className={activeView === 'budget' ? 'is-active' : ''}
            onClick={() => setActiveView('budget')}
          >
            <Wallet size={20} />
            <span>Бюджет</span>
          </button>
          <button
            type="button"
            className={activeView === 'purchases' ? 'is-active' : ''}
            onClick={() => setActiveView('purchases')}
          >
            <span className="mobile-nav-icon">
              <ShoppingBag size={20} />
              {activeProducts > 0 && <i>{activeProducts}</i>}
            </span>
            <span>Покупки</span>
          </button>
          <button
            type="button"
            className={activeView === 'travel' ? 'is-active mobile-nav-travel' : 'mobile-nav-travel'}
            onClick={() => setActiveView('travel')}
          >
            <span className="mobile-nav-icon">
              <Plane size={20} />
              {tripCount > 0 && <i className="travel-badge">{tripCount}</i>}
            </span>
            <span>Путешествия</span>
          </button>
        </nav>
      </div>

      {data && (
        <>
          <InviteModal
            open={inviteOpen}
            onClose={() => setInviteOpen(false)}
            project={data.project}
            members={data.members}
            currentUserId={me.user.id}
            onlineIds={onlineIds}
            onRotate={rotateInvite}
            notify={notify}
          />
          <ProjectModal
            open={projectModal !== null}
            onClose={() => setProjectModal(null)}
            mode={projectModal === 'create' ? 'create' : 'edit'}
            initial={projectModal === 'edit' ? data.project : null}
            onSave={saveProject}
          />
        </>
      )}
    </div>
  );
}

function WorkspaceSkeleton() {
  return (
    <div className="page skeleton-page" aria-label="Загрузка проекта">
      <div className="skeleton skeleton-heading" />
      <div className="budget-grid">
        <div className="skeleton skeleton-hero" />
        <div className="skeleton-aside">
          <div className="skeleton skeleton-card" />
          <div className="skeleton skeleton-card skeleton-card--small" />
        </div>
      </div>
      <div className="skeleton skeleton-table" />
      <span className="visually-hidden">
        <Spinner /> Загружаем проект
      </span>
    </div>
  );
}
