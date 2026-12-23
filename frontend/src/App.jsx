import { useEffect, useState } from 'react';
import landing from './landing.html?raw';
import footer from './footer.html?raw';
import { api, downloadReport, fmt, Graph } from './lib.jsx';

const route = () => location.hash.replace('#/', '') || 'home';
const card = 'card rounded-2xl p-5 border border-slate-100 bg-white shadow-sm';
const btn = 'bg-primary text-white font-semibold px-5 py-2.5 rounded-xl disabled:opacity-40 cursor-pointer';
const Page = ({ title, children }) => <main className="max-w-6xl mx-auto px-5 py-10"><h1 className="text-2xl font-bold text-navy mb-6">{title}</h1>{children}</main>;
const Stat = ({ label, value }) => <div className={card}><p className="text-xs font-semibold text-slate-400">{label}</p><p className="text-2xl font-extrabold text-navy mt-2">{value}</p></div>;
const Empty = ({ text }) => <div className={card + ' text-center'}><p className="mb-4">{text}</p><a href="#/calculator" className={btn}>Open calculator</a></div>;

const FIELDS = [['company', 'Company name', 'text'], ['role', 'Job role', 'text'], ['stipend', 'Monthly stipend (₹)'],
  ['paymentFrequency', 'Payment frequency'], ['workDays', 'Working days / week'], ['workHours', 'Working hours / day'],
  ['travel', 'Daily travel (₹)'], ['meals', 'Daily meals (₹)'], ['accommodation', 'Monthly accommodation (₹)'], ['misc', 'Monthly internet / misc (₹)']];

