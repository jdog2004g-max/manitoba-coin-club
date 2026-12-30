import { useMemo, useState } from 'react';
import { Calculator, RotateCcw, ShieldCheck } from 'lucide-react';

interface SilverCoinSpec {
  id: string;
  label: string;
  years: string;
  purity: string;
  aswOz: number;
}

const CANADIAN_SILVER_SPECS: readonly SilverCoinSpec[] = [
  { id: '5c-sterling', label: '5¢ Silver (Fish Scale)', years: '1858–1919', purity: '92.5% Sterling', aswOz: 0.0346 },
  { id: '10c-sterling', label: '10¢ Dime (Sterling)', years: '1858–1919', purity: '92.5% Sterling', aswOz: 0.0691 },
  { id: '25c-sterling', label: '25¢ Quarter (Sterling)', years: '1870–1919', purity: '92.5% Sterling', aswOz: 0.1731 },
  { id: '50c-sterling', label: '50¢ Half Dollar (Sterling)', years: '1870–1919', purity: '92.5% Sterling', aswOz: 0.3462 },
  { id: '10c-80', label: '10¢ Dime', years: '1920–1966', purity: '80% Silver', aswOz: 0.0600 },
  { id: '25c-80', label: '25¢ Quarter', years: '1920–1966', purity: '80% Silver', aswOz: 0.1500 },
  { id: '50c-80', label: '50¢ Half Dollar', years: '1920–1967', purity: '80% Silver', aswOz: 0.3000 },
  { id: '1d-80', label: '$1 Voyageur / Commem.', years: '1935–1967', purity: '80% Silver', aswOz: 0.6000 },
  { id: '10c-50', label: '10¢ Dime (non-magnetic)', years: '1967–1968', purity: '50% Silver', aswOz: 0.0375 },
  { id: '25c-50', label: '25¢ Quarter (non-magnetic)', years: '1967–1968', purity: '50% Silver', aswOz: 0.0938 },
  { id: 'maple-1oz', label: 'Silver Maple Leaf ($5)', years: '1988–Present', purity: '99.99% Fine', aswOz: 1.0000 },
] as const;

const GRADING_SCALE = [
  { code: 'AG-3', name: 'About Good', detail: 'Very heavily worn; outline and date mostly visible, rims worn into lettering.' },
  { code: 'G-4', name: 'Good', detail: 'Heavily circulated; main design silhouette and legends readable, little interior detail.' },
  { code: 'VG-8', name: 'Very Good', detail: 'Design worn smooth with a few major inner features beginning to show.' },
  { code: 'F-12', name: 'Fine', detail: 'Moderate, even wear; major details clear and recessed lines visible.' },
  { code: 'VF-20 / 30', name: 'Very Fine', detail: 'Light wear on high points only; most lettering, hairlines, and wreath detail crisp.' },
  { code: 'EF-40 / 45', name: 'Extremely Fine', detail: 'Very slight wear on highest spots; traces of original mint lustre remain.' },
  { code: 'AU-50 / 58', name: 'About Uncirculated', detail: 'Trace friction on highest points; retains half or more of original mint lustre.' },
  { code: 'MS-60 to 65+', name: 'Mint State (Uncirculated)', detail: 'No wear from circulation; grade reflects eye appeal, strike sharpness, and contact marks.' },
  { code: 'PR / PF-60 to 70', name: 'Proof / Specimen', detail: 'Specially struck collector coins with mirror fields and frosted or satin relief.' },
] as const;

const MINTMARKS = [
  { mark: 'No Mark', mint: 'Ottawa Mint / Royal Canadian Mint', notes: 'Standard for most Canadian circulation coins struck in Ottawa (1908–present).' },
  { mark: 'H', mint: 'Heaton Mint (Birmingham, UK)', notes: 'Used on many pre-1908 Canadian coins struck in England.' },
  { mark: 'C', mint: 'Ottawa Branch of Royal Mint', notes: 'Found on Canadian sovereigns struck in Ottawa (1908–1919).' },
  { mark: 'W', mint: 'Winnipeg Mint (RCM)', notes: 'Indicates collector sets or special issues struck right here in Winnipeg.' },
  { mark: 'P', mint: 'Plated Steel Composition', notes: 'Introduced on select Canadian coins (2000–2006) to denote multi-ply plated steel.' },
  { mark: 'RCM Logo', mint: 'Royal Canadian Mint Privy Mark', notes: 'Replaced the "P" mark on modern circulation issues starting in 2006.' },
] as const;

type ToolTab = 'calculator' | 'reference';

