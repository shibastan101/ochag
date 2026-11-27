import { Moon, Sun } from 'lucide-react';

export type Theme = 'light' | 'dark';

export function ThemeToggle({
  theme,
  onToggle,
  compact = false,
}: {
  theme: Theme;
  onToggle: () => void;
  compact?: boolean;
}) {
  const nextLabel = theme === 'light' ? 'Включить тёмную тему' : 'Включить светлую тему';
  return (
    <button
      type="button"
      className={`theme-toggle ${compact ? 'theme-toggle--compact' : ''}`}
      onClick={onToggle}
      aria-label={nextLabel}
      title={nextLabel}
    >
      <span className="theme-toggle-icon">{theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}</span>
      {!compact && <span>{theme === 'light' ? 'Тёмная тема' : 'Светлая тема'}</span>}
    </button>
  );
}
