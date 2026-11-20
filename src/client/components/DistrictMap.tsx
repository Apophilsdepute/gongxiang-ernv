// C02 static district schematic (M00 G6; M04_PLAN.md §10; PR-020). An inline SVG drawn
// from fixed shapes: no tiles, no geocoding, no coordinates, no network (CSP-safe). One
// bubble per catalog district sits at a FIXED anchor and shows the count of the SAME
// response's bucket; it never encodes where inside a district a request is.
import { useI18n } from '../i18n.ts';
import { codeLabel } from '../messages.ts';
import type { AreaBucket } from '../discover.ts';

/** Schematic boxes (not geography): position only conveys rough relative layout. */
const SHAPES: Record<string, { x: number; y: number; w: number; h: number }> = {
  'bj-haidian': { x: 8, y: 8, w: 112, h: 136 },
  'bj-xicheng': { x: 126, y: 60, w: 74, h: 104 },
  'bj-dongcheng': { x: 206, y: 60, w: 74, h: 104 },
  'bj-chaoyang': { x: 286, y: 8, w: 66, h: 196 },
  'bj-fengtai': { x: 8, y: 170, w: 272, h: 82 },
};

export function DistrictMap({
  areas,
  selected,
  onSelect,
}: {
  areas: AreaBucket[];
  selected: string;
  onSelect: (areaCode: string) => void;
}) {
  const { t } = useI18n();
  return (
    <figure class="district-map" data-testid="district-map">
      <svg viewBox="0 0 360 260" role="group" aria-label={t('map.aria')}>
        {areas.map((a) => {
          const s = SHAPES[a.area_code];
          if (!s) return null;
          const cx = s.x + s.w / 2;
          const cy = s.y + s.h / 2;
          const label = codeLabel(t, 'area', a.area_code);
          const short = codeLabel(t, 'mapArea', a.area_code);
          const isSel = selected === a.area_code;
          const choose = () => onSelect(a.area_code);
          return (
            <g
              key={a.area_code}
              class={isSel ? 'district selected' : 'district'}
              role="button"
              tabIndex={0}
              aria-pressed={isSel}
              aria-label={t('map.bubble', { area: label, n: a.count })}
              data-area={a.area_code}
              data-count={a.count}
              onClick={choose}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  choose();
                }
              }}
            >
              <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={10} />
              <text x={cx} y={s.y + 20} class="district-label">
                {short}
              </text>
              <circle cx={cx} cy={cy + 8} r={20} class={a.count > 0 ? 'bubble' : 'bubble empty'} />
              <text x={cx} y={cy + 14} class="bubble-count">
                {a.count}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption class="muted">{t('map.title')}</figcaption>
    </figure>
  );
}
