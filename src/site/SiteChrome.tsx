import { useQuery } from '@tanstack/react-query'
import { motion, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from 'framer-motion'
import {
  Activity, Bandage, ClipboardList, Dna, HeartPulse, Leaf, MessageCircle, Microscope, Pill, Plane, ShieldCheck,
  Stethoscope, Syringe, Thermometer, type LucideIcon,
} from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { LangSwitch } from '../components/Layout'
import { repo } from '../lib/repo'
import type { LandingContent } from '../lib/types'

/** Landing texts from the database, in the current language (falls back to Portuguese). */
export function useLanding() {
  const { i18n } = useTranslation()
  const q = useQuery({ queryKey: ['site', 'landing'], queryFn: () => repo.getSiteContent('landing'), staleTime: 5 * 60_000 })
  const raw = q.data
  const content: LandingContent | null = raw ? { ...raw, ...(i18n.language.startsWith('es') && raw.es ? raw.es : {}) } as LandingContent : null
  return { content, loading: q.isLoading }
}

export const formHref = (c: LandingContent | null) => (c?.form_slug ? `?f=${encodeURIComponent(c.form_slug)}` : '#/')
export const whatsappHref = (c: LandingContent | null) => (c?.whatsapp ? `https://wa.me/${c.whatsapp.replace(/\D/g, '')}` : undefined)

/* ───────── Floating care icons: spread over the whole page, each drifting at its own speed while scrolling ───────── */

const FLOATERS: Array<{ icon: LucideIcon; top: string; left: string; speed: number; tone: string; size: number; delay: number }> = [
  { icon: HeartPulse, top: '6%', left: '7%', speed: 0.35, tone: 'text-rose-500 bg-rose-50', size: 56, delay: 0 },
  { icon: Syringe, top: '10%', left: '86%', speed: 0.55, tone: 'text-sky-600 bg-sky-50', size: 52, delay: 0.6 },
  { icon: Pill, top: '24%', left: '4%', speed: 0.7, tone: 'text-violet-600 bg-violet-50', size: 48, delay: 1.2 },
  { icon: Activity, top: '30%', left: '91%', speed: 0.3, tone: 'text-emerald-600 bg-emerald-50', size: 58, delay: 0.3 },
  { icon: Stethoscope, top: '42%', left: '12%', speed: 0.5, tone: 'text-care-700 bg-care-50', size: 50, delay: 0.9 },
  { icon: Microscope, top: '48%', left: '84%', speed: 0.65, tone: 'text-indigo-600 bg-indigo-50', size: 46, delay: 1.5 },
  { icon: ShieldCheck, top: '58%', left: '3%', speed: 0.4, tone: 'text-emerald-700 bg-emerald-50', size: 54, delay: 0.2 },
  { icon: Dna, top: '64%', left: '92%', speed: 0.6, tone: 'text-fuchsia-600 bg-fuchsia-50', size: 48, delay: 1.1 },
  { icon: Thermometer, top: '74%', left: '9%', speed: 0.45, tone: 'text-amber-600 bg-amber-50', size: 46, delay: 0.7 },
  { icon: Plane, top: '80%', left: '86%', speed: 0.35, tone: 'text-sky-700 bg-sky-50', size: 52, delay: 0.4 },
  { icon: Bandage, top: '88%', left: '5%', speed: 0.55, tone: 'text-rose-600 bg-rose-50', size: 44, delay: 1.3 },
  { icon: ClipboardList, top: '93%', left: '90%', speed: 0.4, tone: 'text-care-700 bg-care-50', size: 48, delay: 0.8 },
  { icon: Leaf, top: '19%', left: '24%', speed: 0.8, tone: 'text-emerald-600 bg-emerald-50', size: 36, delay: 1.7 },
]

function Floater({ f, scrollY, still }: { f: (typeof FLOATERS)[number]; scrollY: MotionValue<number>; still: boolean }) {
  // move slower than the page (parallax): the icons "travel along" with the scroll
  const y = useTransform(scrollY, (v) => (still ? 0 : -v * f.speed))
  const rotate = useTransform(scrollY, (v) => (still ? 0 : (v * f.speed * 0.05) % 360))
  const Icon = f.icon
  return (
    <motion.div className="absolute" style={{ top: f.top, left: f.left, y, rotate }}>
      <motion.span
        className={clsx('grid place-items-center rounded-2xl shadow-[0_8px_30px_-10px_rgba(15,23,42,0.25)] ring-1 ring-white/80 backdrop-blur', f.tone)}
        style={{ width: f.size, height: f.size }}
        initial={{ opacity: 0, scale: 0.6 }}
        animate={still ? { opacity: 0.9, scale: 1 } : { opacity: 0.9, scale: 1, y: [0, -10, 0] }}
        transition={{ opacity: { delay: 0.3 + f.delay * 0.3 }, scale: { delay: 0.3 + f.delay * 0.3, type: 'spring' }, y: { duration: 5 + f.delay, repeat: Infinity, ease: 'easeInOut', delay: f.delay } }}
      >
        <Icon style={{ width: f.size * 0.45, height: f.size * 0.45 }} strokeWidth={1.8} />
      </motion.span>
    </motion.div>
  )
}

/** Put inside a `relative` page wrapper: icons are spread along its full height. */
export function FloatingIcons({ dense = true }: { dense?: boolean }) {
  const { scrollY } = useScroll()
  const smooth = useSpring(scrollY, { stiffness: 80, damping: 20, mass: 0.4 })
  const still = !!useReducedMotion()
  const list = dense ? FLOATERS : [0, 1, 3, 4, 7, 9].map((i) => FLOATERS[i])
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-0 hidden overflow-hidden sm:block">
      {list.map((f, i) => <Floater key={i} f={f} scrollY={smooth} still={still} />)}
    </div>
  )
}

