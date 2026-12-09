// C02 static district schematic (M00 G6; M04_PLAN.md §10; PR-020). An inline SVG drawn
// from fixed shapes: no tiles, no geocoding, no coordinates, no network (CSP-safe). One
// bubble per catalog district sits at a FIXED anchor and shows the count of the SAME
// response's bucket; it never encodes where inside a district a request is.
import { useI18n } from '../i18n.ts';
import { codeLabel } from '../messages.ts';
import type { AreaBucket } from '../discover.ts';

/**
 * Schematic outlines (AUTH-DEMO-POLISH): simplified shapes in roughly the right relative positions (海淀 north-west,
 * 西城 and 东城 in the centre, 朝阳 east, 丰台 south-west). NOT geography, boundaries or scale, and not a standard map
 * (no 审图号 is claimed): the official standard map could not be verified for use here, so the clearly labelled
 * schematic stays. `label` and `bubble` are fixed anchors; a bubble never encodes a location inside a district.
 */
const SHAPES: Record<string, { d: string; label: [number, number]; bubble: [number, number] }> = {
  'bj-haidian': { d: 'M12,24 L66,10 L124,16 L146,48 L146,150 L100,162 L42,154 L16,112 Z', label: [80, 54], bubble: [80, 104] },
  'bj-xicheng': { d: 'M146,84 L192,80 L192,172 L146,172 Z', label: [169, 104], bubble: [169, 142] },
  'bj-dongcheng': { d: 'M192,80 L236,84 L238,172 L192,172 Z', label: [215, 104], bubble: [215, 142] },
  'bj-chaoyang': { d: 'M146,48 L190,30 L250,12 L322,18 L350,70 L346,170 L322,226 L262,236 L238,172 L236,84 L192,80 L146,84 Z', label: [298, 62], bubble: [296, 132] },
  'bj-fengtai': { d: 'M42,154 L100,162 L146,150 L146,172 L238,172 L262,236 L200,252 L110,250 L46,232 L20,196 Z', label: [140, 196], bubble: [140, 226] },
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
              <path d={s.d} />
              <text x={s.label[0]} y={s.label[1]} class="district-label">
                {short}
              </text>
              <circle cx={s.bubble[0]} cy={s.bubble[1]} r={18} class={a.count > 0 ? 'bubble' : 'bubble empty'} />
              <text x={s.bubble[0]} y={s.bubble[1] + 6} class="bubble-count">
                {a.count}
              </text>
            </g>
          );
        })}
        <g class="map-north" aria-hidden="true">
          <path d="M334,240 L340,226 L346,240 L340,236 Z" />
          <text x={340} y={254}>{t('map.north')}</text>
        </g>
      </svg>
      <figcaption class="muted">{t('map.title')}</figcaption>
    </figure>
  );
}
