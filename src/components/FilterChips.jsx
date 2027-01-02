/** "All" and one button for each `[id, name]`. An empty value means all. */
export default function FilterChips({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {[['', 'All'], ...options].map(([id, name]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
          className={`min-h-11 rounded-xl border border-[#2554E8] px-3 text-sm font-bold ${value === id ? 'bg-[#2554E8] text-white' : 'bg-white text-[#2554E8]'}`}>
          {name}
        </button>
      ))}
    </div>
  );
}
