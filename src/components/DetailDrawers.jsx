import { useState } from 'react';
import { Bookmark, Check, X } from 'lucide-react';
import { CompanyMonogram, SafeImage, SoftwareSymbol } from './BrandMark';

export function OpportunityDrawer({
  opportunity,
  isSaved,
  isApplied,
  onClose,
  onToggleSave,
  onApply,
}) {
  const [note, setNote] = useState('');

  if (!opportunity) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-slate-950/50" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="opp-drawer-title"
        className="relative w-full max-w-xl h-full bg-white dark:bg-[#141E3A] border-l border-[#DDE5FA] dark:border-[#24325B] flex flex-col shadow-2xl"
      >
        <div className="px-6 py-4 border-b border-[#DDE5FA] dark:border-[#24325B] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <CompanyMonogram code={opportunity.companyCode} accent={opportunity.companyAccent} />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#1B2559] dark:text-white truncate">
                {opportunity.company}
              </p>
              <p className="text-xs text-[#5C6994] dark:text-[#96A7DA]">
                {opportunity.kind === 'internship' ? 'Internship' : 'Full-time role'} · {opportunity.posted}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="p-2 rounded-lg text-[#5C6994] hover:bg-[#EEF3FF] dark:text-[#96A7DA] dark:hover:bg-[#1D2B52]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto clean-scroll px-6 py-6 space-y-6">
          <div>
            <h2
              id="opp-drawer-title"
              className="font-display text-2xl font-bold tracking-tight text-[#1B2559] dark:text-white text-balance"
            >
              {opportunity.title}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#475586] dark:text-[#C5D1F5] tabular-nums">
              <span>{opportunity.location}</span>
              <span aria-hidden="true">·</span>
              <span>{opportunity.workMode}</span>
              <span aria-hidden="true">·</span>
              <span>{opportunity.duration ?? opportunity.experience}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-[#1B2559] dark:text-white">
                {opportunity.salary}
              </span>
            </div>
          </div>

          <p className="text-sm text-[#475586] dark:text-[#C5D1F5] leading-relaxed">
            {opportunity.summary}
          </p>

          <div className="space-y-2">
            <h3 className="font-display text-sm font-semibold text-[#1B2559] dark:text-white">
              Responsibilities
            </h3>
            <ul className="space-y-1.5 text-sm text-[#475586] dark:text-[#C5D1F5] list-disc list-inside">
              {opportunity.responsibilities.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <h3 className="font-display text-sm font-semibold text-[#1B2559] dark:text-white">
              Requirements
            </h3>
            <ul className="space-y-1.5 text-sm text-[#475586] dark:text-[#C5D1F5] list-disc list-inside">
              {opportunity.requirements.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <h3 className="font-display text-sm font-semibold text-[#1B2559] dark:text-white">
              Hiring process
            </h3>
            <ol className="space-y-1.5 text-sm text-[#475586] dark:text-[#C5D1F5]">
              {opportunity.hiringSteps.map((step, i) => (
                <li key={step} className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#EEF3FF] dark:bg-[#1A2547] text-xs font-mono font-medium text-[#34406B] dark:text-slate-200 flex items-center justify-center shrink-0">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>

          {!isApplied && (
            <div className="pt-2 border-t border-[#DDE5FA] dark:border-[#24325B] space-y-2">
              <label className="block text-xs font-medium text-[#34406B] dark:text-[#C5D1F5]">
                Optional note to hiring manager
              </label>
              <textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Share a relevant project link or why this team stands out..."
                className="w-full p-3 rounded-lg border border-[#DDE5FA] dark:border-[#2B3D70] bg-[#F4F7FF] dark:bg-[#0D1429] text-sm text-[#1B2559] dark:text-white"
              />
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[#DDE5FA] dark:border-[#24325B] flex items-center gap-3 shrink-0 bg-white dark:bg-[#141E3A]">
          <button
            type="button"
            onClick={() => onToggleSave(opportunity.id)}
            className={`h-10 px-4 rounded-lg border text-sm font-medium inline-flex items-center gap-2 transition-colors ${
              isSaved
                ? 'border-[#2554E8] bg-[#EEF3FF] text-[#2554E8] dark:border-[#89AEFF] dark:bg-[#1A2547] dark:text-[#89AEFF]'
                : 'border-[#DDE5FA] dark:border-[#2B3D70] text-[#34406B] dark:text-slate-200 hover:bg-[#EEF3FF] dark:hover:bg-[#1D2B52]'
            }`}
          >
            <Bookmark className="w-4 h-4" fill={isSaved ? 'currentColor' : 'none'} />
            <span>{isSaved ? 'Saved' : 'Save'}</span>
          </button>

          <button
            type="button"
            disabled={isApplied}
            onClick={() => {
              onApply(opportunity.id, note);
              setNote('');
            }}
            className={`flex-1 h-10 px-5 rounded-lg text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors ${
              isApplied
                ? 'bg-[#E6F9F1] text-[#0A7D56] border border-[#9FE8CC] dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 cursor-default'
                : 'bg-[#2554E8] hover:bg-[#1B3FB8] text-white'
            }`}
          >
            {isApplied ? (
              <>
                <Check className="w-4 h-4" />
                <span>Application submitted</span>
              </>
            ) : (
              <span>Submit application</span>
            )}
          </button>
        </div>
      </aside>
    </div>
  );
}

export function EventDrawer({ event, going, onClose, onToggleRsvp }) {
  if (!event) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-slate-950/50" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-lg h-full bg-white dark:bg-[#141E3A] border-l border-[#DDE5FA] dark:border-[#24325B] flex flex-col shadow-2xl"
      >
        <div className="px-6 py-4 border-b border-[#DDE5FA] dark:border-[#24325B] flex items-center justify-between">
          <span className="text-sm font-semibold text-[#1B2559] dark:text-white">{event.category} details</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close event details"
            className="p-2 rounded-lg text-[#5C6994] hover:bg-[#EEF3FF] dark:text-[#96A7DA] dark:hover:bg-[#1D2B52]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto clean-scroll">
          {event.image && (
            <SafeImage
              src={event.image}
              alt={event.title}
              className="w-full aspect-[16/10] object-cover"
            />
          )}
          <div className="p-6 space-y-5">
            <div>
              <p className="text-xs text-[#2554E8] dark:text-[#89AEFF] font-medium tabular-nums">
                {event.date} · {event.time}
              </p>
              <h2 className="font-display text-2xl font-bold text-[#1B2559] dark:text-white mt-1">
                {event.title}
              </h2>
              <p className="text-xs text-[#5C6994] dark:text-[#96A7DA] mt-1">
                Hosted by {event.host} · {event.format} · {event.location}
              </p>
            </div>

            <p className="text-sm text-[#475586] dark:text-[#C5D1F5] leading-relaxed">
              {event.description}
            </p>

            <div className="space-y-2">
              <h3 className="font-display text-sm font-semibold text-[#1B2559] dark:text-white">
                What to expect
              </h3>
              <ul className="space-y-1.5 text-sm text-[#475586] dark:text-[#C5D1F5] list-disc list-inside">
                {event.highlights.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[#DDE5FA] dark:border-[#24325B] flex items-center justify-between gap-4">
          <span className="text-xs text-[#5C6994] dark:text-[#96A7DA] tabular-nums">
            {event.attendees + (going ? 1 : 0)} registered attendees
          </span>
          <button
            type="button"
            onClick={() => onToggleRsvp(event.id)}
            className={`px-5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              going
                ? 'bg-[#E6F9F1] text-[#0A7D56] border border-[#9FE8CC] dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                : 'bg-[#2554E8] hover:bg-[#1B3FB8] text-white'
            }`}
          >
            {going ? 'Cancel RSVP' : 'Confirm RSVP'}
          </button>
        </div>
      </aside>
    </div>
  );
}

export function OfferDrawer({ offer, onClose, onViewCompanyRoles }) {
  if (!offer) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-slate-950/50" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-lg h-full bg-white dark:bg-[#141E3A] border-l border-[#DDE5FA] dark:border-[#24325B] flex flex-col shadow-2xl"
      >
        <div className="px-6 py-4 border-b border-[#DDE5FA] dark:border-[#24325B] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <CompanyMonogram code={offer.companyCode} accent={offer.companyAccent} size="sm" />
            <span className="text-sm font-semibold text-[#1B2559] dark:text-white">{offer.company}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close offer details"
            className="p-2 rounded-lg text-[#5C6994] hover:bg-[#EEF3FF] dark:text-[#96A7DA] dark:hover:bg-[#1D2B52]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div>
            <p className="text-xs font-medium text-[#5C6994] dark:text-[#96A7DA] tabular-nums">
              {offer.location} · Closes {offer.closingDate}
            </p>
            <h2 className="font-display text-2xl font-bold text-[#1B2559] dark:text-white mt-1">
              {offer.programTitle}
            </h2>
            <p className="text-sm font-mono font-semibold text-[#2554E8] dark:text-[#89AEFF] mt-2 tabular-nums">
              {offer.compensationRange}
            </p>
          </div>
          <p className="text-sm font-medium text-[#1B2559] dark:text-slate-100">
            {offer.headlineOffer}
          </p>
          <p className="text-sm text-[#475586] dark:text-[#C5D1F5] leading-relaxed">
            {offer.description}
          </p>
          <div className="space-y-2">
            <h3 className="font-display text-sm font-semibold text-[#1B2559] dark:text-white">
              Included benefits
            </h3>
            <ul className="space-y-1.5 text-sm text-[#475586] dark:text-[#C5D1F5] list-disc list-inside">
              {offer.perks.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[#DDE5FA] dark:border-[#24325B]">
          <button
            type="button"
            onClick={() => {
              onViewCompanyRoles(offer.company);
              onClose();
            }}
            className="w-full h-10 rounded-lg bg-[#2554E8] hover:bg-[#1B3FB8] text-white text-sm font-medium"
          >
            View {offer.company} openings ({offer.openRoles})
          </button>
        </div>
      </aside>
    </div>
  );
}

export function BriefDrawer({ brief, onClose }) {
  if (!brief) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-slate-950/50" onClick={onClose} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-2xl h-full bg-white dark:bg-[#141E3A] border-l border-[#DDE5FA] dark:border-[#24325B] flex flex-col shadow-2xl"
      >
        <div className="px-6 py-4 border-b border-[#DDE5FA] dark:border-[#24325B] flex items-center justify-between">
          <span className="text-xs font-medium text-[#5C6994] dark:text-[#96A7DA]">
            {brief.category} · {brief.readTime}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close article"
            className="p-2 rounded-lg text-[#5C6994] hover:bg-[#EEF3FF] dark:text-[#96A7DA] dark:hover:bg-[#1D2B52]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <article className="flex-1 overflow-y-auto clean-scroll p-6 sm:p-8 space-y-5">
          {brief.image && (
            <SafeImage
              src={brief.image}
              alt={brief.title}
              className="w-full aspect-[16/9] rounded-xl object-cover"
            />
          )}
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#1B2559] dark:text-white text-balance">
              {brief.title}
            </h2>
            <p className="text-xs text-[#5C6994] dark:text-[#96A7DA] mt-2">
              By {brief.author} · {brief.published}
            </p>
          </div>
          <div className="space-y-4 text-sm text-[#34406B] dark:text-[#C5D1F5] leading-relaxed">
            {brief.body.map((para) => (
              <p key={para}>{para}</p>
            ))}
          </div>
          <div className="pt-4 border-t border-[#DDE5FA] dark:border-[#24325B] space-y-2">
            <h3 className="font-display text-sm font-semibold text-[#1B2559] dark:text-white">
              Key takeaways
            </h3>
            <ul className="space-y-1.5 text-sm text-[#475586] dark:text-[#C5D1F5] list-disc list-inside">
              {brief.keyTakeaways.map((k) => (
                <li key={k}>{k}</li>
              ))}
            </ul>
          </div>
        </article>
      </aside>
    </div>
  );
}

export function AuthModal({ open, defaultEmail, onClose, onSubmit }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState('');

  if (!open) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(email.trim() || defaultEmail, mode === 'signup' ? name.trim() : undefined);
    setPassword('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-950/60" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-md rounded-2xl bg-white dark:bg-[#141E3A] border border-[#DDE5FA] dark:border-[#24325B] shadow-2xl p-6 sm:p-8"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close login modal"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-[#5C6994] hover:bg-[#EEF3FF] dark:text-[#96A7DA] dark:hover:bg-[#1D2B52]"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5 mb-5">
          <SoftwareSymbol className="w-8 h-8" />
          <span className="font-display text-lg font-bold text-[#1B2559] dark:text-white">
            HunarX
          </span>
        </div>

        <h2 className="font-display text-xl font-bold text-[#1B2559] dark:text-white">
          {mode === 'login' ? 'Sign in to your account' : 'Create your candidate profile'}
        </h2>
        <p className="text-xs text-[#5C6994] dark:text-[#96A7DA] mt-1">
          Save opportunities, RSVP to events, and track applications across sessions.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'signup' && (
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#34406B] dark:text-[#C5D1F5]">Full name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Rivera"
                className="w-full h-10 px-3 rounded-lg border border-[#DDE5FA] dark:border-[#2B3D70] bg-[#F4F7FF] dark:bg-[#0D1429] text-sm text-[#1B2559] dark:text-white"
              />
            </label>
          )}
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#34406B] dark:text-[#C5D1F5]">Email address</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#DDE5FA] dark:border-[#2B3D70] bg-[#F4F7FF] dark:bg-[#0D1429] text-sm text-[#1B2559] dark:text-white"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#34406B] dark:text-[#C5D1F5]">Password</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full h-10 px-3 rounded-lg border border-[#DDE5FA] dark:border-[#2B3D70] bg-[#F4F7FF] dark:bg-[#0D1429] text-sm text-[#1B2559] dark:text-white"
            />
          </label>
          <button
            type="submit"
            className="w-full h-10 rounded-lg bg-[#2554E8] hover:bg-[#1B3FB8] text-white text-sm font-medium transition-colors"
          >
            {mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <p className="text-xs text-center text-[#5C6994] dark:text-[#96A7DA] mt-5">
          {mode === 'login' ? 'New to HunarX? ' : 'Already have an account? '}
          <button
            type="button"
            onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}
            className="font-medium text-[#2554E8] dark:text-[#89AEFF] hover:underline"
          >
            {mode === 'login' ? 'Create an account' : 'Sign in instead'}
          </button>
        </p>
      </div>
    </div>
  );
}
