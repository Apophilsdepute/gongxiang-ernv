// Friendly empty state for features that belong to later milestones.
export function Placeholder({ title, detail, milestone }: { title: string; detail: string; milestone: string }) {
  return (
    <section class="card empty">
      <h2>{title}</h2>
      <p>{detail}</p>
      <p class="muted">本功能尚未开放（计划于 {milestone} 实现）</p>
    </section>
  );
}
