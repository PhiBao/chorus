import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMutation } from 'convex/react';
import { useAuth } from '@workos-inc/authkit-react';
import { api } from '../../convex/_generated/api';
import { AppShell } from '../components/AppShell';
import { EmptyState } from '../components/States';
import { Toast, useToast } from '../components/PhotoUploader';
import { OCCASIONS, TIMEZONES, WINDOWS, normalizePhoneInput } from '../lib/phone';

type ContributorRow = {
  name: string;
  phone: string;
  relationship: string;
  timezone: string;
  window: string;
};

const EMPTY_ROW = (timezone: string): ContributorRow => ({
  name: '',
  phone: '',
  relationship: '',
  timezone,
  window: 'afternoon',
});

export function NewFilm() {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();
  const { toast, show } = useToast();
  const createFilm = useMutation(api.films.create);
  const generateUploadUrl = useMutation(api.films.generateUploadUrl);
  const addPhoto = useMutation(api.films.addPhoto);
  const addContributor = useMutation(api.contributors.add);

  const [recipientName, setRecipientName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [occasion, setOccasion] = useState('Birthday');
  const [prompt, setPrompt] = useState('a favorite memory of them');
  const [tone, setTone] = useState('warm');
  const [timezone, setTimezone] = useState('America/Los_Angeles');
  const [callWindow, setCallWindow] = useState('afternoon');
  const [photos, setPhotos] = useState<File[]>([]);
  const [contributors, setContributors] = useState<ContributorRow[]>([EMPTY_ROW('America/Los_Angeles')]);
  const [attest, setAttest] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) {
    return (
      <AppShell>
        <main className="mx-auto max-w-xl px-5 py-16">
          <EmptyState
            title="Sign in to start a film"
            action={
              <button
                type="button"
                onClick={() => void signIn()}
                className="rounded-sm bg-vermilion-deep px-4 py-2.5 text-sm font-medium text-paper hover:bg-vermilion-press"
              >
                Sign in
              </button>
            }
          >
            Your films live in your studio.
          </EmptyState>
        </main>
      </AppShell>
    );
  }

  function addRow() {
    if (contributors.length >= 15) return show('A film can have at most 15 contributors', 'error');
    setContributors((rows) => [...rows, EMPTY_ROW(timezone)]);
  }

  function updateRow(index: number, patch: Partial<ContributorRow>) {
    setContributors((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function removeRow(index: number) {
    setContributors((rows) => rows.filter((_, i) => i !== index));
  }

  function onPhotos(files: FileList | null) {
    if (!files) return;
    const next = Array.from(files);
    for (const file of next) {
      if (!file.type.startsWith('image/')) return show('Photos must be image files', 'error');
      if (file.size > 5 * 1024 * 1024) return show('Each photo must be under 5 MB', 'error');
    }
    const merged = [...photos, ...next].slice(0, 8);
    if (photos.length + next.length > 8) show('Only the first 8 photos were kept', 'error');
    setPhotos(merged);
  }

  async function submit() {
    setError(null);
    try {
      if (!recipientName.trim()) throw new Error('Recipient name is required');
      if (!relationship.trim()) throw new Error('Relationship is required');
      if (prompt.trim().length < 3) throw new Error('Tell Chorus what to ask about');
      const rows = contributors.filter((r) => r.name.trim() || r.phone.trim());
      if (rows.length === 0) throw new Error('Add at least one person to call');
      if (!attest) throw new Error('Confirm the consent attestation before adding people');
      const seenPhones = new Set<string>();
      for (const row of rows) {
        if (!row.name.trim()) throw new Error('Each contributor needs a name');
        if (!row.relationship.trim()) throw new Error(`Add a relationship for ${row.name}`);
        const phone = normalizePhoneInput(row.phone);
        if (seenPhones.has(phone)) throw new Error('Each person needs a different phone number');
        seenPhones.add(phone);
      }
      setSaving(true);
      const { filmId } = await createFilm({
        recipientName,
        relationship,
        occasion,
        prompt,
        tone,
        timezone,
        callWindow,
      });
      for (const file of photos) {
        const uploadUrl = await generateUploadUrl({});
        const res = await fetch(uploadUrl, {
          method: 'POST',
          headers: { 'Content-Type': file.type },
          body: file,
        });
        if (!res.ok) throw new Error('Photo upload failed');
        const { storageId } = (await res.json()) as { storageId: string };
        await addPhoto({ filmId, storageId: storageId as never });
      }
      for (const row of rows) {
        await addContributor({
          filmId,
          name: row.name,
          phone: normalizePhoneInput(row.phone),
          relationship: row.relationship,
          timezone: row.timezone,
          window: row.window,
          attestConsent: true,
        });
      }
      navigate(`/studio/film/${filmId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the film');
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <main className="mx-auto grid max-w-6xl gap-10 px-5 py-10 md:grid-cols-12 md:px-8 md:py-14">
        <div className="md:col-span-7">
          <Link to="/studio" className="text-sm text-muted underline decoration-paper-line underline-offset-4 hover:text-ink">
            ← Studio
          </Link>
          <h1 className="mt-4 font-display text-4xl tracking-tight md:text-5xl">Start a film</h1>
          <p className="mt-2 max-w-xl text-[15px] text-ink-soft">
            Three short sections. Nothing is called until you open the film and press start.
          </p>

          <section className="mt-10 space-y-5 border-t border-paper-line pt-8">
            <h2 className="font-mono text-xs uppercase tracking-[0.16em] text-muted">01 · Who is it for</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className="text-sm font-medium">Recipient name</span>
                <input
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className="mt-1.5 w-full rounded-sm border border-paper-line bg-paper px-3 py-2.5 text-[15px] focus:border-vermilion"
                  placeholder="Dad"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium">Your relationship</span>
                <input
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  className="mt-1.5 w-full rounded-sm border border-paper-line bg-paper px-3 py-2.5 text-[15px] focus:border-vermilion"
                  placeholder="daughter"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium">Occasion</span>
                <select
                  value={occasion}
                  onChange={(e) => setOccasion(e.target.value)}
                  className="mt-1.5 w-full rounded-sm border border-paper-line bg-paper px-3 py-2.5 text-[15px] focus:border-vermilion"
                >
                  {OCCASIONS.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-sm font-medium">Tone</span>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="mt-1.5 w-full rounded-sm border border-paper-line bg-paper px-3 py-2.5 text-[15px] focus:border-vermilion"
                >
                  <option value="warm">Warm</option>
                  <option value="funny">Funny</option>
                  <option value="both">Both</option>
                </select>
              </label>
            </div>
            <label className="block">
              <span className="text-sm font-medium">What should Chorus ask for?</span>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={2}
                maxLength={300}
                className="mt-1.5 w-full rounded-sm border border-paper-line bg-paper px-3 py-2.5 text-[15px] focus:border-vermilion"
              />
              <span className="mt-1 block text-xs text-muted">One specific memory works best.</span>
            </label>
          </section>

          <section className="mt-10 space-y-4 border-t border-paper-line pt-8">
            <h2 className="font-mono text-xs uppercase tracking-[0.16em] text-muted">02 · Photos (optional)</h2>
            <div className="flex flex-wrap items-center gap-3">
              <label className="cursor-pointer rounded-sm border border-paper-line px-4 py-2.5 text-sm hover:bg-paper-deep focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-vermilion">
                Choose photos
                <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => onPhotos(e.target.files)} />
              </label>
              <span className="text-xs text-muted">Up to 8 images, each under 5 MB.</span>
            </div>
            {photos.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {photos.map((file, i) => (
                  <li key={i} className="flex items-center gap-2 rounded-sm border border-paper-line bg-paper-deep/60 px-2 py-1 text-xs">
                    <span className="max-w-[140px] truncate">{file.name}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${file.name}`}
                      onClick={() => setPhotos((p) => p.filter((_, idx) => idx !== i))}
                      className="rounded-xs px-1.5 py-0.5 hover:bg-paper-line"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          <section className="mt-10 space-y-4 border-t border-paper-line pt-8">
            <h2 className="font-mono text-xs uppercase tracking-[0.16em] text-muted">03 · People to call</h2>
            <div className="grid gap-3 md:grid-cols-2">
              <label className="block">
                <span className="text-sm font-medium">Default timezone</span>
                <select
                  value={timezone}
                  onChange={(e) => {
                    const next = e.target.value;
                    setTimezone(next);
                    setContributors((rows) => rows.map((row) => ({ ...row, timezone: next })));
                  }}
                  className="mt-1.5 w-full rounded-sm border border-paper-line bg-paper px-3 py-2.5 text-[15px]"
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-sm font-medium">Preferred call window</span>
                <select
                  value={callWindow}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCallWindow(next);
                    setContributors((rows) => rows.map((row) => ({ ...row, window: next })));
                  }}
                  className="mt-1.5 w-full rounded-sm border border-paper-line bg-paper px-3 py-2.5 text-[15px]"
                >
                  {WINDOWS.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="space-y-4">
              {contributors.map((row, i) => (
                <div key={i} className="rounded-md border border-paper-line bg-paper p-4">
                  <div className="flex items-center justify-between">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-muted">Person {i + 1}</p>
                    {contributors.length > 1 ? (
                      <button type="button" onClick={() => removeRow(i)} className="text-xs text-muted underline underline-offset-4 hover:text-error">
                        Remove
                      </button>
                    ) : null}
                  </div>
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    <input
                      aria-label="Name"
                      placeholder="Name"
                      value={row.name}
                      onChange={(e) => updateRow(i, { name: e.target.value })}
                      className="rounded-sm border border-paper-line bg-paper px-3 py-2 text-[15px]"
                    />
                    <input
                      aria-label="Phone number"
                      placeholder="+1 555 123 4567"
                      value={row.phone}
                      onChange={(e) => updateRow(i, { phone: e.target.value })}
                      className="rounded-sm border border-paper-line bg-paper px-3 py-2 text-[15px]"
                    />
                    <input
                      aria-label="Relationship to recipient"
                      placeholder="Relationship (sister, old friend)"
                      value={row.relationship}
                      onChange={(e) => updateRow(i, { relationship: e.target.value })}
                      className="rounded-sm border border-paper-line bg-paper px-3 py-2 text-[15px]"
                    />
                    <select
                      aria-label="Timezone"
                      value={row.timezone}
                      onChange={(e) => updateRow(i, { timezone: e.target.value })}
                      className="rounded-sm border border-paper-line bg-paper px-3 py-2 text-[15px]"
                    >
                      {TIMEZONES.map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Preferred call window"
                      value={row.window}
                      onChange={(e) => updateRow(i, { window: e.target.value })}
                      className="rounded-sm border border-paper-line bg-paper px-3 py-2 text-[15px] md:col-span-2"
                    >
                      {WINDOWS.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
            <button type="button" onClick={addRow} className="rounded-sm border border-paper-line px-4 py-2 text-sm hover:bg-paper-deep">
              Add another person
            </button>
            <label className="flex items-start gap-3 rounded-md border border-paper-line bg-paper-deep/40 p-4 text-sm">
              <input type="checkbox" checked={attest} onChange={(e) => setAttest(e.target.checked)} className="mt-1" />
              <span>
                I know each person I added, they are 18 or older, and they would be glad to hear from me. Chorus will
                say it is an AI helper calling for me and will ask permission before recording.
              </span>
            </label>
          </section>

          {error ? (
            <p role="alert" className="mt-6 rounded-sm border border-error/40 bg-error/5 px-4 py-3 text-sm text-error">
              {error}
            </p>
          ) : null}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={() => void submit()}
              className="rounded-sm bg-vermilion-deep px-5 py-3 text-sm font-medium text-paper hover:bg-vermilion-press disabled:opacity-50"
            >
              {saving ? 'Creating film…' : 'Create film'}
            </button>
            <Link to="/studio" className="text-sm text-muted underline decoration-paper-line underline-offset-4">
              Cancel
            </Link>
          </div>
        </div>

        <aside className="md:col-span-5">
          <div className="sticky top-8 rounded-md border border-paper-line bg-paper-deep/60 p-6">
            <p className="font-mono text-xs uppercase tracking-wider text-muted">Film slip</p>
            <p className="mt-4 font-display text-4xl leading-[1.05] tracking-tight">
              {recipientName.trim() || 'Someone you love'}
            </p>
            <p className="mt-2 text-sm text-ink-soft">
              {occasion} · {relationship.trim() || 'your relationship'}
            </p>
            <div className="mt-6 border-t border-paper-line pt-4 text-sm text-ink-soft">
              <p>
                <span className="font-mono text-[11px] uppercase text-muted">Prompt</span>
                <br />
                {prompt.trim() || '—'}
              </p>
              <p className="mt-4">
                <span className="font-mono text-[11px] uppercase text-muted">People to call</span>
                <br />
                {contributors.filter((c) => c.name.trim()).length || 0}
              </p>
              <p className="mt-4">
                <span className="font-mono text-[11px] uppercase text-muted">Photos</span>
                <br />
                {photos.length}
              </p>
            </div>
          </div>
        </aside>
        {toast ? <Toast message={toast.message} tone={toast.tone} /> : null}
      </main>
    </AppShell>
  );
}

