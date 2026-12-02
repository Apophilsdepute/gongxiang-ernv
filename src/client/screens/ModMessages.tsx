// M08 Batch 3: 消息举报审核 — the moderator's message-report list, single-message evidence and close-only
// review. Authority is the server's (403 not_moderator; conflicted reports are omitted or refused). The
// evidence is one message fragment with review metadata; it shows no reporter and no identity. Evidence
// lives only in this screen's state, which every identity change discards (App remount; IC-M8-8).
import { useState } from 'preact/hooks';
import { useI18n } from '../i18n.ts';
import { messagingErrorKey, roleKey } from '../messages.ts';
import { mutate, readOnce, type ReportEvidence, REPORT_OUTCOMES, useMsgLive } from '../messaging.ts';
import type { ScreenProps } from '../session.ts';
import { beijingTime } from '../visit.ts';

type Key = Parameters<ReturnType<typeof useI18n>['t']>[0];

export function ModMessages(_: ScreenProps) {
  const { t } = useI18n();
  const live = useMsgLive<{ viewer: string; reports: ReportEvidence[] }>('/api/mod/message-reports');
  const [selected, setSelected] = useState<ReportEvidence | null>(null);
  const [note, setNote] = useState<string | null>(null);
  if (live.status === 401) return <div class="card" data-testid="messages-sign-in"><p>{t('messages.signIn')}</p></div>;
  if (live.status === 403) return <div class="card" data-testid="modmsg-denied"><p>{t('modmsg.notModerator')}</p></div>;
  if (live.status !== 200 || !live.data) return <p class={live.status === null ? 'muted' : 'error'}>{t(live.status === null ? 'common.loading' : live.status === 'neutral' ? 'error.msg.neutral' : 'common.loadError')}</p>;

  async function open(id: string) {
    setNote(null);
    const r = await readOnce<{ viewer: string; report: ReportEvidence }>(`/api/mod/message-reports/${id}`);
    if (!r) return;
    if (r.status === 200 && r.data) setSelected(r.data.report);
    else setNote(t(messagingErrorKey(r.status, (r.data as { error?: string } | null)?.error)));
  }
  async function close(outcome: string) {
    if (!selected) return;
    const r = await mutate<{ viewer: string; report: ReportEvidence }>(`/api/mod/message-reports/${selected.report_id}/close`, { outcome });
    if (r.kind === 'unavailable') return setNote(t('error.msg.neutral'));
    if (r.kind !== 'done') return setSelected(null);
    if (r.status === 200 && r.data) setSelected(r.data.report);
    else setNote(t(messagingErrorKey(r.status, (r.data as { error?: string } | null)?.error)));
    live.reload();
  }
  return (
    <>
      <p class="muted">{t('modmsg.note')}</p>
      <div class="card" data-testid="modmsg-list">
        {live.data.reports.length === 0 ? <p class="muted" data-testid="modmsg-empty">{t('modmsg.empty')}</p> : live.data.reports.map((r) => (
          <button type="button" class="list-item" key={r.report_id} data-testid="modmsg-item" data-status={r.status} onClick={() => void open(r.report_id)}>
            <span>
              <strong>{t(`report.cat.${r.category}` as Key)}</strong>
              <small>{t(r.status === 'open' ? 'modmsg.status.open' : 'modmsg.status.closed')}</small>
              <small class="muted">{t(r.thread_kind === 'booking' ? 'messages.kind.booking' : 'messages.kind.social')}</small>
            </span>
            <span class="chevron">›</span>
          </button>
        ))}
      </div>
      {selected && (
        <div class="card" data-testid="modmsg-evidence">
          <p>
            <small class="muted">{t('modmsg.sender')}: {t(roleKey(selected.message.sender_role))}</small>
          </p>
          <p class="msg-body" data-testid="modmsg-body">{selected.message.body}</p>
          <small class="muted">{t('modmsg.reported')}: {beijingTime(selected.reported_at)}</small>
          {selected.status === 'open' ? (
            REPORT_OUTCOMES.map((o) => (
              <button type="button" class="btn secondary" key={o} data-testid={`modmsg-close-${o}`} onClick={() => void close(o)}>
                {t(`modmsg.close.${o}` as Key)}
              </button>
            ))
          ) : (
            <p data-testid="modmsg-closed">
              {t('modmsg.outcome')}: {t(`modmsg.close.${selected.outcome}` as Key)}
            </p>
          )}
        </div>
      )}
      {note && <p class="error" role="alert">{note}</p>}
    </>
  );
}
