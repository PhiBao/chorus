import { useEffect, useState } from 'react';
import { StatusPill } from './StatusPill';
import { Timecode, formatTimecode, maskPhone } from './Timecode';
import { Waveform } from './Waveform';

export type CallDoc = {
  _id: string;
  contributorId: string;
  status: string;
  attempt: number;
  durationSec?: number;
  recordingSeconds?: number;
  recordingUrl?: string | null;
  transcript?: Array<{ role: string; text: string; at: number }>;
  transcriptText?: string;
  consentRecording?: boolean;
  error?: string;
  outcome?: string;
  createdAt: number;
};

export type ContributorDoc = {
  _id: string;
  name: string;
  phone: string;
  relationship: string;
  status: string;
  attempts: number;
};

export function CallCard({
  call,
  contributor,
  onRetry,
  onApprove,
  busy,
}: {
  call: CallDoc;
  contributor?: ContributorDoc;
  onRetry?: () => void;
  onApprove?: (startMs: number, endMs: number, excerpt: string) => void;
  busy?: boolean;
}) {
  const [expanded, setExpanded] = useState(call.status === 'completed');
  const live = call.status === 'calling' || call.status === 'connected';
  const lastLines = (call.transcript ?? []).slice(-2);
  const recordingSec = call.recordingSeconds ?? call.durationSec ?? 0;
  const consentGiven = call.consentRecording === true;
  const tooShort = consentGiven && recordingSec > 0 && recordingSec < 15;
  const canApprove = call.status === 'completed' && consentGiven && recordingSec >= 15;
  const maxEndSec = Math.floor(recordingSec);
  const [trimStartSec, setTrimStartSec] = useState(0);
  const [trimEndSec, setTrimEndSec] = useState(() => Math.min(45, Math.max(15, Math.floor(recordingSec))));

  useEffect(() => {
    if (call.status === 'completed' && recordingSec >= 15) {
      setTrimStartSec(0);
      setTrimEndSec(Math.min(45, Math.max(15, Math.floor(recordingSec))));
    }
  }, [call._id, call.status, recordingSec]);

  function updateTrimStart(value: number) {
    const maxStart = Math.max(0, Math.floor(recordingSec) - 15);
    const start = Math.max(0, Math.min(value, maxStart));
    setTrimStartSec(start);
    setTrimEndSec((end) => Math.min(Math.max(end, start + 15), Math.min(Math.floor(recordingSec), start + 45)));
  }

  function updateTrimEnd(value: number) {
    const end = Math.max(trimStartSec + 15, Math.min(value, Math.min(Math.floor(recordingSec), trimStartSec + 45)));
    setTrimEndSec(end);
  }

  return (
    <article className="rounded-md border border-paper-line bg-paper p-4 md:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-xl tracking-tight">{contributor?.name ?? 'Contributor'}</h3>
            <StatusPill status={call.status} />
            {live ? <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-vermilion" aria-hidden="true" /> : null}
          </div>
          <p className="mt-0.5 text-sm text-muted">
            {contributor?.relationship ?? ''} · {contributor ? maskPhone(contributor.phone) : ''} · attempt {call.attempt}
          </p>
        </div>
        <Timecode seconds={call.durationSec ?? call.recordingSeconds} />
      </div>

      {live ? (
        <div className="mt-3 space-y-2" aria-live="polite">
          <Waveform active seed={call.createdAt % 100} />
          {lastLines.length ? (
            <div className="space-y-1 text-sm text-ink-soft">
              {lastLines.map((line, i) => (
                <p key={i} className={line.role === 'assistant' ? 'text-muted' : ''}>
                  <span className="font-mono text-[11px] uppercase text-muted">{line.role}: </span>
                  {line.text}
                </p>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">Waiting for the first words…</p>
          )}
        </div>
      ) : null}

      {call.error ? <p className="mt-3 text-sm text-error">{call.error}</p> : null}

      {call.status === 'completed' ? (
        <div className="mt-3 space-y-3">
          {call.recordingUrl ? (
            <audio
              controls
              src={call.recordingUrl}
              aria-label={`Recording for ${contributor?.name ?? 'contributor'}`}
              className="w-full"
              preload="metadata"
            />
          ) : (
            <p className="text-sm text-muted">Recording is not available yet.</p>
          )}
          {!consentGiven ? (
            <p className="text-sm text-muted">
              Recording consent was not given on this call, so it can&apos;t become a clip.
            </p>
          ) : tooShort ? (
            <p className="text-sm text-muted">This call is shorter than 15 seconds, too short to become a clip.</p>
          ) : null}
          {canApprove && onApprove ? (
            <div className="rounded-sm border border-paper-line bg-paper-deep/40 p-3">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="font-mono uppercase tracking-wider text-muted">Clip trim</span>
                <span className="font-mono text-ink-soft">
                  {formatTimecode(trimStartSec)} – {formatTimecode(trimEndSec)} ({trimEndSec - trimStartSec}s)
                </span>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="block text-xs text-muted">
                  Start
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, Math.floor(recordingSec) - 15)}
                    step={1}
                    value={trimStartSec}
                    onChange={(e) => updateTrimStart(Number(e.target.value))}
                    aria-label="Clip start seconds"
                    className="mt-1 w-full accent-vermilion"
                  />
                </label>
                <label className="block text-xs text-muted">
                  End
                  <input
                    type="range"
                    min={Math.min(trimStartSec + 15, maxEndSec)}
                    max={maxEndSec}
                    step={1}
                    value={Math.min(trimEndSec, maxEndSec)}
                    onChange={(e) => updateTrimEnd(Number(e.target.value))}
                    aria-label="Clip end seconds"
                    className="mt-1 w-full accent-vermilion"
                  />
                </label>
              </div>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="rounded-sm border border-paper-line px-3 py-1.5 text-sm hover:bg-paper-deep"
            >
              {expanded ? 'Hide transcript' : 'Read transcript'}
            </button>
            {canApprove && onApprove ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const text = call.transcriptText ?? (call.transcript ?? []).map((t) => t.text).join(' ');
                  onApprove(trimStartSec * 1000, trimEndSec * 1000, text.slice(0, 400));
                }}
                className="rounded-sm bg-vermilion-deep px-3 py-1.5 text-sm text-paper hover:bg-vermilion-press disabled:opacity-50"
              >
                Use this clip
              </button>
            ) : null}
            {onRetry ? (
              <button
                type="button"
                onClick={onRetry}
                disabled={busy}
                className="rounded-sm border border-paper-line px-3 py-1.5 text-sm hover:bg-paper-deep disabled:opacity-50"
              >
                Call again
              </button>
            ) : null}
          </div>
          {expanded ? (
            <div className="max-h-64 space-y-2 overflow-auto rounded-sm bg-paper-deep/60 p-3 text-sm">
              {(call.transcript ?? []).length === 0 ? (
                <p className="text-muted">{call.transcriptText ?? 'No transcript captured.'}</p>
              ) : (
                (call.transcript ?? []).map((line, i) => (
                  <p key={i}>
                    <span className="font-mono text-[11px] uppercase text-muted">{line.role}</span> {line.text}
                  </p>
                ))
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {(call.status === 'failed' || call.status === 'no_answer' || call.status === 'voicemail') && onRetry ? (
        <div className="mt-3">
          <button
            type="button"
            onClick={onRetry}
            disabled={busy || (contributor?.attempts ?? 0) >= 2}
            className="rounded-sm border border-paper-line px-3 py-1.5 text-sm hover:bg-paper-deep disabled:opacity-50"
          >
            {contributor?.attempts && contributor.attempts >= 2 ? 'No attempts left' : 'Retry call'}
          </button>
        </div>
      ) : null}
    </article>
  );
}
