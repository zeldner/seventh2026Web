import Icon from "./Icon.jsx";

// A small "learn this concept" box, shared by all the demos
function Hint({ title, children }) {
  return (
    <aside className="w-full rounded-xl border border-white/10 bg-slate-900/70 p-4 text-left font-sans text-sm leading-relaxed text-slate-300">
      <strong className="mb-1 block text-cyan-300"><Icon name="info" /> {title}</strong>
      {children}
    </aside>
  );
}

export default Hint;
