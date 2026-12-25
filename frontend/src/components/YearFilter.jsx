import { currentReceptionYear } from '../utils/formatters';

export const YearFilter = ({ value, onChange, firstYear = 1900 }) => {
  const year = Number(currentReceptionYear());
  const earliest = Math.min(year, firstYear);
  const years = Array.from({ length: year - earliest + 1 }, (_, index) => year - index);

  return (
    <label className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-700">
      Año de recepción
      <select value={value} onChange={event => onChange(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2">
        {years.map(option => <option key={option} value={option}>{option}</option>)}
        <option value="all">Todo el historial</option>
      </select>
    </label>
  );
};
