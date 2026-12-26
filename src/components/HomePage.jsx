// The student's first page. Everything on it comes from the server.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, card, jobLine, primary, request, secondary, useAction } from '../hiring/common';
import { nextOnHome, skillGroups, testLink } from '../tests/logic';

const go = `${primary} inline-flex items-center`;

export default function HomePage({ session, t, lang }) {
  if (session?.user.type === 'student') {
    return <div className="mx-auto max-w-5xl space-y-6 pb-10"><Mine session={session} t={t} lang={lang} /></div>;
  }
  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-10">
      <section className="space-y-4 py-6">
        <h1 className="font-display text-3xl font-extrabold">{t.heroTitle}</h1>
        <p className="max-w-2xl">{t.heroSubtitle}</p>
        {session && <p className="font-bold">{t.otherAccount}</p>}
        <div className="flex flex-wrap gap-2">
          {session ? <Link to={session.user.type === 'employer' ? '/employer' : '/reviewer'} className={go}>{t.openMyPage}</Link>
            : <Link to="/login" className={go}>{t.signIn}</Link>}
          <Link to="/student/tests" className={`${secondary} inline-flex items-center bg-white`}>{t.seeTests}</Link>
        </div>
      </section>
      <Skills groups={skillGroups([])} t={t} lang={lang} />
    </div>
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
  const heading = <h1 className="font-display text-3xl font-extrabold">{t.hello}, {name || candidateCode}</h1>;
  if (!data) return <>{heading}{error ? <p role="alert" className="font-bold text-[#D94618]">{error}</p> : <p role="status">Loading…</p>}</>;
  const badgeOf = (id) => data.badges.find((badge) => badge.id === id);
  const earned = data.badges.filter((badge) => data.states[badge.id] === 'passed');
  const open = data.jobs.filter((job) => job.open);
  return (
    <>
      {heading}
      <Next step={nextOnHome(data.jobs, data.invites, data.states)} t={t} />
      <section className="space-y-2">
        <h2 className="font-display text-xl font-extrabold">{t.myBadges}</h2>
        {earned.length ? <div className="flex flex-wrap gap-2">{earned.map((badge) => <Badge key={badge.id} badge={badge} />)}</div> : <p>{t.noBadges}</p>}
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-xl font-extrabold">{t.openJobs}</h2>
        {open.length === 0 && <p>{t.noJobs}</p>}
        <ul className="grid gap-3 sm:grid-cols-2">
          {open.slice(0, 4).map((job) => (
            <li key={job.id}>
              <Link to={`/student/jobs?job=${encodeURIComponent(job.id)}`} className={`${card} block h-full space-y-2 hover:border-[#2554E8]`}>
                <b className="block">{job.title} · {job.company}</b>
                <span className="block text-sm">{jobLine(job)}</span>
                <span className="flex flex-wrap gap-1.5">{job.badges.map((id) => <Badge key={id} badge={badgeOf(id)} state={job.states[id]} />)}</span>
                {(job.applied || job.canApply) && <span className="block text-sm font-bold text-[#0B7A55]">{job.applied ? t.applied : t.ready}</span>}
              </Link>
            </li>
          ))}
        </ul>
        {open.length > 0 && <Link to="/student/jobs" className="inline-flex min-h-11 items-center font-bold text-[#2554E8] underline dark:text-[#89AEFF]">{t.allJobs}</Link>}
      </section>
      <Skills groups={skillGroups(data.tests)} t={t} lang={lang} />
    </>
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
    <section className={`${card} flex flex-wrap items-center justify-between gap-3 border-2 !border-[#2554E8]`}>
      <div><h2 className="font-extrabold">{t.nextTitle}</h2><p>{text}</p></div>
      <Link to={to} className={go}>{action}</Link>
    </section>
  );
}

function Skills({ groups, t, lang }) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-xl font-extrabold">{t.testsBySkill}</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {groups.map((group) => (
          <li key={group.id}>
            <Link to={`/student/tests?skill=${group.id}`} className={`${card} block h-full hover:border-[#2554E8]`}>
              <b>{group.title[lang]}</b>
              <span className="block text-sm">{group.about[lang]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
