// The challenge both students look at, with both mouse pointers and highlights on it.
import { useRef } from 'react';
import { MousePointer2 } from 'lucide-react';
import { pieces } from './board';

const LINE = 1.6; // em
const COLOR = ['#FFD54A', '#6EE7B7']; // slot 0 teaches, slot 1 asks

export default function SharedBoard({ card, lang, marks = [], pointers = [], onMove, onAway, onMark }) {
  const code = useRef(null);
  const letter = useRef(null);

  const place = (area) => onMove && ((event) => {
    const box = event.currentTarget.getBoundingClientRect();
    const [x, y] = [event.clientX - box.left, event.clientY - box.top];
    if (area) return onMove(1, x / box.width, y / box.height);
    const { width, height } = letter.current.getBoundingClientRect();
    return onMove(0, x / width, y / height);
  });

  // What is selected with the mouse in the code becomes a highlight.
  const mark = () => {
    const selection = window.getSelection();
    if (!selection?.rangeCount || selection.isCollapsed || !code.current) return;
    const range = selection.getRangeAt(0);
    if (!code.current.contains(range.commonAncestorContainer)) return;
    const before = document.createRange();
    before.selectNodeContents(code.current);
    before.setEnd(range.startContainer, range.startOffset);
    const start = before.toString().length;
    onMark(start, start + range.toString().length);
    selection.removeAllRanges();
  };

  const shown = (area) => pointers.filter((p) => p.area === area).map((p) => (
    <span key={p.slot} aria-hidden="true" className="pointer-events-none absolute z-10 flex items-start"
      style={area ? { left: `${p.x * 100}%`, top: `${p.y * 100}%` } : { left: `${p.x}ch`, top: `${p.y * LINE}em` }}>
      <MousePointer2 className="h-5 w-5 shrink-0" fill={COLOR[p.slot]} stroke="#1B2559" />
      {p.name && <b className="mt-3 whitespace-nowrap rounded px-1.5 text-xs text-[#1B2559]" style={{ background: COLOR[p.slot] }}>{p.name}</b>}
    </span>
  ));

  return (
    <div className="space-y-2" onMouseLeave={onAway}>
      <div className="relative" onMouseMove={place(1)}>
        <p className="text-sm font-bold text-[#2554E8]">{card.subject[lang]}</p>
        <h2 className="text-lg font-extrabold">{card.title[lang]}</h2>
        {card.task[lang] && <p className="whitespace-pre-line">{card.task[lang]}</p>}
        {shown(1)}
      </div>
      {card.code && (
        <div tabIndex={0} className="overflow-auto rounded-xl bg-[#0D1429] p-3 font-mono text-sm text-[#E8EDFF]" style={{ lineHeight: LINE, fontVariantLigatures: 'none' }}>
          <pre className="relative m-0 w-max min-w-full pb-6 font-mono selection:bg-[#2554E8]" onMouseMove={place(0)} onMouseUp={onMark && mark}>
            <span ref={letter} aria-hidden="true" className="invisible absolute inline-block" style={{ height: `${LINE}em` }}>0</span>
            <code ref={code}>
              {pieces(card.code, marks.filter((m) => m.area === 0)).map((piece, n) => (
                <span key={n} style={piece.slot === null ? undefined : { background: COLOR[piece.slot], color: '#0D1429' }}>{piece.text}</span>
              ))}
            </code>
            {shown(0)}
          </pre>
        </div>
      )}
    </div>
  );
}
