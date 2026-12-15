import { currencyOf, currencySymbol } from '../lib/format'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { CalendarDays, CheckCircle2, ChevronLeft, Clock, Filter, Inbox, Sparkles, Table2, BarChart3 } from 'lucide-react'
import clsx from 'clsx'
import { useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Header, PipeIcon } from '../components/Layout'
import { Spinner } from '../components/ui'
import { fieldText, phaseLabel } from '../lib/localize'
import { repo } from '../lib/repo'
import type { Board, CardEvent } from '../lib/types'

const DAY = 86400000
type Preset = '30' | '90' | '365' | 'all'
type Group = 'week' | 'month'
/** basis: 'created' | 'phase:<id>' (first time it entered that phase) | 'field:<id>' (a date field) */
interface Filters { basis: string; period: string; group: Group }

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
const monthStart = (key: string) => { const [y, m] = key.split('-').map(Number); return new Date(y, m - 1, 1) }

export default function Reports() {
  const { pipeId = '' } = useParams()
  const { t, i18n } = useTranslation()
  const board = useQuery({ queryKey: ['board', pipeId], queryFn: () => repo.getBoard(pipeId) })
  const events = useQuery({ queryKey: ['pipe-events', pipeId], queryFn: () => repo.listPipeEvents(pipeId) })
  // filters live in the address, so a report can be bookmarked or shared
  const [params, setParams] = useSearchParams()
  const f: Filters = {
    basis: params.get('basis') || 'created',
    period: params.get('period') || '90',
    group: params.get('group') === 'week' ? 'week' : 'month',
  }
  const setF = (patch: Partial<Filters>) => setParams({ ...f, ...patch } as unknown as Record<string, string>, { replace: true })

  if (board.isLoading || events.isLoading || !board.data) return <div className="grid min-h-screen place-items-center"><Spinner /></div>
  const b = board.data

  return (
    <div className="min-h-screen bg-slate-50">
      <Header
        left={
          <div className="flex min-w-0 items-center gap-2">
            <Link to={`/pipe/${pipeId}`} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label={t('common.back')}>
              <ChevronLeft className="h-5 w-5" />
            </Link>
            <PipeIcon name={b.pipe.icon} color={b.pipe.color} size="sm" />
            <h1 className="truncate text-lg font-semibold">{b.pipe.name}</h1>
            <span className="text-slate-300">/</span>
            <span className="truncate text-slate-600">{t('reports.title')}</span>
          </div>
        }
      />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <ReportBody board={b} events={events.data ?? []} f={f} setF={setF} lang={i18n.language} />
      </main>
    </div>
  )
}

