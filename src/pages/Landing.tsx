import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from 'framer-motion'
import {
  ArrowRight, BadgeCheck, BookOpen, ClipboardPen, MousePointerClick, Sparkles,
  type LucideIcon,
} from 'lucide-react'
import { useRef, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { BrandMark } from '../forms/BrandMark'
import { FloatingIcons, FloatingIconsMobile, SiteFooter, SiteHeader, formHref, useLanding } from '../site/SiteChrome'
import type { LandingContent } from '../lib/types'
import { BLOCK_ICONS } from '../site/landing'

const BLOCK_TONES = [
  'from-emerald-400 to-care-600 shadow-emerald-500/30',
  'from-sky-400 to-indigo-600 shadow-indigo-500/30',
  'from-violet-400 to-fuchsia-600 shadow-fuchsia-500/30',
]
const STEP_ICONS: LucideIcon[] = [BookOpen, MousePointerClick, ClipboardPen, BadgeCheck]

export default function Landing() {
  const { content, loading } = useLanding()
  return <LandingView content={content} loading={loading} />
}

/** The landing page itself, for any content (the live site, or the editor's preview) */
export function LandingView({ content, loading = false }: { content: LandingContent | null; loading?: boolean }) {
  const c = content
  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#f5faf8] text-slate-800">
      {/* soft moving aurora */}
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <motion.div className="absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-care-200/50 blur-3xl"
          animate={{ x: [0, 60, 0], y: [0, 40, 0] }} transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }} />
        <motion.div className="absolute -right-32 top-1/3 h-[460px] w-[460px] rounded-full bg-sky-200/40 blur-3xl"
          animate={{ x: [0, -50, 0], y: [0, 60, 0] }} transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }} />
        <motion.div className="absolute bottom-0 left-1/4 h-[420px] w-[420px] rounded-full bg-violet-200/30 blur-3xl"
          animate={{ x: [0, 40, 0], y: [0, -40, 0] }} transition={{ duration: 26, repeat: Infinity, ease: 'easeInOut' }} />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(31,63,68,0.07)_1px,transparent_0)] [background-size:28px_28px]" />
      </div>

      <SiteHeader brand={c?.brand} />

      <div className="relative">
        <FloatingIcons />
        <FloatingIconsMobile />
        <main className="relative z-10">
          <Hero c={c} loading={loading} />
          {c && (
            <>
              <Blocks c={c} />
              <Mission text={c.mission} />
              <Steps c={c} />
              <FinalCta c={c} />
            </>
          )}
        </main>
      </div>
      <SiteFooter content={c} />
    </div>
  )
}

/* ───────── Hero ───────── */
function Hero({ c, loading }: { c: LandingContent | null; loading: boolean }) {
  const { t } = useTranslation()
  return (
    <section className="flex min-h-[92vh] flex-col items-center justify-center px-4 pb-16 pt-28 text-center">
      {c?.brand ? (
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.7 }}>
          <BrandMark name={c.brand} size="xl" />
        </motion.div>
      ) : (
        <div className={loading ? 'h-64 w-80 animate-pulse rounded-3xl bg-white/50' : 'h-64'} />
      )}
      {c?.tagline && (
        <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}
          className="mt-6 max-w-xl text-lg text-slate-600 sm:text-xl">
          {c.tagline}
        </motion.p>
      )}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }} className="mt-9 flex flex-wrap justify-center gap-3">
        <CtaButton href={formHref(c)} label={c?.cta || t('site.cta')} />
        <a href="#steps" onClick={(e) => { e.preventDefault(); document.getElementById('steps')?.scrollIntoView({ behavior: 'smooth' }) }}
          className="inline-flex h-14 items-center rounded-full border border-slate-200 bg-white/70 px-7 font-semibold text-slate-700 backdrop-blur transition hover:border-care-300 hover:text-care-700">
          {c?.steps_title || t('site.howItWorks')}
        </a>
      </motion.div>
      <motion.div aria-hidden className="mt-16 h-10 w-6 rounded-full border-2 border-slate-300 p-1" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.4 }}>
        <motion.span className="block h-2 w-full rounded-full bg-care-500" animate={{ y: [0, 14, 0] }} transition={{ duration: 1.8, repeat: Infinity }} />
      </motion.div>
    </section>
  )
}

