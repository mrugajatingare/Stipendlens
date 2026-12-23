import { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import { jsPDF } from 'jspdf';

export const fmt = (n) => '₹' + Math.round(n).toLocaleString('en-IN');

export async function api(path, method = 'GET', body) {
  const res = await fetch('/api/' + path, { method, headers: body && { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || 'Cannot reach the server. Check that python app.py is running.');
  return data;
}

export function Graph({ config }) {
  const ref = useRef();
  useEffect(() => {
    const chart = new Chart(ref.current, config);
    return () => chart.destroy();
  }, [JSON.stringify(config)]);
  return <canvas ref={ref} />;
}

export function downloadReport(offers) {
  const doc = new jsPDF();
  const rs = (n) => 'Rs. ' + Math.round(n).toLocaleString('en-IN'); // built-in PDF fonts have no ₹ glyph
  let y = 20;
  const line = (text, size = 10, gap = 6) => {
    doc.setFontSize(size);
    const rows = doc.splitTextToSize(text, 180);
    if (y + rows.length * gap > 285) { doc.addPage(); y = 20; }
    doc.text(rows, 14, y);
    y += rows.length * gap;
  };
  line('StipendLens: Financial Report', 18, 10);
  line('All figures are estimates.', 10, 10);
  offers.forEach(({ calc: c, ...o }, i) => {
    line(`${i + 1}. ${o.company}, ${o.role}`, 13, 7);
    line(`Monthly stipend: ${rs(o.stipend)}`);
    line(`Travel ${rs(c.monthlyTravel)}, meals ${rs(c.monthlyMeals)}, accommodation ${rs(o.accommodation)}, internet/misc ${rs(o.misc)}`);
    line(`Total expenses: ${rs(c.monthlyExpenses)}. Remaining: ${rs(c.remaining)}`);
    line(`Hours/month: ${Math.round(c.monthlyHours)}. Hourly: ${rs(c.hourly)}. True Stipend Score: ${c.score}/100`, 10, 10);
  });
  if (offers.length > 1) {
    const best = offers.reduce((a, b) => (b.calc.remaining > a.calc.remaining ? b : a));
    line(`Observation: ${best.company} leaves the highest estimated remaining amount.`, 11);
  }
  doc.save('StipendLens-Financial-Report.pdf');
}