export default function CollectorTools() {
  const [activeTab, setActiveTab] = useState<ToolTab>('calculator');
  const [spotPriceCad, setSpotPriceCad] = useState<string>('45');
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  const parsedSpot = useMemo(() => {
    const n = Number.parseFloat(spotPriceCad);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }, [spotPriceCad]);

  const totals = useMemo(() => {
    let coins = 0;
    let totalOz = 0;
    for (const spec of CANADIAN_SILVER_SPECS) {
      const qty = quantities[spec.id] ?? 0;
      if (qty > 0) {
        coins += qty;
        totalOz += qty * spec.aswOz;
      }
    }
    const grams = totalOz * 31.1034768;
    const meltValueCad = totalOz * parsedSpot;
    return { coins, totalOz, grams, meltValueCad };
  }, [quantities, parsedSpot]);

  function setQty(id: string, value: number) {
    const clamped = Math.max(0, Math.min(99999, Math.floor(value || 0)));
    setQuantities((prev) => ({ ...prev, [id]: clamped }));
  }

  function resetAll() {
    setQuantities({});
  }

  return (
    <section id="collector-tools" aria-labelledby="tools-heading" className="scroll-mt-24 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-bronze-800">
            Interactive Collector Utilities
          </p>
          <h2 id="tools-heading" className="font-serif text-2xl sm:text-3xl font-bold text-navy-900 mt-1">
            Canadian Coin Reference Tools
          </h2>
          <p className="mt-1 text-ink-700">
            Estimate silver melt content for pre-1968 Canadian coins or quickly check standard
            Sheldon grading terms and Canadian mintmarks.
          </p>
        </div>

        <div role="tablist" aria-label="Collector reference tools" className="flex flex-wrap gap-2">
          <button
            type="button"
            role="tab"
            id="tool-tab-calc"
            aria-selected={activeTab === 'calculator'}
            aria-controls="tool-panel-calc"
            onClick={() => setActiveTab('calculator')}
            className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-md text-sm font-bold border cursor-pointer ${
              activeTab === 'calculator'
                ? 'bg-navy-900 text-white border-navy-900'
                : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
            }`}
          >
            <Calculator className="w-4 h-4" aria-hidden="true" />
            Silver Melt Calculator
          </button>
          <button
            type="button"
            role="tab"
            id="tool-tab-ref"
            aria-selected={activeTab === 'reference'}
            aria-controls="tool-panel-ref"
            onClick={() => setActiveTab('reference')}
            className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-md text-sm font-bold border cursor-pointer ${
              activeTab === 'reference'
                ? 'bg-navy-900 text-white border-navy-900'
                : 'bg-white text-navy-900 border-parchment-300 hover:bg-parchment-100'
            }`}
          >
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            Grading &amp; Mintmarks
          </button>
        </div>
      </div>

      {/* Tab 1: Silver Melt Calculator */}
      {activeTab === 'calculator' && (
        <div
          role="tabpanel"
          id="tool-panel-calc"
          aria-labelledby="tool-tab-calc"
          className="archival-card p-6 space-y-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-4 bg-parchment-50 border border-parchment-200 rounded-md p-4">
            <div className="space-y-1">
              <label htmlFor="spot-price-cad" className="block text-sm font-bold text-navy-900">
                Silver Spot Price (CAD per troy oz — enter today’s price)
              </label>
              <div className="flex items-center gap-2">
                <span className="font-bold text-navy-900">$</span>
                <input
                  id="spot-price-cad"
                  type="number"
                  min={0}
                  step="0.01"
                  value={spotPriceCad}
                  onChange={(e) => setSpotPriceCad(e.target.value)}
                  className="w-36 tabular-nums"
                />
                <span className="text-xs text-ink-600">
                  Manual input (not a live market feed)
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={resetAll}
              disabled={totals.coins === 0}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-md border border-parchment-300 bg-white text-xs font-bold text-navy-900 hover:bg-parchment-100 disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset Counts
            </button>
          </div>

          {/* Summary Bar */}
          <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-navy-900 text-white rounded-md p-4 text-center">
              <dt className="text-xs uppercase tracking-wider text-gold-300 font-semibold">Total Coins</dt>
              <dd className="font-serif text-2xl sm:text-3xl font-bold tabular-nums mt-1">
                {totals.coins}
              </dd>
            </div>
            <div className="bg-navy-900 text-white rounded-md p-4 text-center">
              <dt className="text-xs uppercase tracking-wider text-gold-300 font-semibold">Actual Silver (oz)</dt>
              <dd className="font-serif text-2xl sm:text-3xl font-bold tabular-nums mt-1">
                {totals.totalOz.toFixed(4)}
              </dd>
            </div>
            <div className="bg-parchment-100 border border-parchment-200 rounded-md p-4 text-center">
              <dt className="text-xs uppercase tracking-wider text-bronze-800 font-semibold">Actual Silver (g)</dt>
              <dd className="font-serif text-2xl sm:text-3xl font-bold text-navy-900 tabular-nums mt-1">
                {totals.grams.toFixed(2)}
              </dd>
            </div>
            <div className="bg-mint-100 border border-mint-700/30 rounded-md p-4 text-center">
              <dt className="text-xs uppercase tracking-wider text-mint-700 font-semibold">Est. Melt Value (CAD)</dt>
              <dd className="font-serif text-2xl sm:text-3xl font-bold text-mint-700 tabular-nums mt-1">
                ${totals.meltValueCad.toFixed(2)}
              </dd>
            </div>
          </dl>

          {/* Denomination Rows */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-parchment-200 text-xs uppercase tracking-wider text-ink-600">
                  <th scope="col" className="py-2.5 pr-4">Coin Type</th>
                  <th scope="col" className="py-2.5 pr-4">Years</th>
                  <th scope="col" className="py-2.5 pr-4">Purity</th>
                  <th scope="col" className="py-2.5 pr-4 text-right">ASW (oz)</th>
                  <th scope="col" className="py-2.5 pr-4">Quantity</th>
                  <th scope="col" className="py-2.5 text-right">Subtotal (CAD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-parchment-200">
                {CANADIAN_SILVER_SPECS.map((spec) => {
                  const qty = quantities[spec.id] ?? 0;
                  const sub = qty * spec.aswOz * parsedSpot;
                  return (
                    <tr key={spec.id} className={qty > 0 ? 'bg-gold-100/35' : ''}>
                      <th scope="row" className="py-2.5 pr-4 font-semibold text-navy-900">
                        {spec.label}
                      </th>
                      <td className="py-2.5 pr-4 tabular-nums whitespace-nowrap text-ink-700">
                        {spec.years}
                      </td>
                      <td className="py-2.5 pr-4 whitespace-nowrap text-xs text-ink-600">
                        {spec.purity}
                      </td>
                      <td className="py-2.5 pr-4 text-right tabular-nums text-ink-700">
                        {spec.aswOz.toFixed(4)}
                      </td>
                      <td className="py-2.5 pr-4">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`Decrease quantity for ${spec.label} ${spec.years}`}
                            onClick={() => setQty(spec.id, qty - 1)}
                            className="min-w-[34px] min-h-[34px] rounded border border-parchment-300 bg-white text-navy-900 font-bold hover:bg-parchment-100 cursor-pointer"
                          >
                            −
                          </button>
                          <label htmlFor={`qty-${spec.id}`} className="visually-hidden">
                            Quantity of {spec.label} {spec.years}
                          </label>
                          <input
                            id={`qty-${spec.id}`}
                            type="number"
                            min={0}
                            value={qty}
                            onChange={(e) => setQty(spec.id, Number.parseInt(e.target.value, 10))}
                            className="w-20 min-h-[36px] py-1 px-2 text-center tabular-nums"
                          />
                          <button
                            type="button"
                            aria-label={`Increase quantity for ${spec.label} ${spec.years}`}
                            onClick={() => setQty(spec.id, qty + 1)}
                            className="min-w-[34px] min-h-[34px] rounded border border-parchment-300 bg-white text-navy-900 font-bold hover:bg-parchment-100 cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 text-right tabular-nums font-semibold text-navy-900">
                        ${sub.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-ink-600 bg-parchment-50 border border-parchment-200 rounded p-3.5">
            <strong>Educational Estimate Only:</strong> Melt value reflects approximate precious
            metal content only based on the spot price you enter above. Scarce dates, varieties,
            high-grade coins, and key pieces can be worth significantly more to collectors than
            silver melt value, while dealer buy offers typically differ from spot price.
          </p>
        </div>
      )}

      {/* Tab 2: Grading Scale & Mintmarks */}
      {activeTab === 'reference' && (
        <div
          role="tabpanel"
          id="tool-panel-ref"
          aria-labelledby="tool-tab-ref"
          className="grid gap-6 lg:grid-cols-12 items-start"
        >
          <div className="lg:col-span-7 archival-card p-6 space-y-4">
            <h3 className="font-serif text-xl font-bold text-navy-900">
              Canadian Coin Grading Scale (Sheldon 1–70 Summary)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-parchment-200 text-xs uppercase tracking-wider text-ink-600">
                    <th scope="col" className="py-2 pr-3">Grade</th>
                    <th scope="col" className="py-2 pr-3">Term</th>
                    <th scope="col" className="py-2">Typical Appearance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-parchment-200">
                  {GRADING_SCALE.map((g) => (
                    <tr key={g.code}>
                      <th scope="row" className="py-2.5 pr-3 font-mono font-bold text-navy-900 whitespace-nowrap">
                        {g.code}
                      </th>
                      <td className="py-2.5 pr-3 font-semibold text-bronze-800 whitespace-nowrap">
                        {g.name}
                      </td>
                      <td className="py-2.5 text-ink-700 leading-relaxed">{g.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-5 archival-card p-6 space-y-4">
            <h3 className="font-serif text-xl font-bold text-navy-900">
              Common Canadian Mintmarks &amp; Privy Marks
            </h3>
            <ul className="divide-y divide-parchment-200 list-none p-0 m-0 text-sm">
              {MINTMARKS.map((m) => (
                <li key={m.mark} className="py-3 first:pt-0 last:pb-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-block font-mono text-xs font-bold bg-navy-900 text-gold-300 px-2 py-0.5 rounded">
                      {m.mark}
                    </span>
                    <strong className="text-navy-900">{m.mint}</strong>
                  </div>
                  <p className="text-xs text-ink-700 leading-relaxed">{m.notes}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