function CtaButton({ href, label, big }: { href: string; label: string; big?: boolean }) {
  return (
    <a href={href}
      className={`group relative inline-flex items-center gap-2 overflow-hidden rounded-full bg-care-700 font-semibold text-white shadow-lg shadow-care-700/30 transition hover:-translate-y-0.5 hover:bg-care-800 hover:shadow-xl ${big ? 'h-16 px-10 text-lg' : 'h-14 px-8'}`}>
      <span aria-hidden className="absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-white/25 blur-sm transition-all duration-700 group-hover:left-[120%]" />
      <span className="relative">{label}</span>
      <ArrowRight className="relative h-5 w-5 transition group-hover:translate-x-1" />
    </a>
  )
}

/* ───────── 3 highlight blocks, with a light that follows the mouse ───────── */
function Blocks({ c }: { c: LandingContent | null }) {
  if (!c?.blocks?.length) return null
  const spot = (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--x', `${e.clientX - r.left}px`)
    e.currentTarget.style.setProperty('--y', `${e.clientY - r.top}px`)
  }
  return (
    <section className="mx-auto grid max-w-6xl gap-5 px-4 py-10 sm:px-6 md:grid-cols-3">
      {c.blocks.map((b, i) => {
        const Icon = BLOCK_ICONS[b.icon] ?? Sparkles
        return (
          <motion.div
            key={i}
            onMouseMove={spot}
            initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }}
            transition={{ delay: i * 0.12, duration: 0.6 }}
            whileHover={{ y: -6 }}
            className="group relative overflow-hidden rounded-3xl border border-white/80 bg-white/70 p-7 shadow-[0_20px_60px_-30px_rgba(15,23,42,0.35)] backdrop-blur-xl"
          >
            <div aria-hidden className="pointer-events-none absolute inset-0 opacity-0 transition group-hover:opacity-100"
              style={{ background: 'radial-gradient(260px circle at var(--x) var(--y), rgba(63,140,119,0.14), transparent 70%)' }} />
            <motion.span
              className={`relative grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-lg ${BLOCK_TONES[i % BLOCK_TONES.length]}`}
              whileHover={{ rotate: [0, -8, 8, 0] }} transition={{ duration: 0.5 }}
            >
              <Icon className="h-7 w-7" />
            </motion.span>
            <h3 className="relative mt-5 text-xl font-semibold tracking-tight text-slate-900">{b.title}</h3>
            <p className="relative mt-2 leading-relaxed text-slate-600">{b.text}</p>
          </motion.div>
        )
      })}
    </section>
  )
}

