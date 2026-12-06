// RW-B3 (EXT-003): whether this server serves the presentation dataset. Labels only; it changes no rule or flow.
// One read per page load; any failure is treated as "not the presentation dataset" (no label is shown).
import { useEffect, useState } from 'preact/hooks';
import { api } from './api.ts';

let cached: Promise<boolean> | null = null;
function presentationDataset(): Promise<boolean> {
  cached ??= api.get<{ presentation_dataset?: unknown }>('/api/demo-info').then((r) => r.status === 200 && r.data?.presentation_dataset === true);
  return cached;
}

export function usePresentationDataset(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    void presentationDataset().then((v) => live && setOn(v));
    return () => {
      live = false;
    };
  }, []);
  return on;
}
