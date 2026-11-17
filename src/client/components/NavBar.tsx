import { navigate, type Route } from '../router.ts';

export function NavBar({ title, back }: { title: string; back?: Route }) {
  return (
    <header class="nav-bar">
      {back ? (
        <button type="button" class="nav-back" onClick={() => navigate(back)} aria-label="返回">
          ‹ 返回
        </button>
      ) : (
        <span class="nav-side" />
      )}
      <h1 class="nav-title">{title}</h1>
      <span class="nav-side" />
    </header>
  );
}
