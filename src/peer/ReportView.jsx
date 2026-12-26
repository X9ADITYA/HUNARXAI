import { card } from '../hiring/common';
import { REPORT } from './text';

const COLOR = { covered: 'text-[#0B7A55]', partial: 'text-[#8A5A00]', missed: 'text-[#D94618]' };

export default function ReportView({ report, lang }) {
  const t = REPORT[lang];
  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-[#EBF1FF] p-4 text-sm text-[#1B2559]">{report.aiReviewed ? t.note : t.unreviewed}</p>
      <ul className="grid gap-3 sm:grid-cols-2">
        {report.skills.map((skill) => (
          <li key={skill.id} className={card}>
            <p className="font-bold">{t.skills[skill.id] ?? skill.id}</p>
            {skill.percent === null ? <p className="text-sm">{t.unsure}</p> : (
              <>
                <p className="font-display text-2xl font-extrabold">{skill.percent}%</p>
                <div aria-hidden="true" className="my-1 h-2 overflow-hidden rounded bg-[#DDE5FA]">
                  <div className="h-full bg-[#2554E8]" style={{ width: `${skill.percent}%` }} />
                </div>
              </>
            )}
            {skill.note?.[lang] && <p className="mt-1 text-sm">{skill.note[lang]}</p>}
          </li>
        ))}
      </ul>
      {report.summary?.[lang] && (
        <section className={card}>
          <h3 className="font-extrabold">{t.summary}</h3>
          <p>{report.summary[lang]}</p>
        </section>
      )}
      {report.topics.length > 0 && <h3 className="font-display text-lg font-extrabold">{t.points}</h3>}
      {report.topics.map((topic) => (
        <section key={`${topic.round}-${topic.kind}-${topic.topic}`} className={card}>
          <h4 className="font-extrabold">{topic.title[lang]}</h4>
          <p className="text-sm opacity-70">{t.kinds[topic.kind] ?? topic.kind} · {t.round(topic.round)}</p>
          <ul className="mt-2 space-y-2 text-sm">
            {topic.points.map((point, n) => (
              <li key={n}>
                <b className={COLOR[point.result]}>{t.results[point.result] ?? point.result}</b>: {typeof point.text === 'string' ? point.text : point.text[lang]}
                {point.quote && <blockquote className="border-l-2 border-[#C9D5F5] pl-2 italic">“{point.quote}”</blockquote>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