/* ───────── Mission sentence: words light up as you scroll ───────── */
function Mission({ text }: { text?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 85%', 'end 45%'] })
  const still = !!useReducedMotion()
  if (!text) return null
  const words = text.split(/\s+/)
  return (
    <section ref={ref} className="mx-auto max-w-4xl px-4 py-24 text-center sm:px-6">
      <p className="font-serif text-3xl font-medium leading-snug text-[#1f3f44] sm:text-5xl sm:leading-tight">
        {words.map((w, i) => <Word key={i} progress={scrollYProgress} range={[i / words.length, (i + 1) / words.length]} still={still}>{w}</Word>)}
      </p>
    </section>
  )
}
function Word({ children, progress, range, still }: { children: string; progress: MotionValue<number>; range: [number, number]; still: boolean }) {
  const opacity = useTransform(progress, range, [0.18, 1])
  return <motion.span style={{ opacity: still ? 1 : opacity }} className="mr-[0.25em] inline-block">{children}</motion.span>
}

/* ───────── Steps: a line fills as you scroll ───────── */
function Steps({ c }: { c: LandingContent | null }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 75%', 'end 55%'] })
  const fill = useTransform(scrollYProgress, [0, 1], [0, 1])
  if (!c?.steps?.length) return null
  return (
    <section id="steps" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16 sm:px-6">
      <motion.h2 initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
        className="text-center text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
        {c.steps_title || t('site.howItWorks')}
      </motion.h2>
      <div ref={ref} className="relative mt-14">
        {/* track + fill: vertical on mobile, horizontal on desktop */}
        <div aria-hidden className="absolute bottom-6 left-7 top-6 w-0.5 rounded bg-care-100 md:bottom-auto md:left-[12.5%] md:right-[12.5%] md:top-7 md:h-0.5 md:w-auto" />
        <motion.div aria-hidden style={{ scaleY: fill }} className="absolute bottom-6 left-7 top-6 w-0.5 origin-top rounded bg-gradient-to-b from-care-400 to-care-700 md:hidden" />
        <motion.div aria-hidden style={{ scaleX: fill }} className="absolute left-[12.5%] right-[12.5%] top-7 hidden h-0.5 origin-left rounded bg-gradient-to-r from-care-400 to-care-700 md:block" />
        <ol className="relative grid gap-10 md:grid-cols-4 md:gap-6">
          {c.steps.map((s, i) => {
            const Icon = STEP_ICONS[i] ?? Sparkles
            return (
              <motion.li key={i} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }}
                transition={{ delay: i * 0.1 }}
                className="flex gap-5 md:flex-col md:items-center md:text-center">
                <span className="relative grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white text-care-700 shadow-[0_10px_30px_-10px_rgba(44,106,90,0.5)] ring-1 ring-care-100">
                  <Icon className="h-6 w-6" />
                  <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-care-700 text-xs font-bold text-white">{i + 1}</span>
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-care-600">{t('site.step', { n: i + 1 })}</p>
                  <h3 className="mt-1 text-lg font-semibold text-slate-900">{s.title}</h3>
                  {s.text && <p className="mt-1 text-slate-600">{s.text}</p>}
                </div>
              </motion.li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}

/* ───────── Final call to action ───────── */
function FinalCta({ c }: { c: LandingContent | null }) {
  const { t } = useTranslation()
  if (!c) return null
  return (
    <section className="px-4 pb-24 pt-10 sm:px-6">
      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.98 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: true }} transition={{ duration: 0.6 }}
        className="relative mx-auto max-w-4xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-care-700 via-care-600 to-[#1f3f44] px-6 py-14 text-center text-white shadow-2xl shadow-care-900/30 sm:px-12"
      >
        <motion.div aria-hidden className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-2xl" animate={{ scale: [1, 1.2, 1] }} transition={{ duration: 8, repeat: Infinity }} />
        <motion.div aria-hidden className="absolute -bottom-20 -left-10 h-64 w-64 rounded-full bg-emerald-300/20 blur-2xl" animate={{ scale: [1.2, 1, 1.2] }} transition={{ duration: 10, repeat: Infinity }} />
        <h2 className="relative font-serif text-4xl font-medium sm:text-5xl">{c.brand}</h2>
        {c.tagline && <p className="relative mx-auto mt-3 max-w-lg text-care-100">{c.tagline}</p>}
        <div className="relative mt-8 flex flex-col items-center gap-3">
          <a href={formHref(c)}
            className="group relative inline-flex h-16 items-center gap-2 overflow-hidden rounded-full bg-white px-10 text-lg font-semibold text-care-800 shadow-xl transition hover:-translate-y-0.5">
            <span aria-hidden className="absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-care-100/80 blur-sm transition-all duration-700 group-hover:left-[120%]" />
            <span className="relative">{c.cta || t('site.cta')}</span>
            <ArrowRight className="relative h-5 w-5 transition group-hover:translate-x-1" />
          </a>
          {c.cta_hint && <p className="text-sm text-care-100">{c.cta_hint}</p>}
        </div>
      </motion.div>
    </section>
  )
}
