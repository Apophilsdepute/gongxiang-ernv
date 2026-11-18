import { useI18n } from '../i18n.ts';
import { navigate, type Route } from '../router.ts';

export function NavBar({ title, back }: { title: string; back?: Route }) {
  const { t, locale, setLocale } = useI18n();
  return (
    <header class="nav-bar">
      {back ? (
        <button type="button" class="nav-back" onClick={() => navigate(back)} aria-label={t('nav.backAria')}>
          {t('nav.back')}
        </button>
      ) : (
        <span class="nav-side" />
      )}
      <h1 class="nav-title">{title}</h1>
      <span class="nav-side nav-right">
        {/* Visible to everyone, guests included. Only changes the URL (?lang=), nothing else. */}
        <button
          type="button"
          class="lang-switch"
          aria-label={t('lang.aria')}
          lang={locale === 'zh-CN' ? 'en' : 'zh-CN'}
          onClick={() => setLocale(locale === 'zh-CN' ? 'en' : 'zh-CN')}
        >
          {t('lang.switch')}
        </button>
      </span>
    </header>
  );
}
