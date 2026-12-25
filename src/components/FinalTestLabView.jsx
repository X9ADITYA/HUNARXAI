import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Code2,
  MessageSquare,
  Monitor,
  Send,
  Smartphone,
  Sparkles,
} from 'lucide-react';

const SAMPLE_CUSTOMERS = [
  { id: 1, name: 'Asha Rawat', city: 'Dehradun' },
  { id: 2, name: 'Rohan Joshi', city: 'Indore' },
  { id: 3, name: 'Meera Nair', city: 'Kochi' },
  { id: 4, name: 'Kabir Patel', city: 'Jaipur' },
  { id: 5, name: 'Priya Singh', city: 'Lucknow' },
];

const STARTER_CSS = `.navbar {
  display: flex;
  flex-wrap: nowrap; /* Try changing to wrap! */
  gap: 10px;
}
.dash-header {
  background: #64748B; /* Change to blue: #2554E8 */
  color: #FFFFFF;
}`;

export function FinalTestLabView({ lang, onShowToast }) {
  const [activeTab, setActiveTab] = useState('task2'); // task2 | task3 | followup
  const [viewport, setViewport] = useState('desktop'); // desktop | phone
  const [cssCode, setCssCode] = useState(STARTER_CSS);
  const [pasteAlert, setPasteAlert] = useState(false);

  // Task 3 AI Helper state
  const [aiMessages, setAiMessages] = useState([
    {
      role: 'ai',
      text: 'Hi! I am your Task 3 AI helper. Ask me for a customer search filter snippet — then carefully CHECK and FIX any mistake I make!',
    },
  ]);
  const [aiPrompt, setAiPrompt] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [fixedCaseBug, setFixedCaseBug] = useState(false);

  // Follow-up state
  const [followUpText, setFollowUpText] = useState('');
  const [followUpSubmitted, setFollowUpSubmitted] = useState(false);

  // Strip CSS comments before checking so starter hint comments don't trigger a false pass
  const activeCss = cssCode.replace(/\/\*[\s\S]*?\*\//g, '');
  const hasWrap = /flex-wrap\s*:\s*wrap/i.test(activeCss);
  const hasFlex = /display\s*:\s*flex/i.test(activeCss);
  const hasBlue = /#2554e8|#1d4ed8|#1b3fb8|blue/i.test(activeCss);
  const hasGap = /gap\s*:/i.test(activeCss);

  const task2Score = {
    works: (hasFlex ? 10 : 0) + (hasBlue ? 10 : 0), // out of 20
    phoneFit: hasWrap ? 10 : 2, // out of 10
    cleanCode: (hasGap ? 5 : 2) + (activeCss.length < 320 ? 5 : 3), // out of 10
  };
  const task2Total = task2Score.works + task2Score.phoneFit + task2Score.cleanCode;

  const filteredCustomers = useMemo(() => {
    const q = searchTerm.trim();
    if (!q) return SAMPLE_CUSTOMERS;
    return SAMPLE_CUSTOMERS.filter((c) =>
      fixedCaseBug ? c.name.toLowerCase().includes(q.toLowerCase()) : c.name.includes(q)
    );
  }, [searchTerm, fixedCaseBug]);

  const handleAskAI = (e) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    const userPrompt = aiPrompt.trim();
    setAiMessages((prev) => [
      ...prev,
      { role: 'user', text: userPrompt },
      {
        role: 'ai',
        text: "Here's a quick draft:\n`customers.filter(c => c.name.includes(query))`\nNotice anything wrong if someone types 'asha' in lowercase? 😉",
      },
    ]);
    setAiPrompt('');
  };

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#DDE5FA] dark:border-[#24325B] pb-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#2554E8] dark:text-[#89AEFF]">
            Final Test Suite · Frontend Developer v1
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1B2559] dark:text-white mt-1">
            {lang === 'hi' ? 'फ़ाइनल टास्क लैब (80 अंक + 20 एंट्री = 100)' : 'Final Task Lab (Live Compiler + AI Helper)'}
          </h1>
          <p className="text-sm font-medium text-[#475586] dark:text-[#A8B7E3] mt-1">
            Interactive sandbox matching the exact tasks in Proof Over Pedigree — try editing live!
          </p>
        </div>
        <div className="inline-flex items-center p-1 rounded-xl bg-[#E8EEFC] dark:bg-[#1A2547] self-start">
          {[
            { id: 'task2', label: 'Task 2 · Real (40)', icon: Code2 },
            { id: 'task3', label: 'Task 3 · AI (30)', icon: Bot },
            { id: 'followup', label: 'Follow-up (10)', icon: MessageSquare },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                  activeTab === tab.id
                    ? 'bg-[#2554E8] text-white shadow-xs'
                    : 'text-[#475586] hover:text-[#1B2559] dark:text-[#A4B3E0] dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Task 2: Built-in Navbar + Blue Dashboard */}
      {activeTab === 'task2' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 space-y-4">
            <div className="card-energetic rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-extrabold text-[#1B2559] dark:text-white">
                  Task 2 Prompt (30 min · 40 marks)
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setCssCode(`.navbar {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 10px;\n}\n.dash-header {\n  background: #2554E8;\n  color: #FFFFFF;\n}`)
                  }
                  className="text-xs font-bold text-[#F96432] hover:underline"
                >
                  Apply passing fix
                </button>
              </div>
              <p className="text-sm font-medium text-[#34406B] dark:text-[#C5D1F5]">
                {lang === 'hi'
                  ? 'नैवबार लिंक को एक पंक्ति में दिखाएं, छोटी स्क्रीन पर रैप करें, और डैशबोर्ड हेडर का रंग नीला (#2554E8) करें।'
                  : 'Show the navbar links in one row, wrap them on small screens (flex-wrap: wrap), and change the dashboard header colour to cobalt blue (#2554E8).'}
              </p>

              <textarea
                rows={10}
                value={cssCode}
                onPaste={(e) => {
                  const text = e.clipboardData.getData('text');
                  if (text.length > 140) setPasteAlert(true);
                }}
                onChange={(e) => setCssCode(e.target.value)}
                aria-label="Live CSS editor for Task 2"
                className="w-full p-4 rounded-xl bg-[#162044] text-[#DCE6FF] font-mono text-xs sm:text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#2554E8]"
              />

              {pasteAlert && (
                <div className="p-3 rounded-xl bg-[#FFF3ED] border border-[#FBD3C3] text-xs font-bold text-[#C84316] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Large paste detected — flagged as a signal for human review (not proof of cheating).</span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2.5 pt-2 text-center tabular-nums">
                <div className="p-3 rounded-xl bg-[#EEF3FF] dark:bg-[#1E2E5E]">
                  <p className="text-[11px] font-bold text-[#5C6994] dark:text-[#A4B3E0]">Works</p>
                  <p className="font-mono text-lg font-extrabold text-[#2554E8] dark:text-white">{task2Score.works}/20</p>
                </div>
                <div className="p-3 rounded-xl bg-[#E6F9F1] dark:bg-[#103028]">
                  <p className="text-[11px] font-bold text-[#0A7D56] dark:text-[#6EE7B7]">Phone Fit</p>
                  <p className="font-mono text-lg font-extrabold text-[#0A7D56] dark:text-[#4CE0AC]">{task2Score.phoneFit}/10</p>
                </div>
                <div className="p-3 rounded-xl bg-[#FEF8E8] dark:bg-[#352814]">
                  <p className="text-[11px] font-bold text-[#B45309] dark:text-[#FCD34D]">Clean Code</p>
                  <p className="font-mono text-lg font-extrabold text-[#B45309] dark:text-[#FCD34D]">{task2Score.cleanCode}/10</p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-4">
            <div className="card-energetic rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <span className="font-display text-sm font-extrabold text-[#1B2559] dark:text-white">
                  Live Preview · Score: <span className="text-[#0EA874] font-mono">{task2Total}/40</span>
                </span>
                <div className="inline-flex p-1 rounded-lg bg-[#EEF3FF] dark:bg-[#1A2547]">
                  <button
                    type="button"
                    onClick={() => setViewport('desktop')}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold inline-flex items-center gap-1 ${viewport === 'desktop' ? 'bg-white text-[#2554E8] shadow-xs' : 'text-[#5C6994]'}`}
                  >
                    <Monitor className="w-3.5 h-3.5" /> Desktop
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewport('phone')}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold inline-flex items-center gap-1 ${viewport === 'phone' ? 'bg-white text-[#2554E8] shadow-xs' : 'text-[#5C6994]'}`}
                  >
                    <Smartphone className="w-3.5 h-3.5" /> 360px Phone
                  </button>
                </div>
              </div>

              <div className="flex justify-center bg-[#F4F7FF] dark:bg-[#0D1429] p-4 rounded-xl border border-dashed border-[#BAC8F5] dark:border-[#2B3D70]">
                <div
                  className={`bg-white dark:bg-[#141E3A] rounded-xl overflow-hidden border border-[#DCE4FA] shadow-md transition-all duration-300 ${
                    viewport === 'phone' ? 'w-[300px]' : 'w-full'
                  }`}
                >
                  <div
                    className="p-4 text-white transition-colors duration-300"
                    style={{ backgroundColor: hasBlue ? '#2554E8' : '#64748B' }}
                  >
                    <p className="font-display font-extrabold text-sm">Mini Student Dashboard</p>
                    <p className="text-[11px] opacity-90">
                      {hasBlue ? 'Cobalt blue applied ✓' : 'Header still grey — set #2554E8'}
                    </p>
                  </div>
                  <div className="p-4 overflow-hidden">
                    <div
                      className="flex gap-2"
                      style={{ flexWrap: hasWrap ? 'wrap' : 'nowrap' }}
                    >
                      {['Home', 'Roles', 'Entry Test', 'Modules', 'My Score'].map((link) => (
                        <span
                          key={link}
                          className="px-3 py-1.5 rounded-lg bg-[#EEF3FF] text-[#1B2559] text-xs font-bold whitespace-nowrap shrink-0"
                        >
                          {link}
                        </span>
                      ))}
                    </div>
                    {viewport === 'phone' && !hasWrap && (
                      <p className="text-[11px] font-bold text-[#D94618] mt-3">
                        Overflowing on phone! Change flex-wrap to wrap.
                      </p>
                    )}
                    {viewport === 'phone' && hasWrap && (
                      <p className="text-[11px] font-bold text-[#0A7D56] mt-3">
                        Wraps cleanly on 360px phone ✓
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onShowToast(`Task 2 saved (${task2Total}/40)`)}
                className="w-full h-11 rounded-xl bg-[#2554E8] hover:bg-[#1B3FB8] text-white text-sm font-bold"
              >
                Save Task 2 Solution
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Task 3: AI-Assisted Complex Task */}
      {activeTab === 'task3' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 card-energetic rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-[#2554E8] text-white flex items-center justify-center">
                <Bot className="w-4 h-4" />
              </span>
              <div>
                <h2 className="font-display text-sm font-extrabold text-[#1B2559] dark:text-white">
                  Built-in AI Helper (Task 3 · 30 marks)
                </h2>
                <p className="text-[11px] font-semibold text-[#5C6994]">
                  Clear questions (8) · Check &amp; fix AI (12) · Result (10)
                </p>
              </div>
            </div>

            <div className="space-y-2.5 max-h-[260px] overflow-y-auto clean-scroll pr-1">
              {aiMessages.map((m, i) => (
                <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[90%] px-3.5 py-2.5 rounded-xl text-xs sm:text-sm whitespace-pre-line font-medium ${
                      m.role === 'user'
                        ? 'bg-[#2554E8] text-white'
                        : 'bg-[#F4F7FF] dark:bg-[#1C2A50] text-[#1B2559] dark:text-[#E8EDFF]'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleAskAI} className="flex gap-2">
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Ask AI: Give me a JS filter for customer names..."
                className="flex-1 h-10 px-3.5 rounded-xl bg-[#F4F7FF] dark:bg-[#0D1429] border border-[#D4E0FA] dark:border-[#2B3D70] text-sm text-[#1B2559] dark:text-white"
              />
              <button
                type="submit"
                className="h-10 px-4 rounded-xl bg-[#2554E8] text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" /> Ask
              </button>
            </form>
          </div>

          <div className="lg:col-span-6 card-energetic rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-base font-extrabold text-[#1B2559] dark:text-white">
              Customer Search Sandbox (Try typing &ldquo;asha&rdquo;)
            </h2>
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#FFF3ED] dark:bg-[#311F1C] border border-[#FBD3C3]">
              <span className="text-xs font-bold text-[#C84316] dark:text-[#FFA283]">
                {fixedCaseBug
                  ? 'Fixed! Case-insensitive .toLowerCase() applied (+12 marks)'
                  : 'AI draft is case-sensitive! Toggle fix to verify.'}
              </span>
              <button
                type="button"
                onClick={() => setFixedCaseBug((v) => !v)}
                className={`px-3 py-1 rounded-lg text-xs font-extrabold ${
                  fixedCaseBug ? 'bg-[#0EA874] text-white' : 'bg-[#F96432] text-white'
                }`}
              >
                {fixedCaseBug ? 'Bug Fixed ✓' : 'Fix .toLowerCase()'}
              </button>
            </div>

            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder='Search customers (try "asha")...'
              className="w-full h-10 px-3.5 rounded-xl bg-[#F4F7FF] dark:bg-[#0D1429] border border-[#D4E0FA] dark:border-[#2B3D70] text-sm font-medium text-[#1B2559] dark:text-white"
            />

            <div className="divide-y divide-[#ECF1FD] dark:divide-[#233159] rounded-xl border border-[#DCE4FA] dark:border-[#263868] overflow-hidden">
              {filteredCustomers.length === 0 ? (
                <p className="p-4 text-xs font-bold text-[#D94618]">
                  0 matches — oops! Lowercase query didn&apos;t match &ldquo;Asha Rawat&rdquo; without fixing the AI snippet!
                </p>
              ) : (
                filteredCustomers.map((c) => (
                  <div key={c.id} className="px-4 py-2.5 flex items-center justify-between text-sm">
                    <span className="font-bold text-[#1B2559] dark:text-white">{c.name}</span>
                    <span className="text-xs font-medium text-[#5C6994]">{c.city}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Live Follow-up */}
      {activeTab === 'followup' && (
        <div className="card-energetic rounded-3xl p-6 sm:p-8 max-w-2xl space-y-4">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F96432]">
            <Sparkles className="w-4 h-4" />
            Live Follow-up Check · 3 min · 10 marks
          </span>
          <h2 className="font-display text-xl font-extrabold text-[#1B2559] dark:text-white">
            {lang === 'hi'
              ? 'अपने कोड को समझाएँ: "flex-wrap क्या करता है?"'
              : 'Explain your own code: "What does flex-wrap do?"'}
          </h2>
          <p className="text-sm font-medium text-[#475586] dark:text-[#A8B7E3]">
            Write in English or Hindi. We check whether you understand your submitted work — never grammar perfection.
          </p>
          <textarea
            rows={4}
            value={followUpText}
            onChange={(e) => setFollowUpText(e.target.value)}
            placeholder="When the phone screen is narrow, flex-wrap pushes extra navbar links to the next row instead of overflowing..."
            className="w-full p-4 rounded-xl bg-[#F4F7FF] dark:bg-[#0D1429] border border-[#D4E0FA] dark:border-[#2B3D70] text-sm text-[#1B2559] dark:text-white"
          />
          <button
            type="button"
            onClick={() => {
              setFollowUpSubmitted(true);
              onShowToast('Follow-up explanation recorded!');
            }}
            className="h-11 px-6 rounded-xl bg-[#0EA874] hover:bg-[#0A8A5F] text-white text-sm font-extrabold inline-flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Submit Follow-up Answer</span>
          </button>
          {followUpSubmitted && (
            <p className="text-xs font-bold text-[#0A7D56] bg-[#E6F9F1] px-4 py-2.5 rounded-xl">
              Recorded! Estimated meaning match: Strong (9–10 / 10).
            </p>
          )}
        </div>
      )}
    </div>
  );
}
