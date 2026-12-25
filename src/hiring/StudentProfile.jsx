import { useEffect, useState } from 'react';
import { card, field, primary, secondary, useAction } from './common';

const MAX_BYTES = 2 * 1024 * 1024;

/** What an employer gets once the student accepts their interview call. */
export default function StudentProfile({ call, open = false }) {
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [message, setMessage] = useState('');
  const { busy, error, run } = useAction();

  useEffect(() => {
    run(async () => {
      const details = await call('/api/hiring/profile');
      setSaved(details);
      setForm({ name: details.name, phone: details.phone, college: details.college });
    });
  }, [call, run]);

  const change = (work, done) => run(async () => {
    setMessage('');
    setSaved(await work());
    setMessage(done);
  });
  const save = (event) => {
    event.preventDefault();
    change(() => call('/api/hiring/profile', form), 'Details saved.');
  };
  const upload = (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    change(() => {
      if (file.type !== 'application/pdf' || file.size > MAX_BYTES) throw new Error('The resume must be a PDF of at most 2 MB.');
      return call('/api/hiring/profile/resume', file);
    }, 'Resume saved.');
  };

  const input = (name) => ({ value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }), className: field });
  return (
    <details open={open} className={card}>
      <summary className="cursor-pointer font-extrabold">
        My contact details and resume{saved && (!saved.phone || !saved.hasResume) && ' (not complete)'}
      </summary>
      <p className="mt-2 text-sm">Employers see none of this until you accept their interview call.</p>
      {error && <p role="alert" className="text-sm font-bold text-[#D94618]">{error}</p>}
      {message && <p role="status" className="text-sm font-bold text-[#0B7A55]">{message}</p>}
      {form && (
        <form onSubmit={save} className="mt-3 space-y-3 text-sm font-bold">
          <label className="block">Name<input {...input('name')} required minLength={2} maxLength={200} autoComplete="name" /></label>
          <label className="block">Phone<input {...input('phone')} type="tel" maxLength={20} pattern="[0-9+ \(\)\-]*" autoComplete="tel" /></label>
          <label className="block">College (optional)<input {...input('college')} maxLength={200} /></label>
          <p className="font-normal">Email: {saved.email}</p>
          <button type="submit" disabled={busy} className={primary}>Save details</button>
        </form>
      )}
      {saved && (
        <div className="mt-4 space-y-2 text-sm">
          <label className="block font-bold">{saved.hasResume ? 'Replace resume (PDF, up to 2 MB)' : 'Add resume (PDF, up to 2 MB)'}
            <input type="file" accept="application/pdf" disabled={busy} onChange={upload} className="mt-1 block font-normal" />
          </label>
          {saved.hasResume && (
            <button type="button" disabled={busy} className={secondary} onClick={() => change(() => call('/api/hiring/profile/resume', undefined, 'DELETE'), 'Resume deleted.')}>Delete resume</button>
          )}
        </div>
      )}
    </details>
  );
}
