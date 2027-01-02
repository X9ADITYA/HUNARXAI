import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  BookOpen,
  Briefcase,
  Braces,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Database,
  Layers3,
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, card, jobLine, primary, request, secondary, useAction } from '../hiring/common';
import { nextOnHome, skillGroups, testLink } from '../tests/logic';

const go = `${primary} inline-flex items-center gap-2 transition-colors hover:bg-[#1B3FB8]`;
const SKILL_ICONS = {
  python: Code2,
  sql: Database,
  javascript: Braces,
  datastructures: Layers3,
  teaching: BookOpen,
};

export default function HomePage({ session, t, lang }) {
  if (session?.user.type === 'student') {
    return <Mine session={session} t={t} lang={lang} />;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 pb-10">
      <section className="relative isolate overflow-hidden rounded-[28px] bg-gradient-to-br from-[#17339C] via-[#2554E8] to-[#637DEA] px-5 py-8 text-white shadow-[0_20px_44px_-18px_rgba(37,84,232,0.45)] sm:px-9 sm:py-10">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-20 h-56 w-56 rounded-full border-[28px] border-white/10" />
        <div className="relative max-w-2xl">
          <p className="mb-3 inline-flex items-center gap-2 text-sm font-bold text-[#FDE047]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {t.brandTagline}
          </p>
          <h1 className="font-display text-3xl font-extrabold leading-tight tracking-tight text-balance sm:text-4xl">
            {t.heroTitle}
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#E6EEFF] sm:text-base">
            {t.heroSubtitle}
          </p>
          {session && <p className="mt-3 font-bold">{t.otherAccount}</p>}
          <div className="mt-6 flex flex-wrap gap-3">
            {session ? (
              <Link to={session.user.type === 'employer' ? '/employer' : '/reviewer'} className={go}>
                {t.openMyPage}<ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <Link to="/login" className={go}>
                {t.signIn}<ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
            <Link to="/student/tests" className={`${secondary} inline-flex items-center gap-2 border-white/50 bg-white/10 text-white hover:bg-white/20`}>
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
              {t.seeTests}
            </Link>
          </div>
        </div>
      </section>
      <Skills groups={skillGroups([])} t={t} lang={lang} />
    </div>
  );
}

function StudentHero({ identity, t }) {
  const steps = [
    { label: t.navTests, Icon: ClipboardCheck },
    { label: t.myBadges, Icon: Award },
    { label: t.navJobs, Icon: Briefcase },
  ];

  return (
    <section className="relative isolate overflow-hidden rounded-[28px] bg-gradient-to-br from-[#17339C] via-[#2554E8] to-[#637DEA] px-5 py-7 text-white shadow-[0_20px_44px_-18px_rgba(37,84,232,0.45)] sm:px-9 sm:py-9">
      <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-20 h-56 w-56 rounded-full border-[28px] border-white/10" />
      <div className="relative grid items-center gap-7 lg:grid-cols-[minmax(0,1.3fr)_minmax(220px,0.7fr)]">
        <div>
          <p className="mb-2 inline-flex items-center gap-2 text-sm font-bold text-[#FDE047]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {t.hello}, {identity}
          </p>
          <h1 className="font-display text-3xl font-extrabold leading-tight tracking-tight text-balance sm:text-4xl">
            {t.heroTitle}
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#E6EEFF] sm:text-base">
            {t.heroSubtitle}
          </p>
          <Link to="/student/tests" className={`${go} mt-6 min-h-12 bg-[#F96432] hover:bg-[#D94B1C]`}>
            {t.seeTests}<ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <ol className="hidden rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur-sm sm:block">
          {steps.map(({ label, Icon }, index) => (
            <li key={label} className="flex items-center gap-3 py-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <Icon className="h-4 w-4 text-[#FDE047]" aria-hidden="true" />
              </span>
              <span className="text-sm font-bold">{label}</span>
              {index < steps.length - 1 && (
                <ArrowRight className="ml-auto h-4 w-4 text-white/60" aria-hidden="true" />
              )}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Mine({ session, t, lang }) {
  const [data, setData] = useState(null);
  const { error, run } = useAction();
  useEffect(() => {
    run(async () => {
      const [mine, jobs, invites, { tests }] = await Promise.all(
        ['/api/hiring/badges', '/api/hiring/jobs', '/api/invites', '/api/hiring/tests'].map((path) => request(session.token, path)));
      setData({ ...mine, jobs, invites, tests });
    });
  }, [session, run]);

  const { name, candidateCode } = session.user;
  const identity = name || candidateCode;
  if (!data) {
    return (
      <div className="mx-auto max-w-6xl space-y-5 pb-10">
        <StudentHero identity={identity} t={t} />
        <div className={`${card} flex items-center gap-3`} role={error ? 'alert' : 'status'} aria-busy={!error}>
          <span className="h-2.5 w-2.5 rounded-full bg-[#2554E8]" aria-hidden="true" />
          <span className="font-semibold">{error || 'Loading your home page…'}</span>
        </div>
      </div>
    );
  }

  const badgeOf = (id) => data.badges.find((badge) => badge.id === id);
  const earned = data.badges.filter((badge) => data.states[badge.id] === 'passed');
  const open = data.jobs.filter((job) => job.open);

  return (
    <div className="mx-auto max-w-6xl space-y-7 pb-10">
      <StudentHero identity={identity} t={t} />
      <Next step={nextOnHome(data.jobs, data.invites, data.states)} t={t} />

      <section className="space-y-3" aria-labelledby="badges-heading">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="badges-heading" className="font-display text-xl font-extrabold">{t.myBadges}</h2>
            <p className="mt-1 text-sm text-[#5C6994] dark:text-[#96A7DA]">{t.badgesIntro}</p>
          </div>
          <span className="flex h-11 min-w-11 items-center justify-center rounded-xl bg-[#E6F8F0] px-3 font-display text-lg font-extrabold text-[#0B7A55] dark:bg-[#10392F] dark:text-[#4ADE9F]" aria-label={`${earned.length} badges`}>
            {earned.length}
          </span>
        </div>
        {earned.length ? (
          <div className="card-energetic flex flex-wrap gap-2 rounded-2xl p-4">
            {earned.map((badge) => <Badge key={badge.id} badge={badge} />)}
          </div>
        ) : (
          <Link to="/student/tests" className="card-energetic flex items-center gap-3 rounded-2xl p-4 text-sm font-semibold text-[#475586] transition-colors hover:border-[#2554E8] dark:text-[#B9C5EB]">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF3FF] text-[#2554E8] dark:bg-[#1E2E5E] dark:text-[#92B4FF]">
              <Award className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>{t.noBadges}</span>
            <ArrowUpRight className="ml-auto h-4 w-4 shrink-0 text-[#2554E8]" aria-hidden="true" />
          </Link>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="open-jobs-heading">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#2554E8] dark:text-[#89AEFF]">{t.brandTagline}</p>
            <h2 id="open-jobs-heading" className="mt-1 font-display text-xl font-extrabold">{t.openJobs}</h2>
          </div>
          {open.length > 0 && (
            <Link to="/student/jobs" className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-[#2554E8] hover:underline dark:text-[#89AEFF]">
              {t.allJobs}<ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
        {open.length === 0 ? (
          <div className={`${card} flex items-center gap-3 text-sm`}>
            <Briefcase className="h-5 w-5 text-[#5C6994]" aria-hidden="true" />
            {t.noJobs}
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {open.slice(0, 4).map((job) => (
              <li key={job.id}>
                <Link
                  to={`/student/jobs?job=${encodeURIComponent(job.id)}`}
                  className={`${card} group flex h-full flex-col gap-4 p-5 transition-all hover:-translate-y-0.5 hover:border-[#9DB1F4] hover:shadow-[0_14px_28px_-14px_rgba(37,84,232,0.28)]`}
                >
                  <div className="flex items-start gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EEF3FF] text-[#2554E8] dark:bg-[#1E2E5E] dark:text-[#92B4FF]">
                      <Building2 className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display text-base font-extrabold leading-snug">{job.title}</h3>
                      <p className="mt-1 text-sm font-semibold text-[#5C6994] dark:text-[#96A7DA]">{job.company}</p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-[#5C6994] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#2554E8]" aria-hidden="true" />
                  </div>

                  <p className="text-sm text-[#475586] dark:text-[#B9C5EB]">{jobLine(job)}</p>
                  {job.description && <p className="line-clamp-2 text-sm leading-relaxed text-[#5C6994] dark:text-[#96A7DA]">{job.description}</p>}
                  <div className="flex flex-wrap gap-1.5">
                    {job.badges.map((id) => <Badge key={id} badge={badgeOf(id)} state={job.states[id]} />)}
                  </div>
                  {(job.applied || job.canApply) && (
                    <span className={`mt-auto inline-flex items-center gap-1.5 text-sm font-bold ${job.applied ? 'text-[#0B7A55] dark:text-[#4ADE9F]' : 'text-[#2554E8] dark:text-[#89AEFF]'}`}>
                      {job.applied ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : <ArrowRight className="h-4 w-4" aria-hidden="true" />}
                      {job.applied ? t.applied : t.ready}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Skills groups={skillGroups(data.tests)} t={t} lang={lang} />
    </div>
  );
}

function Next({ step, t }) {
  const name = step.job && `${step.job.title} · ${step.job.company}`;
  const [text, action, to] = {
    call: () => [t.nextCall, t.nextCallGo, '/student/applications'],
    apply: () => [`${t.nextApply} ${name}`, t.nextApplyGo, `/student/jobs?job=${encodeURIComponent(step.job.id)}`],
    take: () => [`${t.nextTake} ${name} (${step.job.toTake.length})`, t.nextTakeGo, testLink(step.job.toTake[0], step.job.id)],
    wait: () => [t.nextWait, t.nextWaitGo, '/student/tests'],
    done: () => [t.nextDone, t.seeTests, '/student/tests'],
    first: () => [t.nextFirst, t.seeTests, '/student/tests'],
  }[step.kind]();

  return (
    <section className="relative overflow-hidden rounded-2xl border border-[#D7E1FA] bg-white p-5 shadow-[0_8px_24px_-18px_rgba(27,37,89,0.35)] dark:border-[#2A3C6E] dark:bg-[#141E3A] sm:flex sm:items-center sm:justify-between sm:gap-5 sm:p-6">
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-[#2554E8] to-[#0EA874]" />
      <div className="flex items-start gap-3 pl-1">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EEF3FF] text-[#2554E8] dark:bg-[#1E2E5E] dark:text-[#92B4FF]">
          <TargetIcon kind={step.kind} />
        </span>
        <div>
          <h2 className="font-display text-lg font-extrabold">{t.nextTitle}</h2>
          <p className="mt-1 text-sm leading-relaxed text-[#475586] dark:text-[#B9C5EB]">{text}</p>
        </div>
      </div>
      <Link to={to} className={`${go} mt-4 w-full justify-center sm:mt-0 sm:w-auto`}>
        {action}<ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </section>
  );
}

function TargetIcon({ kind }) {
  const Icon = kind === 'call' ? Briefcase : kind === 'apply' ? CheckCircle2 : ClipboardCheck;
  return <Icon className="h-5 w-5" aria-hidden="true" />;
}

function Skills({ groups, t, lang }) {
  return (
    <section className="space-y-3" aria-labelledby="skills-heading">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#2554E8] dark:text-[#89AEFF]">{t.seeTests}</p>
        <h2 id="skills-heading" className="mt-1 font-display text-xl font-extrabold">{t.testsBySkill}</h2>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map((group) => {
          const Icon = SKILL_ICONS[group.id] ?? Sparkles;
          return (
            <li key={group.id}>
              <Link
                to={`/student/tests?skill=${group.id}`}
                className="card-energetic group flex h-full items-start gap-3 rounded-2xl p-4 transition-all hover:-translate-y-0.5 hover:border-[#9DB1F4] hover:shadow-[0_14px_28px_-14px_rgba(37,84,232,0.28)]"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EEF3FF] text-[#2554E8] dark:bg-[#1E2E5E] dark:text-[#92B4FF]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display font-extrabold">{group.title[lang]}</span>
                  <span className="mt-1 block text-sm leading-relaxed text-[#5C6994] dark:text-[#96A7DA]">{group.about[lang]}</span>
                </span>
                <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-[#5C6994] transition-colors group-hover:text-[#2554E8]" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
