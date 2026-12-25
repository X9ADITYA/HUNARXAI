import { useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  FileText,
  PlayCircle,
  Sparkles,
  Wifi,
} from 'lucide-react';
import { LEARNING_MODULES } from '../data/platformData';

export function LearningModulesView({ recommendedSkills = [], lang }) {
  const [skillFilter, setSkillFilter] = useState('All');
  const [openModuleId, setOpenModuleId] = useState(LEARNING_MODULES[0].id);

  const skills = ['All', ...Array.from(new Set(LEARNING_MODULES.map((m) => m.skill)))];
  const filtered = LEARNING_MODULES.filter(
    (m) => skillFilter === 'All' || m.skill === skillFilter
  );

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DDE5FA] dark:border-[#24325B] pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0EA874]">
            <Wifi className="w-4 h-4" />
            Data-Light Mode: PDFs &amp; Text Notes First
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1B2559] dark:text-white mt-1">
            {lang === 'hi' ? 'मुफ़्त लर्निंग मॉड्यूल' : 'Free Learning Modules'}
          </h1>
          <p className="text-sm font-medium text-[#475586] dark:text-[#A8B7E3] mt-1">
            100% free and optional — adds 0 marks so everyone is judged purely on task skill.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {skills.map((sk) => (
            <button
              key={sk}
              type="button"
              onClick={() => setSkillFilter(sk)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                skillFilter === sk
                  ? 'bg-[#2554E8] text-white'
                  : 'bg-[#EEF3FF] text-[#34406B] hover:bg-[#DCE7FF] dark:bg-[#1C2A50] dark:text-[#C5D1F5]'
              }`}
            >
              {sk}
            </button>
          ))}
        </div>
      </div>

      {recommendedSkills.length > 0 && (
        <div className="p-4 rounded-2xl bg-[#FFF3ED] dark:bg-[#311F1C] border border-[#FBD3C3] flex flex-wrap items-center gap-2 text-xs font-bold text-[#C84316] dark:text-[#FFA283]">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>Suggested from your last Entry Test:</span>
          {recommendedSkills.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSkillFilter(s)}
              className="px-2.5 py-0.5 rounded-full bg-white text-[#D94618] border border-[#FBD3C3]"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filtered.map((mod) => {
          const isRecommended = recommendedSkills.includes(mod.skill);
          const isVideo = mod.type === 'YouTube Video';
          const isOpen = openModuleId === mod.id;
          return (
            <article
              key={mod.id}
              className={`card-energetic rounded-2xl p-6 flex flex-col gap-4 ${
                isRecommended ? 'ring-2 ring-[#F96432]/40' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isVideo
                        ? 'bg-[#FFF3ED] text-[#F96432]'
                        : 'bg-[#E6F9F1] text-[#0A7D56]'
                    }`}
                  >
                    {isVideo ? <PlayCircle className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                      <span className="text-[#2554E8] dark:text-[#89AEFF]">{mod.skill}</span>
                      <span className="text-[#5C6994]">· {mod.type}</span>
                      <span className="text-[#0EA874]">· {mod.dataSize}</span>
                    </div>
                    <h2 className="font-display text-[17px] font-extrabold text-[#1B2559] dark:text-white mt-1 leading-snug">
                      {mod.title}
                    </h2>
                  </div>
                </div>
              </div>

              <p className="text-sm font-medium text-[#3E4B7C] dark:text-[#B8C6EE] leading-relaxed">
                {mod.summary}
              </p>

              {isOpen && (
                <ul className="space-y-2 p-4 rounded-xl bg-[#F4F7FF] dark:bg-[#0F1832] text-xs font-medium text-[#34406B] dark:text-[#C5D1F5] list-disc list-inside leading-relaxed">
                  {mod.content.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              )}

              <div className="mt-auto pt-3 border-t border-[#ECF1FD] dark:border-[#233159] flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setOpenModuleId(isOpen ? null : mod.id)}
                  className="text-xs font-bold text-[#2554E8] dark:text-[#89AEFF] hover:underline inline-flex items-center gap-1"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{isOpen ? 'Hide notes' : 'Read quick notes'}</span>
                </button>
                <a
                  href={mod.freeLink}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-bold text-[#F96432] hover:underline inline-flex items-center gap-1"
                >
                  <span>Open resource</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
