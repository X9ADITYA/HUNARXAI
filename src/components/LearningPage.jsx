import { useState } from 'react';
import { card } from '../hiring/common';
import { NOTES } from '../data/learning';
import FilterChips from './FilterChips';

export default function LearningPage({ lang }) {
  const [skill, setSkill] = useState('');
  const skills = [...new Set(NOTES.map((note) => note.skill))];
  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-10">
      <h1 className="font-display text-2xl font-extrabold">{lang === 'hi' ? 'मुफ़्त सीखें' : 'Learn Free'}</h1>
      <p>{lang === 'hi' ? 'छोटे नोट्स, टेस्ट से पहले पढ़ने के लिए। इनसे स्कोर नहीं बदलता।' : 'Short notes to read before a test. They do not change your score.'}</p>
      <FilterChips label="Skill" options={skills.map((name) => [name, name])} value={skill} onChange={setSkill} />
      <ul className="grid gap-3 md:grid-cols-2">
        {NOTES.filter((note) => !skill || note.skill === skill).map((note) => (
          <li key={note.id} className={`${card} flex flex-col gap-2`}>
            <p className="text-xs font-bold text-[#2554E8]">{note.skill}</p>
            <h2 className="font-extrabold">{note.title}</h2>
            <ul className="flex-1 list-disc space-y-1 pl-5 text-sm">
              {note.content.map((line) => (
                <li key={line}>{line.split('`').map((part, n) => (n % 2 ? <code key={n} className="rounded bg-[#EEF2FF] px-1 font-mono text-[13px]">{part}</code> : part))}</li>
              ))}
            </ul>
            <a href={note.link} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm font-bold text-[#2554E8] underline">Read more</a>
          </li>
        ))}
      </ul>
    </div>
  );
}