function Calculator({ initial, onResult, onError }) {
  const submit = async (e) => {
    e.preventDefault();
    try {
      onResult(await api('calculate', 'POST', Object.fromEntries(new FormData(e.target))));
      location.hash = '#/results';
    } catch (err) { onError(err.message); }
  };
  const box = 'mt-1 w-full border border-slate-200 rounded-xl px-3 py-2.5';
  return <Page title="Internship calculator">
    <form onSubmit={submit} className={card + ' grid sm:grid-cols-2 gap-5'}>
      {FIELDS.map(([name, label, type = 'number']) => <label key={name} className="text-sm font-semibold text-navy">{label}
        {name === 'paymentFrequency'
          ? <select name={name} className={box} defaultValue={initial?.[name]}><option>Monthly</option><option>Bi-weekly</option><option>On completion</option></select>
          : <input name={name} type={type} step="any" required className={box} defaultValue={initial?.[name]} />}
      </label>)}
      <button className={btn + ' sm:col-span-2 justify-self-end'}>Calculate real internship value</button>
    </form>
  </Page>;
}
function Results({ calc: { input, result: r }, onSave, onError }) {
  const [delay, setDelay] = useState(0);
  const [sim, setSim] = useState({ travel: input.travel, meals: input.meals });
  const [simResult, setSimResult] = useState(r);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let stale = false;
    api('calculate', 'POST', { ...input, ...sim }).then((d) => !stale && setSimResult(d.result)).catch((e) => onError(e.message));
    return () => { stale = true; };
  }, [sim]);
  const hints = [
    input.misc < 200 && 'Very low internet/misc cost. Data, printing and software often add ₹300–800 a month.',
    !input.accommodation && 'No accommodation cost. Confirm whether this role requires relocation.',
    !input.travel && 'No travel cost. Check that the commute is actually free.',
    input.paymentFrequency === 'On completion' && 'Paid only on completion. Plan cash flow for the whole internship.',
  ].filter(Boolean);
  const save = async () => { setSaved(true); try { await onSave(input); } catch (e) { setSaved(false); onError(e.message); } };
  return <Page title={`${input.company}: ${input.role}`}>
    <div className="flex gap-3 mb-6"><button className={btn} disabled={saved} onClick={save}>{saved ? 'Saved' : 'Save offer'}</button><a href="#/calculator" className="px-5 py-2.5 border rounded-xl">Edit inputs</a></div>
    <div className="grid sm:grid-cols-4 gap-5"><Stat label="Monthly stipend" value={fmt(input.stipend)} /><Stat label="Monthly expenses" value={fmt(r.monthlyExpenses)} /><Stat label="Estimated remaining" value={fmt(r.remaining)} /><Stat label="Effective hourly" value={fmt(r.hourly) + '/hr'} /></div>
    <div className="grid lg:grid-cols-2 gap-5 mt-5">
      <div className={card}><h2 className="font-semibold text-navy">Expense breakdown</h2>
        <div className="max-w-xs mx-auto"><Graph config={{ type: 'doughnut', data: { labels: ['Travel', 'Meals', 'Accommodation', 'Internet/Misc', 'Remaining'], datasets: [{ data: [r.monthlyTravel, r.monthlyMeals, input.accommodation, input.misc, Math.max(0, r.remaining)], backgroundColor: ['#1769D2', '#60A5FA', '#F59E0B', '#94A3B8', '#16A085'] }] } }} /></div>
        <p className="text-xs">Working hours this month: {Math.round(r.monthlyHours)}</p></div>
      <div className={card}><h2 className="font-semibold text-navy">True Stipend Score: {r.score}/100</h2>
        <progress className="w-full" max="100" value={r.score} />
        <p className="text-xs text-slate-500">50% × (remaining ÷ stipend) + 50% × (hourly ÷ ₹150 benchmark), each capped at 1.</p>
        <h2 className="font-semibold text-navy mt-5">Hidden Cost Detector</h2>
        {(hints.length ? hints : ['No obvious hidden costs in your inputs.']).map((h) => <p key={h} className="text-sm mt-2">{h}</p>)}</div>
      <div className={card}><h2 className="font-semibold text-navy">Payment Delay Planner</h2>
        <label className="text-sm">Delay: {delay} days<input type="range" max="30" value={delay} onChange={(e) => setDelay(+e.target.value)} className="w-full" /></label>
        <p>Cash buffer needed: <b>{fmt(r.monthlyExpenses * delay / 30)}</b></p></div>
      <div className={card}><h2 className="font-semibold text-navy">What-if Simulator</h2>
        {['travel', 'meals'].map((k) => <label key={k} className="block text-sm">Daily {k}: {fmt(sim[k])}<input type="range" max={Math.max(500, input[k])} value={sim[k]} onChange={(e) => setSim({ ...sim, [k]: +e.target.value })} className="w-full" /></label>)}
        <p>Remaining <b>{fmt(simResult.remaining)}</b>, hourly <b>{fmt(simResult.hourly)}</b></p></div>
    </div>
  </Page>;
}
function Dashboard({ offers }) {
  if (!offers.length) {
    return (
      <Page title="Your Internship Overview">
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-12 text-center max-w-lg mx-auto">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-primary flex items-center justify-center mx-auto mb-4 text-2xl font-extrabold">₹</div>
          <h2 className="text-xl font-extrabold text-navy">No internships added yet</h2>
          <p className="text-sm text-slate-500 mt-2 mb-6">Calculate your first offer or turn on Demo Mode in the top bar to explore sample data.</p>
          <a href="#/calculator" className={btn + " inline-block"}>Open Calculator →</a>
        </div>
      </Page>
    );
  }
  const best = offers.reduce((a, b) => (b.calc.remaining > a.calc.remaining ? b : a));
  const avgExp = offers.reduce((s, o) => s + o.calc.monthlyExpenses, 0) / offers.length;
  return (
    <Page title="Your Internship Overview">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 -mt-4 mb-6">
        <p className="text-sm text-slate-500">Comparing {offers.length} saved internship {offers.length === 1 ? "offer" : "offers"}.</p>
        <a href="#/calculator" className={btn + " text-sm text-center"}>+ Add New Offer</a>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm"><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Offers Analysed</p><p className="text-2xl sm:text-3xl font-extrabold text-navy mt-2">{offers.length}</p></div>
        <div className="bg-blue-50/40 rounded-2xl p-5 border border-blue-200/80 shadow-sm"><p className="text-xs font-bold uppercase tracking-wider text-primary">Highest Net Pay</p><p className="text-2xl sm:text-3xl font-extrabold text-primary mt-2">{fmt(best.calc.remaining)}</p><p className="text-xs text-slate-500 mt-1">{best.company}</p></div>
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm"><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Avg. Monthly Cost</p><p className="text-2xl sm:text-3xl font-extrabold text-navy mt-2">{fmt(avgExp)}</p></div>
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm"><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Top Ranked Offer</p><p className="text-2xl sm:text-3xl font-extrabold text-navy mt-2 truncate">{best.company}</p><p className="text-xs text-emerald-600 font-semibold mt-1">Score: {best.calc.score}/100</p></div>
      </div>
      <div className="grid lg:grid-cols-3 gap-6 mt-6">
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm lg:col-span-2">
          <h2 className="font-bold text-navy text-lg mb-4">Net Monthly Take-Home Comparison</h2>
          <Graph config={{ type: "bar", data: { labels: offers.map((o) => o.company), datasets: [{ label: "Estimated Remaining (₹)", data: offers.map((o) => Math.round(o.calc.remaining)), backgroundColor: "#1769D2", borderRadius: 8 }] }, options: { plugins: { legend: { display: false } } } }} />
        </div>
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-navy text-lg">Saved Offers</h2>
            {offers.length >= 2 && <a href="#/compare" className="text-xs font-bold text-primary hover:underline">Compare all →</a>}
          </div>
          <div className="divide-y divide-slate-100">
            {offers.slice(-5).reverse().map((o) => (
              <div key={o.id} className="py-3 flex items-center justify-between gap-2">
                <div><p className="font-bold text-navy text-sm">{o.company}</p><p className="text-xs text-slate-500">{o.role}</p></div>
                <div className="text-right"><p className="font-extrabold text-primary text-sm">{fmt(o.calc.remaining)}</p><p className="text-[11px] text-slate-400">Score: {o.calc.score}/100</p></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Page>
  );
}

function Compare({ offers, onClear }) {
  if (offers.length < 2) return <Page title="Compare offers"><Empty text="Save at least 2 offers to compare." /></Page>;
  const rows = [['Role', (o) => o.role], ['Monthly stipend', (o) => fmt(o.stipend)], ['Monthly expenses', (o) => fmt(o.calc.monthlyExpenses)],
    ['Estimated remaining', (o) => fmt(o.calc.remaining), 'remaining'], ['Hours / month', (o) => Math.round(o.calc.monthlyHours)],
    ['Effective hourly', (o) => fmt(o.calc.hourly) + '/hr', 'hourly'], ['True Stipend Score', (o) => o.calc.score + '/100']];
  const sorted = [...offers].sort((a, b) => b.calc.remaining - a.calc.remaining);
  const best = sorted[0], worst = sorted.at(-1), diff = best.calc.remaining - worst.calc.remaining;
  return <Page title="Compare offers">
    <div className="overflow-x-auto border rounded-2xl"><table className="w-full text-sm text-left">
      <thead className="bg-lightblue"><tr><th className="p-3">Metric</th>{offers.map((o) => <th key={o.id} className="p-3">{o.company}</th>)}</tr></thead>
      <tbody>{rows.map(([label, show, key]) => <tr key={label} className="border-t"><td className="p-3 font-medium">{label}</td>
        {offers.map((o) => <td key={o.id} className={'p-3' + (key && o.calc[key] === Math.max(...offers.map((x) => x.calc[key])) ? ' bg-lightblue font-bold' : '')}>{show(o)}</td>)}</tr>)}</tbody>
    </table></div>
    <p className="mt-5 bg-lightblue rounded-xl p-4">{Math.round(diff) > 0 ? `${best.company} leaves ${fmt(diff)} more after listed costs than ${worst.company}. Also weigh hours, payment timing and relocation.` : 'These offers leave a very similar amount. Look at hourly value and schedule fit.'}</p>
    <button className="mt-5 text-sm text-red-500" onClick={onClear}>Clear all saved offers</button>
  </Page>;
}

export default function App() {
  const [page, setPage] = useState(route);
  const [offers, setOffers] = useState([]);
  const [calc, setCalc] = useState(null);
  const [error, setError] = useState('');
  const [dark, setDark] = useState(() => localStorage.getItem("theme") === "dark");
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);
  const refresh = () => api('offers').then(setOffers).catch((e) => setError(e.message));
  useEffect(() => {
    const change = () => { setPage(route()); setError(''); scrollTo(0, 0); };
    addEventListener('hashchange', change);
    return () => removeEventListener('hashchange', change);
  }, []);
  useEffect(() => { refresh(); }, [page]);
  const act = (path, method, body) => api(path, method, body).then(refresh);
  const run = (p) => p.catch((e) => setError(e.message));
  const demoOn = offers.some((o) => o.is_demo);
  const last = offers.at(-1);
  const current = calc || (last && { input: last, result: last.calc });

  let view;
  if (page === 'dashboard') view = <Dashboard offers={offers} />;
  else if (page === 'calculator') view = <Calculator initial={calc?.input} onResult={setCalc} onError={setError} />;
  else if (page === 'results') view = current ? <Results calc={current} onSave={(o) => act('offers', 'POST', o)} onError={setError} /> : <Page title="Results"><Empty text="Run a calculation first." /></Page>;
  else if (page === 'compare') view = <Compare offers={offers} onClear={() => confirm('Remove all saved offers? This cannot be undone.') && run(act('offers', 'DELETE'))} />;
  else if (page === 'report') view = <Page title="Financial report">{offers.map((o) => <p key={o.id} className="border-b py-2">{o.company}, {o.role}: <b>{fmt(o.calc.remaining)}</b> remaining</p>)}<button className={btn + ' mt-5'} disabled={!offers.length} onClick={() => downloadReport(offers)}>Download PDF report</button></Page>;
  else view = <div dangerouslySetInnerHTML={{ __html: landing }} />;

  return (
    <div className="min-h-screen bg-slate-50/70 text-slate-800 flex flex-col">
      <nav className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-5 py-3.5">
        <div className="max-w-6xl mx-auto flex flex-wrap gap-4 items-center text-sm">
          <a href="#/" className="font-extrabold text-xl text-navy tracking-tight mr-auto flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-primary text-white flex items-center justify-center text-base font-black shadow-sm">₹</span>
            <span>StipendLens</span>
          </a>
          <div className="flex items-center gap-1 sm:gap-2">
            {["dashboard", "calculator", "compare", "report"].map((p) => (
              <a
                key={p}
                href={"#/" + p}
                className={"capitalize px-3.5 py-1.5 rounded-xl font-semibold transition-all " + (page === p ? "bg-blue-50 text-primary shadow-xs" : "text-slate-600 hover:text-navy hover:bg-slate-100/80")}
              >
                {p}
              </a>
            ))}
          </div>
          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none pl-3 border-l border-slate-200">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Demo</span>
            <button
              type="button"
              role="switch"
              aria-checked={demoOn}
              onClick={() => run(act("demo", demoOn ? "DELETE" : "POST"))}
              className={"relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer " + (demoOn ? "bg-primary" : "bg-slate-200")}
            >
              <span className={"inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform " + (demoOn ? "translate-x-6" : "translate-x-1")} />
            </button>
          </label>
          <button
            type="button"
            onClick={() => setDark(!dark)}
            aria-label="Toggle theme"
            className="ml-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-navy transition-all cursor-pointer flex items-center gap-1.5"
          >
            <span>{dark ? "☀️ Light" : "🌙 Dark"}</span>
          </button>
        </div>
      </nav>
      {error && <div role="alert" className="bg-rose-50 border-b border-rose-200 text-rose-700 px-5 py-3 text-sm font-medium text-center">{error}</div>}
      <div className="flex-1">{view}</div>
      <div dangerouslySetInnerHTML={{ __html: footer }} />
    </div>
  );
}
