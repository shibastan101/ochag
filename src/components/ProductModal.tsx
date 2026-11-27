import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ExternalLink,
  ImageOff,
  Link2,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  WandSparkles,
} from 'lucide-react';
import { api, ApiError } from '../api';
import type { Characteristic, Product, ProductInput, Priority } from '../types';
import {
  discountPercent,
  hostFromUrl,
  imageSrc,
  money,
  number,
  parseMoneyInput,
  PRIORITY_META,
} from '../utils';
import { Button, Field, InlineError, Modal, PriorityBadge, Toggle } from './ui';

type MetadataState = 'idle' | 'loading' | 'success' | 'error';

function characteristicsToText(characteristics: Characteristic[]): string {
  return characteristics.map((item) => `${item.name}: ${item.value}`).join('\n');
}

function textToCharacteristics(text: string): Characteristic[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const separator = line.indexOf(':');
      if (separator === -1) return { name: line.slice(0, 80), value: '' };
      return {
        name: line.slice(0, separator).trim().slice(0, 80),
        value: line.slice(separator + 1).trim().slice(0, 240),
      };
    })
    .filter((item) => item.name && item.value);
}

export function ProductModal({
  open,
  onClose,
  initial,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  initial?: Product | null;
  onSave: (input: ProductInput) => Promise<void>;
}) {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState(0);
  const [originalPrice, setOriginalPrice] = useState(0);
  const [unitPrice, setUnitPrice] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [priority, setPriority] = useState<Priority>(2);
  const [pinned, setPinned] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [gallery, setGallery] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [characteristicsText, setCharacteristicsText] = useState('');
  const [metaState, setMetaState] = useState<MetadataState>('idle');
  const [metaMessage, setMetaMessage] = useState('');
  const [sourceHost, setSourceHost] = useState('');
  const [imageBroken, setImageBroken] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const pasteTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setUrl(initial?.url || '');
    setTitle(initial?.title || '');
    setPrice(initial?.price || 0);
    setOriginalPrice(initial?.originalPrice || 0);
    setUnitPrice(initial?.unitPrice || 0);
    setQuantity(initial?.quantity || 1);
    setPriority(initial?.priority || 2);
    setPinned(initial?.pinned || false);
    setImageUrl(initial?.imageUrl || '');
    setGallery(initial?.gallery?.length ? initial.gallery : initial?.imageUrl ? [initial.imageUrl] : []);
    setDescription(initial?.description || '');
    setCharacteristicsText(characteristicsToText(initial?.characteristics || []));
    setMetaState('idle');
    setMetaMessage('');
    setSourceHost(initial?.url ? hostFromUrl(initial.url) : '');
    setImageBroken(false);
    setLoading(false);
    setError('');
    // Only reinitialize when a different dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial?.id]);

  useEffect(() => {
    setImageBroken(false);
  }, [imageUrl]);

  useEffect(
    () => () => {
      if (pasteTimer.current) window.clearTimeout(pasteTimer.current);
    },
    [],
  );

  const loadMetadata = async (rawUrl?: string) => {
    const target = String(rawUrl ?? url).trim();
    if (!/^https?:\/\//i.test(target)) {
      setMetaState('error');
      setMetaMessage('Вставьте полную ссылку, начинающуюся с https://');
      return;
    }
    setMetaState('loading');
    setMetaMessage('');
    try {
      const metadata = await api.metadata(target);
      setUrl(metadata.url || target);
      setSourceHost(metadata.sourceHost || hostFromUrl(target));
      if (metadata.title) setTitle((current) => (current.trim() ? current : metadata.title));
      if (metadata.price) setPrice((current) => (current > 0 ? current : metadata.price || 0));
      if (metadata.originalPrice) {
        setOriginalPrice((current) => (current > 0 ? current : metadata.originalPrice || 0));
      }
      if (metadata.unitPrice) {
        setUnitPrice((current) => (current > 0 ? current : metadata.unitPrice || 0));
      }
      if (metadata.imageUrl) setImageUrl(metadata.imageUrl);
      if (metadata.gallery?.length) {
        setGallery((current) => (current.length ? current : metadata.gallery));
      }
      if (metadata.description) {
        setDescription((current) => (current.trim() ? current : metadata.description));
      }
      if (metadata.characteristics?.length) {
        setCharacteristicsText((current) =>
          current.trim() ? current : characteristicsToText(metadata.characteristics),
        );
      }
      setMetaState(metadata.partial ? 'error' : 'success');
      setMetaMessage(metadata.warning || 'Данные загружены — проверьте цену перед сохранением.');
    } catch (caught) {
      setMetaState('error');
      setMetaMessage(
        caught instanceof ApiError
          ? caught.message
          : 'Не удалось загрузить данные. Заполните название и цену вручную.',
      );
    }
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text').trim();
    if (!/^https?:\/\//i.test(pasted) || initial) return;
    if (pasteTimer.current) window.clearTimeout(pasteTimer.current);
    pasteTimer.current = window.setTimeout(() => loadMetadata(pasted), 80);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!title.trim()) {
      setError('Добавьте название товара');
      return;
    }
    if (url && !/^https?:\/\//i.test(url)) {
      setError('Ссылка должна начинаться с https://');
      return;
    }
    setLoading(true);
    try {
      await onSave({
        title: title.trim(),
        url: url.trim(),
        imageUrl: imageUrl.trim(),
        price,
        originalPrice: originalPrice > 0 ? originalPrice : null,
        unitPrice: unitPrice > 0 ? unitPrice : null,
        quantity,
        priority,
        pinned,
        description: description.trim(),
        characteristics: textToCharacteristics(characteristicsText),
        gallery: gallery.filter(Boolean).slice(0, 10),
      });
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Не удалось сохранить покупку');
      setLoading(false);
    }
  };

  const total = price * quantity;
  const preview = imageSrc(imageUrl || gallery[0] || '');
  const discount = discountPercent(price, originalPrice);
  const unitLabel = unitPrice > 0 ? unitPrice : quantity > 1 ? price : 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? 'Редактировать покупку' : 'Добавить покупку'}
      subtitle={
        initial
          ? 'Обновите цену или детали — партнёр увидит изменения.'
          : 'Вставьте ссылку — мы попробуем подтянуть название, фото и цену.'
      }
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Отмена
          </Button>
          <Button
            type="submit"
            form="product-form"
            loading={loading}
            icon={<ShoppingBag size={17} />}
          >
            {initial ? 'Сохранить' : 'Добавить в список'}
          </Button>
        </>
      }
    >
      <form id="product-form" className="product-form" onSubmit={submit} noValidate>
        <div className="product-url-block">
          <span className="product-url-label">
            <Link2 size={15} /> Ссылка на товар
          </span>
          <div className="product-url-row">
            <input
              className="input"
              value={url}
              onChange={(event) => {
                setUrl(event.target.value);
                if (metaState !== 'loading') setMetaState('idle');
              }}
              onPaste={handlePaste}
              placeholder="https://www.ozon.ru/product/..."
              inputMode="url"
              autoComplete="off"
            />
            <Button
              variant="outline"
              onClick={() => loadMetadata()}
              loading={metaState === 'loading'}
              icon={<WandSparkles size={16} />}
            >
              {metaState === 'loading' ? 'Загружаем' : 'Загрузить'}
            </Button>
          </div>
          <p className="product-url-hint">
            Ozon, Wildberries, Яндекс Маркет, AliExpress. Если сайт закроет доступ — заполните
            поля вручную, всё сохранится.
          </p>
          {metaState !== 'idle' && (
            <div className={`metadata-note metadata-note--${metaState}`}>
              {metaState === 'loading' ? (
                <>
                  <Loader2 size={15} className="spin" />
                  <span>Открываем страницу и ищем данные товара…</span>
                </>
              ) : (
                <>
                  {metaState === 'success' ? <Sparkles size={15} /> : <ImageOff size={15} />}
                  <div className="metadata-copy">
                    <strong>
                      {metaState === 'success' ? 'Данные загружены' : 'Ошибка загрузки'}
                    </strong>
                    <span>{metaMessage}</span>
                  </div>
                  {sourceHost && <span className="metadata-host">{sourceHost}</span>}
                  {metaState === 'error' && (
                    <button
                      type="button"
                      className="metadata-retry"
                      onClick={() => loadMetadata()}
                      title="Повторить загрузку"
                    >
                      <RefreshCw size={13} /> Ещё раз
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <div className={`product-preview ${preview && !imageBroken ? 'has-image' : ''}`}>
          {preview && !imageBroken ? (
            <img src={preview} alt="" onError={() => setImageBroken(true)} />
          ) : (
            <div className="product-preview-fallback">
              <ImageOff size={24} />
              <span>Добавьте фото по ссылке</span>
            </div>
          )}
          <div className="product-preview-info">
            <span className="product-preview-site">
              {sourceHost || 'Новая покупка'}
              {url && (
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer noopener"
                  aria-label="Открыть ссылку на товар"
                >
                  <ExternalLink size={13} />
                </a>
              )}
            </span>
            <strong>{title || 'Название товара'}</strong>
            <div className="product-preview-bottom">
              <span>{priority && <PriorityBadge priority={priority} />}</span>
              <span className="product-preview-price">
                {total > 0 ? money(total) : 'Цена не указана'}
                {discount > 0 && <small className="price-old">{money(originalPrice * quantity)}</small>}
                {discount > 0 && <small className="discount-label">−{discount}%</small>}
                {quantity > 1 && total > 0 && (
                  <small>
                    {money(price)} × {quantity}
                  </small>
                )}
                {unitLabel > 0 && <small>{money(unitLabel)} за 1 шт.</small>}
              </span>
            </div>
          </div>
        </div>

        <div className="product-fields">
          <Field label="Название">
            <input
              className="input"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Например, диван для гостиной"
              maxLength={160}
              autoFocus={Boolean(initial)}
            />
          </Field>

          <div className="product-price-grid">
            <Field label="Текущая цена">
              <div className="money-input">
                <input
                  className="input"
                  value={price ? number(price) : ''}
                  onChange={(event) => setPrice(parseMoneyInput(event.target.value))}
                  placeholder="0"
                  inputMode="numeric"
                />
                <span>₽</span>
              </div>
            </Field>
            <Field label="Цена без скидки" optional>
              <div className="money-input">
                <input
                  className="input"
                  value={originalPrice ? number(originalPrice) : ''}
                  onChange={(event) => setOriginalPrice(parseMoneyInput(event.target.value))}
                  placeholder="0"
                  inputMode="numeric"
                />
                <span>₽</span>
              </div>
            </Field>
            <Field label="Количество">
              <div className="stepper">
                <button
                  type="button"
                  onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                  aria-label="Уменьшить количество"
                  disabled={quantity <= 1}
                >
                  <Minus size={15} />
                </button>
                <input
                  value={quantity}
                  onChange={(event) => {
                    const next = Number(event.target.value.replace(/\D/g, ''));
                    setQuantity(Number.isFinite(next) ? Math.min(99, Math.max(1, next || 1)) : 1);
                  }}
                  inputMode="numeric"
                  aria-label="Количество"
                />
                <button
                  type="button"
                  onClick={() => setQuantity((value) => Math.min(99, value + 1))}
                  aria-label="Увеличить количество"
                  disabled={quantity >= 99}
                >
                  <Plus size={15} />
                </button>
              </div>
            </Field>
          </div>
          {unitLabel > 0 && (
            <p className="product-unit-hint">
              Цена за 1 шт.: <strong>{money(unitLabel)}</strong>
              {unitPrice > 0 && <span> · по данным карточки товара</span>}
            </p>
          )}

          <Field
            label="Краткое описание"
            optional
            hint="Подтягивается из карточки товара, можно отредактировать вручную."
          >
            <textarea
              className="input"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Что важно знать об этом товаре"
              rows={3}
              maxLength={4000}
            />
          </Field>

          <div className="field">
            <span className="field-label">Приоритет</span>
            <div className="priority-picker" role="radiogroup" aria-label="Приоритет покупки">
              {([3, 2, 1] as Priority[]).map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={priority === value}
                  className={`priority-option priority-option--${PRIORITY_META[value].tone} ${
                    priority === value ? 'is-active' : ''
                  }`}
                  onClick={() => setPriority(value)}
                >
                  <span className="priority-dot" />
                  <span>{PRIORITY_META[value].label}</span>
                  {priority === value && <span className="priority-check">✓</span>}
                </button>
              ))}
            </div>
          </div>

          <div className="product-toggles">
            <Toggle
              checked={pinned}
              onChange={setPinned}
              label="Закрепить вверху"
              description="Важная покупка всегда будет на виду."
            />
          </div>

          <details className="product-advanced">
            <summary>Характеристики и фотографии</summary>
            <div className="product-advanced-body">
              <Field
                label="Характеристики"
                optional
                hint="По одной на строку в формате «Название: значение»."
              >
                <textarea
                  className="input"
                  value={characteristicsText}
                  onChange={(event) => setCharacteristicsText(event.target.value)}
                  placeholder={'Материал: дуб\nШирина: 220 см\nЦвет: оливковый'}
                  rows={4}
                />
              </Field>
              <Field
                label="Ссылки на фотографии"
                optional
                hint="По одной в строке. Первая станет главным изображением, если не задано отдельное."
              >
                <textarea
                  className="input"
                  value={gallery.join('\n')}
                  onChange={(event) =>
                    setGallery(
                      event.target.value
                        .split('\n')
                        .map((value) => value.trim())
                        .filter(Boolean),
                    )
                  }
                  placeholder="https://..."
                  rows={3}
                />
              </Field>
              <Field
                label="Главное изображение"
                optional
                hint="Прямая ссылка на картинку. Если пусто, будет показана заглушка."
              >
                <input
                  className="input"
                  value={imageUrl}
                  onChange={(event) => setImageUrl(event.target.value)}
                  placeholder="https://..."
                  inputMode="url"
                />
              </Field>
              {gallery.length > 0 && (
                <div className="product-gallery-preview">
                  {gallery.slice(0, 5).map((src, index) => (
                    <img
                      key={`${src}-${index}`}
                      src={imageSrc(src)}
                      alt=""
                      onError={(event) => {
                        event.currentTarget.style.display = 'none';
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          </details>
        </div>

        {error && <InlineError>{error}</InlineError>}
        {!initial && (
          <div className="form-note">
            <span className="form-note-dot" />
            После добавления покупку можно отметить купленной или вернуть в план.
          </div>
        )}
      </form>
    </Modal>
  );
}