function ReportBody({ board: fullBoard, events: allEvents, f, setF, lang }: {
  board: Board; events: CardEvent[]; f: Filters; setF: (p: Partial<Filters>) => void; lang: string
}) {
  const { t } = useTranslation()
  // A family request counts once (its holder); members ride along
  const board = useMemo(() => ({ ...fullBoard, cards: fullBoard.cards.filter((c) => !c.family_of) }), [fullBoard])
  const finals = useMemo(() => new Set(board.phases.filter((p) => p.is_final).map((p) => p.id)), [board])
  const dateFields = board.fields.filter((x) => x.type === 'date')
  const phasesSorted = [...board.phases].sort((a, b) => a.position - b.position)

  const byCard = useMemo(() => {
    const ids = new Set(board.cards.map((c) => c.id))
    const m = new Map<string, CardEvent[]>()
    for (const e of allEvents) if (ids.has(e.card_id)) (m.get(e.card_id) ?? m.set(e.card_id, []).get(e.card_id)!).push(e)
    for (const list of m.values()) list.sort((a, b) => a.created_at.localeCompare(b.created_at))
    return m
  }, [board, allEvents])

  /* ── the reference date of each card, for the chosen basis ── */
  const refDate = useMemo(() => {
    const out = new Map<string, number>()
    for (const c of board.cards) {
      let ms: number | null = null
      if (f.basis === 'created') ms = new Date(c.created_at).getTime()
      else if (f.basis.startsWith('phase:')) {
        const ph = f.basis.slice(6)
        const evs = byCard.get(c.id) ?? []
        const hit = evs.find((e) => (e.type === 'moved' && String(e.payload.to) === ph) || (e.type === 'created' && String(e.payload.phase_id) === ph))
        if (hit) ms = new Date(hit.created_at).getTime()
        else if (!evs.length && c.phase_id === ph) ms = new Date(c.phase_entered_at).getTime()
      } else if (f.basis.startsWith('field:')) {
        const v = c.values[f.basis.slice(6)]
        if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) { const [y, m, d] = v.slice(0, 10).split('-').map(Number); ms = new Date(y, m - 1, d).getTime() }
      }
      if (ms !== null && !Number.isNaN(ms)) out.set(c.id, ms)
    }
    return out
  }, [board, byCard, f.basis])

  /* ── period → [from, to) ── */
  const now = Date.now()
  const isMonth = f.period.startsWith('m:')
  const [from, to] = isMonth
    ? (() => { const s = monthStart(f.period.slice(2)); return [s.getTime(), new Date(s.getFullYear(), s.getMonth() + 1, 1).getTime()] })()
    : f.period === 'all' ? [-Infinity, Infinity] : [now - Number(f.period) * DAY, now + 1]

  const withDate = board.cards.filter((c) => refDate.has(c.id))
  const S = withDate.filter((c) => { const x = refDate.get(c.id)!; return x >= from && x < to })
  const missing = board.cards.length - withDate.length

  /* ── months offered in the picker: the last 12 + any month that has data ── */
  const months = useMemo(() => {
    const set = new Set<string>()
    const d = new Date(); d.setDate(1)
    for (let i = 0; i < 12; i++) { set.add(monthKey(d)); d.setMonth(d.getMonth() - 1) }
    for (const x of refDate.values()) set.add(monthKey(new Date(x)))
    return [...set].sort().reverse()
  }, [refDate])
  const currentMonth = monthKey(new Date())
  const lastMonth = (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return monthKey(d) })()
  const monthLabel = (k: string) => monthStart(k).toLocaleDateString(lang, { month: 'long', year: 'numeric' })

  const basisLabel = f.basis === 'created' ? t('reports.basisCreated')
    : f.basis.startsWith('phase:') ? t('reports.basisPhaseX', { phase: (() => { const p = board.phases.find((x) => x.id === f.basis.slice(6)); return p ? phaseLabel(p, lang) : '—' })() })
    : (() => { const x = board.fields.find((y) => y.id === f.basis.slice(6)); return x ? fieldText(x, lang).label : '—' })()
  const periodLabel = isMonth ? monthLabel(f.period.slice(2)) + (f.period.slice(2) === currentMonth ? ` (${t('reports.ongoing')})` : '') : t(`reports.p${f.period}`)

  /* ── stats for the cards in the period ── */
  const stats = useMemo(() => {
    const phaseDur = new Map<string, number[]>()
    const toDone: number[] = []
    let completed = 0
    for (const c of S) {
      const moves = (byCard.get(c.id) ?? []).filter((e) => e.type === 'moved')
      let at = new Date(c.created_at).getTime()
      let reachedFinal: number | null = null
      for (const m of moves) {
        const tm = new Date(m.created_at).getTime()
        const fromPh = String(m.payload.from)
        ;(phaseDur.get(fromPh) ?? phaseDur.set(fromPh, []).get(fromPh)!).push(tm - at)
        at = tm
        if (finals.has(String(m.payload.to)) && reachedFinal === null) reachedFinal = tm
      }
      if (finals.has(c.phase_id)) completed++
      if (reachedFinal !== null) toDone.push(reachedFinal - new Date(c.created_at).getTime())
    }
    const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
    return { phaseDur, completed, avgDone: avg(toDone), avg }
  }, [S, byCard, finals]) // eslint-disable-line react-hooks/exhaustive-deps

  const open = S.filter((c) => !finals.has(c.phase_id)).length
  const days = (ms: number | null) => (ms === null ? '—' : new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(ms / DAY))

  /* ── time series: one bar per week or month across the period ── */
  const series = useMemo(() => {
    const dates = S.map((c) => refDate.get(c.id)!)
    let lo = Number.isFinite(from) ? from : Math.min(...dates, now)
    let hi = Number.isFinite(to) ? Math.min(to - 1, Math.max(now, ...dates)) : Math.max(...dates, now)
    if (isMonth) hi = to - 1
    if (!dates.length && !Number.isFinite(from)) { lo = now - 365 * DAY; hi = now }
    const buckets: Array<{ label: string; from: number; to: number; value: number }> = []
    if (f.group === 'month') {
      const d = new Date(lo); d.setDate(1); d.setHours(0, 0, 0, 0)
      while (d.getTime() <= hi && buckets.length < 60) {
        const s0 = d.getTime(); d.setMonth(d.getMonth() + 1)
        buckets.push({ label: `${new Date(s0).toLocaleDateString(lang, { month: 'short' }).replace('.', '')}/${String(new Date(s0).getFullYear()).slice(2)}`, from: s0, to: d.getTime(), value: 0 })
      }
    } else {
      const d = new Date(lo); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
      while (d.getTime() <= hi && buckets.length < 104) {
        const s0 = d.getTime(); d.setDate(d.getDate() + 7)
        buckets.push({ label: new Date(s0).toLocaleDateString(lang, { day: '2-digit', month: '2-digit' }), from: s0, to: d.getTime(), value: 0 })
      }
    }
    for (const x of dates) { const bk = buckets.find((k) => x >= k.from && x < k.to); if (bk) bk.value++ }
    return buckets
  }, [S, refDate, f.group, from, to, isMonth, lang]) // eslint-disable-line react-hooks/exhaustive-deps

  const perPhase = phasesSorted.map((p) => ({ label: phaseLabel(p, lang), value: S.filter((c) => c.phase_id === p.id).length }))
  const phaseTimes = phasesSorted
    .filter((p) => !p.is_final)
    .map((p) => { const a = stats.avg(stats.phaseDur.get(p.id) ?? []); return { label: phaseLabel(p, lang), value: a === null ? 0 : a / DAY, empty: a === null } })

  // breakdown by a choice field, and money by option
  const choiceFields = board.fields.filter((x) => ['radio', 'select', 'checklist'].includes(x.type) && x.options.length)
  const moneyFields = board.fields.filter((x) => x.type === 'currency' || x.type === 'number')
  const [choiceId, setChoiceId] = useState<string>(() => choiceFields.find((x) => x.phase_id !== null)?.id ?? choiceFields[0]?.id ?? '')
  const [moneyId, setMoneyId] = useState<string>(() => moneyFields.find((x) => x.type === 'currency')?.id ?? moneyFields[0]?.id ?? '')
  const choice = board.fields.find((x) => x.id === choiceId)
  const money = board.fields.find((x) => x.id === moneyId)
  const breakdown = choice ? choice.options.map((o) => {
    const matching = S.filter((c) => { const v = c.values[choice.id]; return Array.isArray(v) ? (v as string[]).includes(o) : v === o })
    const byCur: Record<string, number> = {}
    let sum = 0
    if (money) for (const c of matching) {
      const n = Number(c.values[money.id]) || 0
      if (!n) continue
      sum += n
      const cur = money.type === 'currency' ? currencyOf(money, c.values) : ''
      byCur[cur] = (byCur[cur] ?? 0) + n
    }
    return { label: fieldText(choice, lang).option(o), count: matching.length, sum, byCur }
  }) : []
  const moneyFmt = (byCur: Record<string, number>) => {
    const parts = Object.entries(byCur).map(([cur, n]) => cur ? new Intl.NumberFormat(lang, { style: 'currency', currency: cur }).format(n) : new Intl.NumberFormat(lang).format(n))
    return parts.length ? parts.join(' + ') : new Intl.NumberFormat(lang).format(0)
  }
  const sub = `${basisLabel} · ${periodLabel}`

  /* ── money over time: same cards, same buckets, one currency at a time ── */
  const amountOf = (c: (typeof S)[number]) => (money ? Number(c.values[money.id]) || 0 : 0)
  const curOf = (c: (typeof S)[number]) => (money?.type === 'currency' ? currencyOf(money, c.values) : '')
  const totals: Record<string, number> = {}
  for (const c of S) { const n = amountOf(c); if (n) totals[curOf(c)] = (totals[curOf(c)] ?? 0) + n }
  // fixed order and colour per currency, so R$ is always green and € always blue
  const CUR_ORDER = ['BRL', 'EUR', 'USD', '']
  const currencies = Object.keys(totals).sort((a, b) => (CUR_ORDER.indexOf(a) + 9) % 9 - (CUR_ORDER.indexOf(b) + 9) % 9)
  const fmtCur = (n: number, c: string) => (c ? new Intl.NumberFormat(lang, { style: 'currency', currency: c, maximumFractionDigits: 0 }).format(n) : new Intl.NumberFormat(lang).format(n))
  const moneyBars = series.map((bk) => {
    const sums = currencies.map((cu) => {
      let v = 0
      for (const c of S) { const x = refDate.get(c.id)!; if (x >= bk.from && x < bk.to && curOf(c) === cu) v += amountOf(c) }
      return v
    })
    return { label: bk.label, from: bk.from, values: sums, displays: sums.map((v, i) => fmtCur(v, currencies[i])) }
  })
  const sel = 'h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100'

  return (
    <div className="space-y-6">
      {/* ── filters: they drive every block below ── */}
      <section className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-slate-200/60">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.3fr)_auto]">
          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500"><CalendarDays className="h-3.5 w-3.5" /> {t('reports.basis')}</span>
            <select value={f.basis} onChange={(e) => setF({ basis: e.target.value })} className={clsx(sel, 'w-full')}>
              <option value="created">{t('reports.basisCreated')}</option>
              <optgroup label={t('reports.basisPhase')}>
                {phasesSorted.map((p) => <option key={p.id} value={`phase:${p.id}`}>{t('reports.basisPhaseX', { phase: phaseLabel(p, lang) })}</option>)}
              </optgroup>
              {dateFields.length > 0 && (
                <optgroup label={t('reports.basisField')}>
                  {dateFields.map((x) => <option key={x.id} value={`field:${x.id}`}>{fieldText(x, lang).label}</option>)}
                </optgroup>
              )}
            </select>
          </label>
          <div>
            <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500"><Filter className="h-3.5 w-3.5" /> {t('reports.period')}</span>
            <div className="flex flex-wrap gap-2">
              <select value={isMonth ? 'month' : f.period} onChange={(e) => setF({ period: e.target.value === 'month' ? `m:${lastMonth}` : e.target.value })} className={sel}>
                {(['30', '90', '365', 'all'] as Preset[]).map((p) => <option key={p} value={p}>{t(`reports.p${p}`)}</option>)}
                <option value="month">{t('reports.pMonth')}</option>
              </select>
              {isMonth && (
                <select value={f.period.slice(2)} onChange={(e) => setF({ period: `m:${e.target.value}` })} className={clsx(sel, 'min-w-0 flex-1 capitalize')}>
                  {months.map((k) => <option key={k} value={k}>{monthLabel(k)}{k === lastMonth ? ` · ${t('reports.lastMonth')}` : k === currentMonth ? ` · ${t('reports.ongoing')}` : ''}</option>)}
                </select>
              )}
            </div>
          </div>
          <div>
            <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500"><BarChart3 className="h-3.5 w-3.5" /> {t('reports.groupBy')}</span>
            <div className="flex rounded-xl bg-slate-100 p-1">
              {(['week', 'month'] as Group[]).map((g) => (
                <button key={g} onClick={() => setF({ group: g })} aria-pressed={f.group === g}
                  className={clsx('h-8 flex-1 rounded-lg px-4 text-sm font-medium transition', f.group === g ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800')}>
                  {t(`reports.${g}`)}
                </button>
              ))}
            </div>
          </div>
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span>{t('reports.showing', { count: S.length, basis: basisLabel, period: periodLabel })}</span>
          {missing > 0 && <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-amber-700">{t('reports.missing', { count: missing })}</span>}
        </p>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={<Sparkles className="h-4 w-4" />} label={t('reports.inPeriod')} value={String(S.length)} hint={sub} />
        <Kpi icon={<Inbox className="h-4 w-4" />} label={t('reports.stillOpen')} value={String(open)} hint={t('reports.ofThese')} />
        <Kpi icon={<CheckCircle2 className="h-4 w-4" />} label={t('reports.completed')} value={String(stats.completed)} hint={t('reports.ofThese')} />
        <Kpi icon={<Clock className="h-4 w-4" />} label={t('reports.avgToDone')} value={days(stats.avgDone)} unit={t('reports.days')} hint={t('reports.ofThese')} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          title={t(f.group === 'month' ? 'reports.perMonth' : 'reports.perWeek')}
          subtitle={sub}
          rows={series.map((w) => ({ label: f.group === 'month' ? new Date(w.from).toLocaleDateString(lang, { month: 'long', year: 'numeric' }) : w.label, value: w.value, display: String(w.value) }))}
        >
          <VBars rows={series} />
        </ChartCard>
        <ChartCard title={t('reports.perPhase')} subtitle={`${sub} · ${t('reports.currentPhase')}`} rows={perPhase.map((r) => ({ ...r, display: String(r.value) }))}>
          <HBars rows={perPhase.map((r) => ({ ...r, display: String(r.value) }))} />
        </ChartCard>
        <ChartCard title={t('reports.timeInPhase')} subtitle={`${t('reports.timeInPhaseHint')} · ${sub}`} rows={phaseTimes.map((r) => ({ ...r, display: r.empty ? '—' : `${days(r.value * DAY)} ${t('reports.days')}` }))}>
          <HBars rows={phaseTimes.map((r) => ({ ...r, display: r.empty ? '—' : `${days(r.value * DAY)} ${t('reports.days')}` }))} />
        </ChartCard>
        {choice && (
          <ChartCard
            title={t('reports.breakdown')}
            subtitle={sub}
            controls={
              <select value={choiceId} onChange={(e) => setChoiceId(e.target.value)} className="h-8 max-w-[220px] rounded-lg border border-slate-200 bg-white px-2 text-sm">
                {choiceFields.map((x) => <option key={x.id} value={x.id}>{fieldText(x, lang).label}</option>)}
              </select>
            }
            rows={breakdown.map((r) => ({ label: r.label, value: r.count, display: String(r.count) }))}
          >
            <HBars rows={breakdown.map((r) => ({ label: r.label, value: r.count, display: String(r.count) }))} />
          </ChartCard>
        )}
        {money && (
          <ChartCard
            title={t(f.group === 'month' ? 'reports.sumPerMonth' : 'reports.sumPerWeek', { field: fieldText(money, lang).label })}
            subtitle={sub}
            controls={
              <select value={moneyId} onChange={(e) => setMoneyId(e.target.value)} className="h-8 max-w-[160px] rounded-lg border border-slate-200 bg-white px-2 text-sm">
                {moneyFields.map((x) => <option key={x.id} value={x.id}>{fieldText(x, lang).label}</option>)}
              </select>
            }
            rows={[
              ...moneyBars.map((w) => ({ label: f.group === 'month' ? new Date(w.from).toLocaleDateString(lang, { month: 'long', year: 'numeric' }) : w.label, display: w.displays.join(' · ') || '—' })),
              { label: t('reports.total'), display: currencies.map((c) => fmtCur(totals[c], c)).join(' · ') || '—' },
            ]}
          >
            <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('reports.total')}</span>
              {currencies.length === 0
                ? <span className="text-2xl font-bold tabular-nums text-slate-900">0</span>
                : currencies.map((c) => (
                  <span key={c} className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-sm" style={{ background: curColor(c) }} aria-hidden />
                    <span className="text-2xl font-bold tabular-nums text-slate-900">{fmtCur(totals[c], c)}</span>
                  </span>
                ))}
            </div>
            <GroupedBars rows={moneyBars} colors={currencies.map(curColor)} names={currencies.map((c) => (c ? currencySymbol(c, lang) : '#'))} />
          </ChartCard>
        )}
        {choice && money && (
          <ChartCard
            title={t('reports.sumBy', { field: fieldText(money, lang).label })}
            subtitle={`${fieldText(choice, lang).label} · ${sub}`}
            controls={
              <select value={moneyId} onChange={(e) => setMoneyId(e.target.value)} className="h-8 max-w-[220px] rounded-lg border border-slate-200 bg-white px-2 text-sm">
                {moneyFields.map((x) => <option key={x.id} value={x.id}>{fieldText(x, lang).label}</option>)}
              </select>
            }
            rows={breakdown.map((r) => ({ label: r.label, value: r.sum, display: moneyFmt(r.byCur) }))}
          >
            <HBars rows={breakdown.map((r) => ({ label: r.label, value: r.sum, display: moneyFmt(r.byCur) }))} />
          </ChartCard>
        )}
      </div>
    </div>
  )
}

function Kpi({ icon, label, value, unit, hint }: { icon: ReactNode; label: string; value: string; unit?: string; hint: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-slate-200/60">
      <p className="flex items-center gap-1.5 text-sm text-slate-500"><span className="text-brand-600">{icon}</span>{label}</p>
      <p className="mt-2 text-3xl font-bold tabular-nums tracking-tight text-slate-900">{value}{unit && <span className="ml-1 text-base font-medium text-slate-500">{unit}</span>}</p>
      <p className="mt-1 text-xs text-slate-400">{hint}</p>
    </motion.div>
  )
}

function ChartCard({ title, subtitle, controls, rows, children }: {
  title: string; subtitle?: string; controls?: ReactNode; rows: Array<{ label: string; display: string }>; children: ReactNode
}) {
  const { t } = useTranslation()
  const [table, setTable] = useState(false)
  return (
    <section className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-200/60">
      <div className="mb-4 flex flex-wrap items-start gap-2">
        <div className="mr-auto min-w-0">
          <h2 className="font-semibold text-slate-900">{title}</h2>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
        {controls}
        <button
          onClick={() => setTable((x) => !x)}
          className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
          title={table ? t('reports.chart') : t('reports.table')}
          aria-label={table ? t('reports.chart') : t('reports.table')}
        >
          {table ? <BarChart3 className="h-4 w-4" /> : <Table2 className="h-4 w-4" />}
        </button>
      </div>
      {table ? (
        <table className="w-full text-sm">
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="py-1.5 pr-3 text-slate-600">{r.label}</td>
                <td className="py-1.5 text-right font-medium tabular-nums text-slate-900">{r.display}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : children}
    </section>
  )
}

/** Horizontal bars: single series, one hue, value label at the end of each bar. */
function HBars({ rows }: { rows: Array<{ label: string; value: number; display: string }> }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="space-y-2.5">
      {rows.map((r, i) => (
        <li key={i} className="group grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 text-sm" title={`${r.label}: ${r.display}`}>
          <span className="truncate text-slate-600">{r.label}</span>
          <span className="flex items-center gap-2">
            <motion.span
              className="h-5 rounded-r bg-brand-500 transition group-hover:bg-brand-600"
              style={{ minWidth: r.value > 0 ? 4 : 0 }}
              initial={{ width: 0 }}
              animate={{ width: `${(r.value / max) * 85}%` }}
              transition={{ duration: 0.5, delay: i * 0.03 }}
            />
            <span className="shrink-0 font-medium tabular-nums text-slate-700">{r.display}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

const CUR_COLORS: Record<string, string> = { BRL: '#2f8f6f', EUR: '#3b6fd8', USD: '#d08a1e' }
const curColor = (c: string) => CUR_COLORS[c] ?? '#64748b'

/** Side-by-side bars (one per currency) for each period, sharing one axis, with a hover tooltip. */
function GroupedBars({ rows, colors, names }: { rows: Array<{ label: string; values: number[]; displays: string[] }>; colors: string[]; names: string[] }) {
  const { i18n } = useTranslation()
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...rows.flatMap((r) => r.values))
  const ticks = [...new Set([0, Math.round(max / 2), max])]
  const compact = (n: number) => new Intl.NumberFormat(i18n.language, { notation: 'compact', maximumFractionDigits: 1 }).format(n)
  return (
    <div className="relative">
      <div className="flex h-44 items-end gap-2 border-b border-slate-200 pl-6">
        <div className="pointer-events-none absolute left-0 top-0 h-44 w-5 text-[10px] tabular-nums text-slate-400">
          {ticks.map((tk) => <span key={tk} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(tk / max) * 100}%` }}>{compact(tk)}</span>)}
        </div>
        {rows.map((r, i) => (
          <button
            key={i}
            type="button"
            onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
            aria-label={`${r.label}: ${r.displays.join(', ')}`}
            className={clsx('relative flex h-full flex-1 items-end justify-center gap-0.5 rounded-t focus:outline-none', hover === i && 'bg-slate-50')}
          >
            {r.values.map((v, k) => (
              <motion.span
                key={k}
                className="w-full max-w-4 rounded-t"
                style={{ background: colors[k], minHeight: v > 0 ? 3 : 0, opacity: hover === null || hover === i ? 1 : 0.55 }}
                initial={{ height: 0 }}
                animate={{ height: `${(v / max) * 100}%` }}
                transition={{ duration: 0.5, delay: i * 0.03 }}
              />
            ))}
            {hover === i && (
              <span className="absolute -top-2 z-10 -translate-y-full whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-left text-xs text-white shadow-lg">
                <span className="block font-semibold">{r.label}</span>
                {r.displays.map((d, k) => (
                  <span key={k} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: colors[k] }} />{d}</span>
                ))}
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex gap-2 pl-6 text-[10px] text-slate-400">
        {rows.map((r, i) => <span key={i} className="flex flex-1 justify-center overflow-visible whitespace-nowrap">{i % Math.max(1, Math.ceil(rows.length / 8)) === 0 ? r.label : ''}</span>)}
      </div>
      {names.length > 1 && (
        <div className="mt-3 flex justify-center gap-4 text-xs text-slate-600">
          {names.map((n, k) => <span key={k} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: colors[k] }} />{n}</span>)}
        </div>
      )}
    </div>
  )
}

/** Vertical bars for a time series with a hover tooltip. */
function VBars({ rows }: { rows: Array<{ label: string; value: number; display?: string }> }) {
  const { i18n } = useTranslation()
  const compact = (n: number) => new Intl.NumberFormat(i18n.language, { notation: 'compact', maximumFractionDigits: 1 }).format(n)
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...rows.map((r) => r.value))
  const ticks = [...new Set([0, Math.round(max / 2), max])]
  return (
    <div className="relative">
      <div className="flex h-44 items-end gap-1.5 border-b border-slate-200 pl-6">
        <div className="pointer-events-none absolute left-0 top-0 h-44 w-5 text-[10px] tabular-nums text-slate-400">
          {ticks.map((tk) => <span key={tk} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(tk / max) * 100}%` }}>{compact(tk)}</span>)}
        </div>
        {rows.map((r, i) => (
          <button
            key={i}
            type="button"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            aria-label={`${r.label}: ${r.display ?? r.value}`}
            className="relative flex h-full flex-1 items-end justify-center focus:outline-none"
          >
            <motion.span
              className={clsx('w-full max-w-8 rounded-t', hover === i ? 'bg-brand-700' : 'bg-brand-500')}
              initial={{ height: 0 }}
              animate={{ height: `${(r.value / max) * 100}%` }}
              transition={{ duration: 0.5, delay: i * 0.03 }}
              style={{ minHeight: r.value > 0 ? 4 : 0 }}
            />
            {hover === i && (
              <span className="absolute -top-9 z-10 whitespace-nowrap rounded-lg bg-slate-900 px-2 py-1 text-xs text-white shadow-lg">
                {r.label}: <b>{r.display ?? r.value}</b>
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5 pl-6 text-[10px] text-slate-400">
        {rows.map((r, i) => <span key={i} className="flex flex-1 justify-center overflow-visible whitespace-nowrap">{i % Math.max(1, Math.ceil(rows.length / 8)) === 0 ? r.label : ''}</span>)}
      </div>
    </div>
  )
}
