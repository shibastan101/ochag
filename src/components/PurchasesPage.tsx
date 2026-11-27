import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  CheckCircle2,
  ExternalLink,
  ImageOff,
  PackageCheck,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type { Member, Priority, Product, ProductInput, User, WorkspaceData } from '../types';
import {
  discountPercent,
  formatDate,
  hostFromUrl,
  imageSrc,
  money,
  productTotal,
  PRIORITY_META,
} from '../utils';
import {
  Avatar,
  Button,
  ConfirmDialog,
  EmptyState,
  IconButton,
  PriorityBadge,
} from './ui';
import { ProductModal } from './ProductModal';

type ViewFilter = 'active' | 'purchased' | 'all';
type SortMode = 'priority' | 'price-desc' | 'price-asc' | 'date' | 'name';

function ProductCard({
  product,
  member,
  pending,
  onEdit,
  onDelete,
  onTogglePurchased,
  onTogglePinned,
}: {
  product: Product;
  member?: Member;
  pending: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onTogglePurchased: () => void;
  onTogglePinned: () => void;
}) {
  const [broken, setBroken] = useState(false);
  const source = imageSrc(product.imageUrl || product.gallery?.[0] || '');
  const total = productTotal(product.price, product.quantity);
  const discount = discountPercent(product.price, product.originalPrice);
  const hasDetails =
    Boolean(product.description) ||
    Boolean(product.characteristics?.length) ||
    Boolean(product.gallery?.length > 1);

  return (
    <article
      className={`product-card ${product.pinned ? 'is-pinned' : ''} ${
        product.purchased ? 'is-purchased' : ''
      }`}
    >
      <div className="product-media">
        {source && !broken ? (
          <img
            src={source}
            alt={product.title}
            loading="lazy"
            onError={() => setBroken(true)}
          />
        ) : (
          <div className="product-media-fallback">
            <ImageOff size={26} />
            <span>Нет фото</span>
          </div>
        )}

        <button
          type="button"
          className={`pin-button ${product.pinned ? 'is-active' : ''}`}
          onClick={onTogglePinned}
          disabled={pending}
          aria-label={product.pinned ? 'Открепить покупку' : 'Закрепить покупку'}
          title={product.pinned ? 'Открепить' : 'Закрепить вверху'}
        >
          {product.pinned ? <Pin size={16} fill="currentColor" /> : <PinOff size={16} />}
        </button>

        <div className="product-card-actions">
          <IconButton label="Редактировать покупку" onClick={onEdit}>
            <Pencil size={15} />
          </IconButton>
          <IconButton label="Удалить покупку" onClick={onDelete} className="danger-icon">
            <Trash2 size={15} />
          </IconButton>
        </div>

        {product.purchased && (
          <span className="purchased-stamp">
            <Check size={13} /> куплено
          </span>
        )}
      </div>

      <div className="product-body">
        <div className="product-labels">
          <PriorityBadge priority={product.priority} />
          <span className="product-label-badges">
            {discount > 0 && <span className="discount-badge">−{discount}%</span>}
            {product.quantity > 1 && <span className="qty-badge">× {product.quantity}</span>}
          </span>
        </div>

        <h3 className="product-title">
          {product.url ? (
            <a href={product.url} target="_blank" rel="noreferrer noopener">
              {product.title}
            </a>
          ) : (
            product.title
          )}
        </h3>

        <div className="product-source">
          {product.url ? (
            <>
              <ExternalLink size={12} />
              {hostFromUrl(product.url) || 'ссылка на товар'}
            </>
          ) : (
            <span>добавлено вручную</span>
          )}
        </div>

        {hasDetails && (
          <details className="product-details">
            <summary>Подробнее о товаре</summary>
            {product.description && <p>{product.description}</p>}
            {product.characteristics?.length > 0 && (
              <dl className="product-characteristics">
                {product.characteristics.slice(0, 8).map((item) => (
                  <div key={`${item.name}-${item.value}`}>
                    <dt>{item.name}</dt>
                    <dd>{item.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {product.gallery?.length > 1 && (
              <div className="product-gallery">
                {product.gallery.slice(0, 5).map((src, index) => (
                  <img
                    key={`${src}-${index}`}
                    src={imageSrc(src)}
                    alt=""
                    loading="lazy"
                    onError={(event) => {
                      event.currentTarget.style.display = 'none';
                    }}
                  />
                ))}
              </div>
            )}
          </details>
        )}

        <div className="product-price-row">
          <div>
            <strong>{total > 0 ? money(total) : 'Цена не указана'}</strong>
            <span className="product-price-subline">
              {discount > 0 && <s>{money((product.originalPrice || 0) * product.quantity)}</s>}
              {product.quantity > 1 && product.price > 0 && (
                <span>{money(product.price)} за штуку</span>
              )}
              {product.unitPrice && product.unitPrice > 0 && product.unitPrice !== product.price && (
                <span>{money(product.unitPrice)} за 1 шт.</span>
              )}
            </span>
          </div>
          {product.purchased && product.purchasedAt && (
            <span className="product-purchased-date">{formatDate(product.purchasedAt)}</span>
          )}
        </div>

        <div className="product-footer">
          <div className="product-added">
            {member && <Avatar name={member.name} color={member.color} size={22} />}
            <span>{member?.name || 'Участник'}</span>
          </div>
          <button
            type="button"
            className={`purchase-toggle ${product.purchased ? 'is-purchased' : ''}`}
            onClick={onTogglePurchased}
            disabled={pending}
          >
            {product.purchased ? (
              <>
                <RotateCcw size={14} /> Вернуть в план
              </>
            ) : (
              <>
                <CheckCircle2 size={14} /> Куплено
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}

export function PurchasesPage({
  data,
  currentUser,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  notify,
}: {
  data: WorkspaceData;
  currentUser: User;
  onAddProduct: (input: ProductInput) => Promise<void>;
  onUpdateProduct: (id: string, input: Partial<ProductInput>) => Promise<void>;
  onDeleteProduct: (id: string) => Promise<void>;
  notify: (title: string, message?: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [view, setView] = useState<ViewFilter>('active');
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | Priority>('all');
  const [sort, setSort] = useState<SortMode>('priority');
  const [modal, setModal] = useState<{ mode: 'add' } | { mode: 'edit'; product: Product } | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());

  const { products, members } = data;
  const memberMap = useMemo(() => new Map(members.map((member) => [member.id, member])), [members]);

  const active = products.filter((product) => !product.purchased);
  const purchased = products.filter((product) => product.purchased);
  const activeTotal = active.reduce(
    (sum, product) => sum + productTotal(product.price, product.quantity),
    0,
  );
  const purchasedTotal = purchased.reduce(
    (sum, product) => sum + productTotal(product.price, product.quantity),
    0,
  );
  const pinnedCount = active.filter((product) => product.pinned).length;
  const activeUnits = active.reduce((sum, product) => sum + product.quantity, 0);
  const averageUnitPrice = activeUnits ? Math.round(activeTotal / activeUnits) : 0;

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = products.filter((product) => {
      if (view === 'active' && product.purchased) return false;
      if (view === 'purchased' && !product.purchased) return false;
      if (priorityFilter !== 'all' && product.priority !== priorityFilter) return false;
      if (
        query &&
        !product.title.toLowerCase().includes(query) &&
        !hostFromUrl(product.url).toLowerCase().includes(query)
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (a.pinned !== b.pinned) return Number(b.pinned) - Number(a.pinned);
      if (view === 'purchased' && a.purchasedAt && b.purchasedAt) {
        return b.purchasedAt.localeCompare(a.purchasedAt);
      }
      switch (sort) {
        case 'price-desc':
          return productTotal(b.price, b.quantity) - productTotal(a.price, a.quantity);
        case 'price-asc':
          return productTotal(a.price, a.quantity) - productTotal(b.price, b.quantity);
        case 'date':
          return b.createdAt.localeCompare(a.createdAt);
        case 'name':
          return a.title.localeCompare(b.title, 'ru');
        case 'priority':
        default:
          return b.priority - a.priority || b.createdAt.localeCompare(a.createdAt);
      }
    });
  }, [products, view, priorityFilter, search, sort]);

  const hasFilters = search.trim() !== '' || priorityFilter !== 'all' || view !== 'active';

  const setPending = (id: string, value: boolean) => {
    setPendingIds((current) => {
      const next = new Set(current);
      if (value) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const togglePurchased = async (product: Product) => {
    setPending(product.id, true);
    try {
      await onUpdateProduct(product.id, { purchased: !product.purchased });
      notify(
        product.purchased ? 'Покупка возвращена в план' : 'Покупка отмечена купленной',
        product.title,
      );
    } catch (caught) {
      notify(
        'Не удалось обновить покупку',
        caught instanceof Error ? caught.message : undefined,
        'error',
      );
    } finally {
      setPending(product.id, false);
    }
  };

  const togglePinned = async (product: Product) => {
    setPending(product.id, true);
    try {
      await onUpdateProduct(product.id, { pinned: !product.pinned });
    } catch (caught) {
      notify(
        'Не удалось закрепить покупку',
        caught instanceof Error ? caught.message : undefined,
        'error',
      );
    } finally {
      setPending(product.id, false);
    }
  };

  const saveNew = async (input: ProductInput) => {
    await onAddProduct(input);
    notify('Покупка добавлена', `${input.title} появилась в списке.`);
  };

  const saveEdit = async (input: ProductInput) => {
    if (modal?.mode !== 'edit') return;
    await onUpdateProduct(modal.product.id, input);
    notify('Покупка обновлена', input.title);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDeleteProduct(deleteTarget.id);
      notify('Покупка удалена', deleteTarget.title);
      setDeleteTarget(null);
    } catch (caught) {
      notify(
        'Не удалось удалить покупку',
        caught instanceof Error ? caught.message : undefined,
        'error',
      );
    } finally {
      setDeleting(false);
    }
  };

  const clearFilters = () => {
    setSearch('');
    setPriorityFilter('all');
    setView('active');
    setSort('priority');
  };

  return (
    <div className="page purchases-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">
            <ShoppingBag size={14} /> Вишлист для дома
          </p>
          <h1>Покупки</h1>
          <p className="page-subtitle">
            Ссылки, цены и приоритеты — чтобы важное не потерялось по пути.
          </p>
        </div>
        <div className="page-actions">
          <Button icon={<Plus size={18} />} onClick={() => setModal({ mode: 'add' })}>
            Добавить покупку
          </Button>
        </div>
      </header>

      <section className="purchase-summary">
        <div className="purchase-summary-main">
          <span className="purchase-summary-label">Купить по списку</span>
          <strong>{money(activeTotal)}</strong>
          <span className="purchase-summary-note">
            {active.length} {active.length === 1 ? 'позиция' : 'позиций'} · {pinnedCount} закреплено
          </span>
          <span className="purchase-summary-bag" aria-hidden="true">
            <ShoppingBag size={40} strokeWidth={1.3} />
          </span>
        </div>
        <div className="purchase-summary-stats">
          <div>
            <span>Уже куплено</span>
            <strong>{money(purchasedTotal)}</strong>
            <small>{purchased.length} в архиве</small>
          </div>
          <div>
            <span>Средняя цена за штуку</span>
            <strong>{money(averageUnitPrice)}</strong>
            <small>по активному списку</small>
          </div>
        </div>
      </section>

      <div className="purchase-toolbar">
        <div className="search-field">
          <Search size={17} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Поиск по названию или сайту"
            aria-label="Поиск покупок"
          />
          {search && (
            <button type="button" onClick={() => setSearch('')} aria-label="Очистить поиск">
              <X size={15} />
            </button>
          )}
        </div>

        <div className="view-tabs" role="tablist" aria-label="Статус покупок">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'active'}
            className={view === 'active' ? 'is-active' : ''}
            onClick={() => setView('active')}
          >
            Активные <span>{active.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'purchased'}
            className={view === 'purchased' ? 'is-active' : ''}
            onClick={() => setView('purchased')}
          >
            Куплено <span>{purchased.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'all'}
            className={view === 'all' ? 'is-active' : ''}
            onClick={() => setView('all')}
          >
            Все
          </button>
        </div>

        <div className="toolbar-select">
          <SlidersHorizontal size={15} />
          <select
            value={priorityFilter}
            onChange={(event) =>
              setPriorityFilter(event.target.value === 'all' ? 'all' : (Number(event.target.value) as Priority))
            }
            aria-label="Фильтр по приоритету"
          >
            <option value="all">Любой приоритет</option>
            <option value="3">Очень важно</option>
            <option value="2">Средне</option>
            <option value="1">Потом</option>
          </select>
        </div>

        <div className="toolbar-select">
          <ArrowUpDown size={15} />
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as SortMode)}
            aria-label="Сортировка"
          >
            <option value="priority">Сначала важные</option>
            <option value="price-desc">Цена: по убыванию</option>
            <option value="price-asc">Цена: по возрастанию</option>
            <option value="date">Сначала новые</option>
            <option value="name">По названию</option>
          </select>
        </div>
      </div>

      {filtered.length ? (
        <div className="product-grid">
          {filtered.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              member={memberMap.get(product.addedBy)}
              pending={pendingIds.has(product.id)}
              onEdit={() => setModal({ mode: 'edit', product })}
              onDelete={() => setDeleteTarget(product)}
              onTogglePurchased={() => togglePurchased(product)}
              onTogglePinned={() => togglePinned(product)}
            />
          ))}
        </div>
      ) : (
        <div className="panel products-empty-panel">
          <EmptyState
            icon={
              view === 'purchased' ? (
                <PackageCheck size={28} />
              ) : search || priorityFilter !== 'all' ? (
                <Search size={28} />
              ) : (
                <ShoppingBag size={28} />
              )
            }
            title={
              search || priorityFilter !== 'all'
                ? 'Ничего не нашлось'
                : view === 'purchased'
                  ? 'Пока ничего не куплено'
                  : 'Список покупок пока пуст'
            }
            text={
              search || priorityFilter !== 'all'
                ? 'Попробуйте изменить запрос или сбросить фильтры.'
                : view === 'purchased'
                  ? 'Отмечайте купленные вещи — они будут собираться здесь.'
                  : 'Добавьте первую покупку по ссылке: название и цена подтянутся автоматически.'
            }
            action={
              search || priorityFilter !== 'all' ? (
                <Button variant="outline" size="sm" onClick={clearFilters} icon={<X size={15} />}>
                  Сбросить фильтры
                </Button>
              ) : view !== 'purchased' ? (
                <Button size="sm" icon={<Plus size={16} />} onClick={() => setModal({ mode: 'add' })}>
                  Добавить покупку
                </Button>
              ) : undefined
            }
          />
        </div>
      )}

      {hasFilters && filtered.length > 0 && (
        <button type="button" className="clear-filters" onClick={clearFilters}>
          <X size={14} /> Сбросить фильтры
        </button>
      )}

      <ProductModal
        open={modal !== null}
        onClose={() => setModal(null)}
        initial={modal?.mode === 'edit' ? modal.product : null}
        onSave={modal?.mode === 'edit' ? saveEdit : saveNew}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Удалить покупку?"
        description={
          deleteTarget
            ? `«${deleteTarget.title}» исчезнет из общего списка. Это увидят оба участника.`
            : ''
        }
        confirmLabel="Удалить покупку"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