/** Mobile: a lighter version (fewer icons, at the edges) */
export function FloatingIconsMobile() {
  const { scrollY } = useScroll()
  const still = !!useReducedMotion()
  const few = [FLOATERS[0], FLOATERS[3], FLOATERS[6], FLOATERS[9], FLOATERS[11]].map((f, i) => ({ ...f, left: i % 2 ? '84%' : '2%', size: f.size * 0.7 }))
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden opacity-70 sm:hidden">
      {few.map((f, i) => <Floater key={i} f={f} scrollY={scrollY} still={still} />)}
    </div>
  )
}

/* ───────── Header / footer ───────── */

export function SiteHeader({ brand }: { brand?: string }) {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  return (
    <header className={clsx('fixed inset-x-0 top-0 z-40 transition-all', scrolled ? 'bg-white/75 shadow-[0_1px_0_rgba(15,23,42,0.06)] backdrop-blur-xl' : 'bg-transparent')}>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5" aria-label={brand}>
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-care-700 text-white shadow-sm"><Stethoscope className="h-5 w-5" /></span>
          <span className="font-serif text-xl font-semibold tracking-tight text-[#1f3f44]">{brand}</span>
        </Link>
        <LangSwitch />
      </div>
    </header>
  )
}

export function SiteFooter({ content }: { content: LandingContent | null }) {
  const { t } = useTranslation()
  const wa = whatsappHref(content)
  const link = 'rounded-lg px-2 py-1 text-sm font-medium text-slate-600 transition hover:bg-white hover:text-care-700'
  return (
    <footer className="relative z-10 border-t border-care-100/80 bg-white/60 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 py-8 sm:flex-row sm:justify-between sm:px-6">
        <p className="text-sm text-slate-500">© {new Date().getFullYear()} {content?.brand}</p>
        <nav className="flex flex-wrap items-center justify-center gap-1">
          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer" className={clsx(link, 'inline-flex items-center gap-1.5')}>
              <MessageCircle className="h-4 w-4 text-emerald-600" /> {t('site.contact')}
            </a>
          )}
          <span className="text-slate-300">·</span>
          <Link to="/termos" className={link}>{t('site.terms')}</Link>
          <span className="text-slate-300">·</span>
          <Link to="/privacidade" className={link}>{t('site.privacy')}</Link>
        </nav>
      </div>
    </footer>
  )
}
