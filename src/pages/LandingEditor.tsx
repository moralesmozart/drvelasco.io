import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowDown, ArrowUp, ChevronDown, ChevronLeft, ExternalLink, Eye, History, LayoutTemplate, Link2, ListOrdered, Megaphone,
  MessageCircle, Monitor, Plus, Quote, RotateCcw, Send, Smartphone, Sparkles, Trash2, Undo2, X,
} from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Avatar } from '../components/Avatar'
import { Header } from '../components/Layout'
import { Button, Input, Spinner } from '../components/ui'
import { repo } from '../lib/repo'
import type { LandingContent, SiteVersion } from '../lib/types'
import { BLOCK_ICONS, emptyLanding, resolveLanding } from '../site/landing'

type Lang = 'pt' | 'es'
type TextKey = 'tagline' | 'mission' | 'steps_title' | 'cta' | 'cta_hint'
type ListKind = 'blocks' | 'steps'
const MAX_ITEMS = 6

/** Admin: edit every text of the landing page, with a live preview and a history of published versions. */
export default function LandingEditor() {
  const { t, i18n } = useTranslation()
  const qc = useQueryClient()
  const versions = useQuery({ queryKey: ['site-versions', 'landing'], queryFn: () => repo.listSiteVersions('landing') })
  const live = useQuery({ queryKey: ['site', 'landing'], queryFn: () => repo.getSiteContent('landing') })
  const pipes = useQuery({ queryKey: ['pipes'], queryFn: () => repo.listPipes() })
  const team = useQuery({ queryKey: ['team'], queryFn: () => repo.listTeam(), retry: false })

  const published = useMemo(() => versions.data?.[0]?.data ?? live.data ?? null, [versions.data, live.data])
  const [draft, setDraft] = useState<LandingContent | null>(null)
  if (!draft && (versions.data || versions.isError) && !live.isLoading) setDraft(structuredClone(published ?? emptyLanding()))

  const [lang, setLang] = useState<Lang>(i18n.language.startsWith('es') ? 'es' : 'pt')
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop')
  const [viewing, setViewing] = useState<SiteVersion | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const changed = !!draft && JSON.stringify(draft) !== JSON.stringify(published ?? emptyLanding())
  useEffect(() => {
    if (!changed) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])

  async function publish() {
    if (!draft) return
    if (!draft.brand.trim()) { toast.error(t('siteEdit.brandRequired')); return }
    setBusy(true)
    try {
      const v = await repo.saveSiteContent('landing', draft, note.trim() || undefined)
      toast.success(t('siteEdit.published', { v }))
      setNote('')
      setViewing(null)
      await qc.invalidateQueries({ queryKey: ['site-versions', 'landing'] })
      qc.invalidateQueries({ queryKey: ['site', 'landing'] })
    } catch {
      toast.error(t('common.error'))
    } finally { setBusy(false) }
  }

  if (!draft) return <div className="min-h-screen bg-slate-50"><Header /><div className="grid place-items-center py-32"><Spinner /></div></div>
  const previewContent = resolveLanding(viewing?.data ?? draft, lang)

  return (
    <div className="flex h-screen flex-col bg-slate-50">
      <Header />
      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-4 py-2.5 sm:px-6">
        <Link to="/admin" className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-800">
          <ChevronLeft className="h-4 w-4" /> {t('common.back')}
        </Link>
        <h1 className="flex items-center gap-2 font-semibold text-slate-900"><LayoutTemplate className="h-4 w-4 text-brand-600" /> {t('siteEdit.title')}</h1>
        <Segmented
          value={lang}
          onChange={(v) => setLang(v as Lang)}
          options={[{ value: 'pt', label: 'Português' }, { value: 'es', label: 'Español' }]}
        />
        <div className="ml-auto flex items-center gap-2">
          <Segmented
            value={device}
            onChange={(v) => setDevice(v as 'desktop' | 'mobile')}
            options={[{ value: 'desktop', label: <Monitor className="h-4 w-4" />, title: t('siteEdit.desktop') }, { value: 'mobile', label: <Smartphone className="h-4 w-4" />, title: t('siteEdit.mobile') }]}
          />
          <button onClick={() => setHistoryOpen(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50">
            <History className="h-4 w-4" /> {t('siteEdit.history')}{versions.data ? ` (${versions.data.length})` : ''}
          </button>
          <a href="#/" target="_blank" rel="noopener" className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-brand-700 hover:bg-brand-50">
            {t('siteEdit.viewSite')} <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(380px,480px)_1fr]">
        {/* left: texts */}
        <section className="flex min-h-0 flex-col border-r border-slate-200 bg-white">
          <div className="scroll-thin min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
            {lang === 'es' && <p className="rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-800">{t('siteEdit.esHint')}</p>}
            <TextsForm draft={draft} setDraft={setDraft} lang={lang} pipes={pipes.data ?? []} />
          </div>
          {/* publish bar */}
          <div className="space-y-2 border-t border-slate-200 bg-white p-4">
            <Input value={note} maxLength={140} onChange={(e) => setNote(e.target.value)} placeholder={t('siteEdit.notePlaceholder')} aria-label={t('siteEdit.note')} />
            <div className="flex items-center gap-2">
              <Button onClick={publish} loading={busy} disabled={!changed} className="flex-1">
                <Send className="h-4 w-4" /> {t('siteEdit.publish')}
              </Button>
              {changed && (
                <button onClick={() => { setDraft(structuredClone(published ?? emptyLanding())); setViewing(null) }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100">
                  <Undo2 className="h-4 w-4" /> {t('siteEdit.discard')}
                </button>
              )}
            </div>
            <p className="text-xs text-slate-400">{changed ? t('siteEdit.unsaved') : t('siteEdit.upToDate')}</p>
          </div>
        </section>

        {/* right: live preview */}
        <section className="hidden min-h-0 flex-col bg-slate-100 lg:flex">
          <AnimatePresence>
            {viewing && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                className="flex flex-wrap items-center gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
                <Eye className="h-4 w-4" /> {t('siteEdit.viewingVersion', { v: viewing.version })}
                <div className="ml-auto flex gap-2">
                  <button onClick={() => { setDraft(structuredClone(viewing.data)); setNote(t('siteEdit.restoredNote', { v: viewing.version })); setViewing(null); toast.info(t('siteEdit.restored', { v: viewing.version })) }}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-medium shadow-sm hover:bg-amber-100">
                    <RotateCcw className="h-3.5 w-3.5" /> {t('siteEdit.restore')}
                  </button>
                  <button onClick={() => setViewing(null)} className="rounded-lg px-2.5 py-1 font-medium hover:bg-amber-100">{t('siteEdit.backToDraft')}</button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <PreviewFrame content={previewContent} lang={lang} device={device} />
        </section>
      </div>

      <HistoryPanel
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        versions={versions.data ?? []}
        viewing={viewing}
        onView={(v) => { setViewing(v); setHistoryOpen(false) }}
        onRestore={(v) => { setDraft(structuredClone(v.data)); setNote(t('siteEdit.restoredNote', { v: v.version })); setViewing(null); setHistoryOpen(false); toast.info(t('siteEdit.restored', { v: v.version })) }}
        author={(id) => team.data?.find((m) => m.user_id === id)}
      />
    </div>
  )
}

/* ───────── Live preview: the real landing page in a frame, scaled to fit ───────── */
function PreviewFrame({ content, lang, device }: { content: LandingContent | null; lang: Lang; device: 'desktop' | 'mobile' }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const latest = useRef({ content, lang })
  latest.current = { content, lang }

  const send = () => frame.current?.contentWindow?.postMessage({ type: 'landing-preview', ...latest.current }, location.origin)
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin === location.origin && e.source === frame.current?.contentWindow && e.data?.type === 'landing-preview-ready') send()
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [])
  useEffect(() => { send() }, [content, lang])

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const width = device === 'desktop' ? 1280 : 390
  const pad = 24
  const scale = size.w ? Math.min(1, (size.w - pad * 2) / width) : 1
  const height = size.h ? (size.h - pad * 2) / scale : 800
  return (
    <div ref={box} className="relative min-h-0 flex-1 overflow-hidden">
      <div className="absolute left-1/2 top-6 origin-top -translate-x-1/2" style={{ width: width * scale, height: height * scale }}>
        <iframe
          ref={frame}
          title="preview"
          src={`${location.pathname}#/preview/landing`}
          className={clsx('origin-top-left border-0 bg-white shadow-2xl shadow-slate-900/10', device === 'mobile' ? 'rounded-[28px] ring-8 ring-slate-800' : 'rounded-xl ring-1 ring-slate-200')}
          style={{ width, height, transform: `scale(${scale})` }}
        />
      </div>
    </div>
  )
}

/* ───────── The texts form ───────── */
function TextsForm({ draft, setDraft, lang, pipes }: {
  draft: LandingContent; setDraft: (c: LandingContent) => void; lang: Lang; pipes: Array<{ id: string; name: string; form_slug: string }>
}) {
  const { t } = useTranslation()
  const es = lang === 'es'

  const text = (k: TextKey) => (es ? (draft.es?.[k] as string | undefined) ?? '' : draft[k] ?? '')
  const setText = (k: TextKey, v: string) => setDraft(es ? { ...draft, es: { ...draft.es, [k]: v } } : { ...draft, [k]: v })
  const ph = (k: TextKey) => (es ? draft[k] ?? '' : '')

  const item = (kind: ListKind, i: number, f: 'title' | 'text') => es ? ((draft.es?.[kind]?.[i] as Record<string, string> | undefined)?.[f] ?? '') : ((draft[kind][i] as Record<string, string | undefined>)[f] ?? '')
  const itemPh = (kind: ListKind, i: number, f: 'title' | 'text') => (es ? (draft[kind][i] as Record<string, string | undefined>)[f] ?? '' : '')
  function setItem(kind: ListKind, i: number, f: 'title' | 'text', v: string) {
    if (!es) {
      const list = draft[kind].map((x, j) => (j === i ? { ...x, [f]: v } : x))
      setDraft({ ...draft, [kind]: list })
      return
    }
    const base = draft[kind]
    const list = base.map((b, j) => ({ ...(kind === 'blocks' ? { icon: (b as { icon: string }).icon } : {}), title: '', text: '', ...(draft.es?.[kind]?.[j] ?? {}) }))
    list[i] = { ...list[i], [f]: v }
    setDraft({ ...draft, es: { ...draft.es, [kind]: list } as LandingContent['es'] })
  }
  // structure changes (Portuguese tab) keep the Spanish list aligned
  function restructure(kind: ListKind, op: (arr: unknown[]) => unknown[]) {
    const esList = draft.es?.[kind]
    setDraft({
      ...draft,
      [kind]: op([...draft[kind]]),
      es: { ...draft.es, ...(esList ? { [kind]: op([...esList]) } : {}) } as LandingContent['es'],
    })
  }
  const move = (kind: ListKind, i: number, d: -1 | 1) => restructure(kind, (a) => { const j = i + d; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a })
  const remove = (kind: ListKind, i: number) => restructure(kind, (a) => a.filter((_, j) => j !== i))
  const add = (kind: ListKind) => restructure(kind, (a) => [...a, kind === 'blocks' ? { icon: 'sparkles', title: '', text: '' } : { title: '', text: '' }])

  return (
    <>
      <Section icon={<Sparkles className="h-4 w-4" />} title={t('siteEdit.secTop')} defaultOpen>
        <Field label={t('siteEdit.brand')} hint={t('siteEdit.allLangs')}>
          <Input value={draft.brand} disabled={es} onChange={(e) => setDraft({ ...draft, brand: e.target.value })} />
        </Field>
        <Field label={t('siteEdit.tagline')}>
          <Area value={text('tagline')} placeholder={ph('tagline')} onChange={(v) => setText('tagline', v)} rows={2} />
        </Field>
        <Field label={t('siteEdit.cta')}>
          <Input value={text('cta')} placeholder={ph('cta')} onChange={(e) => setText('cta', e.target.value)} />
        </Field>
      </Section>

      <Section icon={<LayoutTemplate className="h-4 w-4" />} title={t('siteEdit.secBlocks')} count={draft.blocks.length} defaultOpen>
        {draft.blocks.map((b, i) => (
          <ItemCard key={i} n={i + 1} canEdit={!es} first={i === 0} last={i === draft.blocks.length - 1}
            onUp={() => move('blocks', i, -1)} onDown={() => move('blocks', i, 1)} onRemove={() => remove('blocks', i)}>
            {!es && (
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(BLOCK_ICONS).map(([k, Icon]) => (
                  <button key={k} type="button" aria-label={k} aria-pressed={b.icon === k}
                    onClick={() => setDraft({ ...draft, blocks: draft.blocks.map((x, j) => (j === i ? { ...x, icon: k } : x)) })}
                    className={clsx('grid h-8 w-8 place-items-center rounded-lg border transition', b.icon === k ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-400 hover:text-slate-700')}>
                    <Icon className="h-4 w-4" />
                  </button>
                ))}
              </div>
            )}
            <Input value={item('blocks', i, 'title')} placeholder={itemPh('blocks', i, 'title') || t('siteEdit.itemTitle')} onChange={(e) => setItem('blocks', i, 'title', e.target.value)} />
            <Area value={item('blocks', i, 'text')} placeholder={itemPh('blocks', i, 'text') || t('siteEdit.itemText')} onChange={(v) => setItem('blocks', i, 'text', v)} rows={3} />
          </ItemCard>
        ))}
        {!es && draft.blocks.length < MAX_ITEMS && <AddButton onClick={() => add('blocks')}>{t('siteEdit.addBlock')}</AddButton>}
      </Section>

      <Section icon={<Quote className="h-4 w-4" />} title={t('siteEdit.secMission')}>
        <Area value={text('mission')} placeholder={ph('mission')} onChange={(v) => setText('mission', v)} rows={3} />
      </Section>

      <Section icon={<ListOrdered className="h-4 w-4" />} title={t('siteEdit.secSteps')} count={draft.steps.length}>
        <Field label={t('siteEdit.stepsTitle')}>
          <Input value={text('steps_title')} placeholder={ph('steps_title')} onChange={(e) => setText('steps_title', e.target.value)} />
        </Field>
        {draft.steps.map((_, i) => (
          <ItemCard key={i} n={i + 1} canEdit={!es} first={i === 0} last={i === draft.steps.length - 1}
            onUp={() => move('steps', i, -1)} onDown={() => move('steps', i, 1)} onRemove={() => remove('steps', i)}>
            <Input value={item('steps', i, 'title')} placeholder={itemPh('steps', i, 'title') || t('siteEdit.itemTitle')} onChange={(e) => setItem('steps', i, 'title', e.target.value)} />
            <Area value={item('steps', i, 'text')} placeholder={itemPh('steps', i, 'text') || t('siteEdit.itemText')} onChange={(v) => setItem('steps', i, 'text', v)} rows={2} />
          </ItemCard>
        ))}
        {!es && draft.steps.length < MAX_ITEMS && <AddButton onClick={() => add('steps')}>{t('siteEdit.addStep')}</AddButton>}
      </Section>

      <Section icon={<Megaphone className="h-4 w-4" />} title={t('siteEdit.secCta')}>
        <Field label={t('siteEdit.ctaHint')}>
          <Input value={text('cta_hint')} placeholder={ph('cta_hint')} onChange={(e) => setText('cta_hint', e.target.value)} />
        </Field>
        <p className="text-xs text-slate-400">{t('siteEdit.ctaReuse')}</p>
      </Section>

      <Section icon={<Link2 className="h-4 w-4" />} title={t('siteEdit.secLinks')}>
        <Field label={t('siteEdit.form')} hint={t('siteEdit.allLangs')}>
          <select value={draft.form_slug ?? ''} disabled={es} onChange={(e) => setDraft({ ...draft, form_slug: e.target.value || undefined })}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm disabled:bg-slate-50 disabled:text-slate-500">
            <option value="">—</option>
            {pipes.map((p) => <option key={p.id} value={p.form_slug}>{p.name} · {p.form_slug}</option>)}
            {draft.form_slug && !pipes.some((p) => p.form_slug === draft.form_slug) && <option value={draft.form_slug}>{draft.form_slug}</option>}
          </select>
        </Field>
        <Field label={t('siteEdit.whatsapp')} hint={t('siteEdit.whatsappHint')}>
          <div className="relative">
            <MessageCircle className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600" />
            <Input value={draft.whatsapp ?? ''} disabled={es} inputMode="tel" className="pl-9"
              onChange={(e) => setDraft({ ...draft, whatsapp: e.target.value.replace(/[^\d]/g, '').slice(0, 15) })} />
          </div>
        </Field>
      </Section>
    </>
  )
}

/* ───────── History ───────── */
function HistoryPanel({ open, onClose, versions, viewing, onView, onRestore, author }: {
  open: boolean; onClose: () => void; versions: SiteVersion[]; viewing: SiteVersion | null
  onView: (v: SiteVersion) => void; onRestore: (v: SiteVersion) => void
  author: (id?: string | null) => { name: string | null; email: string; avatar: { icon?: string; color?: string } | null } | undefined
}) {
  const { t, i18n } = useTranslation()
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-40 bg-slate-900/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside
            role="dialog" aria-label={t('siteEdit.history')}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col bg-white shadow-2xl"
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 36 }}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="flex items-center gap-2 font-semibold text-slate-900"><History className="h-4 w-4" /> {t('siteEdit.history')}</h2>
              <button onClick={onClose} aria-label={t('common.close')} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>
            <ol className="scroll-thin flex-1 space-y-2 overflow-y-auto p-4">
              {versions.length === 0 && <p className="text-sm text-slate-400">{t('siteEdit.noVersions')}</p>}
              {versions.map((v, i) => {
                const a = author(v.created_by)
                return (
                  <li key={v.version} className={clsx('rounded-xl border p-3 text-sm', viewing?.version === v.version ? 'border-amber-300 bg-amber-50' : 'border-slate-200')}>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{t('site.version', { v: v.version })}</span>
                      {i === 0 && <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700">{t('legal.current')}</span>}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">{new Date(v.created_at).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })}</p>
                    {a && (
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                        <Avatar name={a.name || a.email} avatar={a.avatar} className="!h-5 !w-5 !text-[9px]" /> {a.name || a.email.split('@')[0]}
                      </p>
                    )}
                    {v.note && <p className="mt-1 text-xs italic text-slate-600">“{v.note}”</p>}
                    <div className="mt-2 flex gap-3 text-xs font-medium">
                      <button onClick={() => onView(v)} className="inline-flex items-center gap-1 text-brand-700 hover:underline"><Eye className="h-3 w-3" /> {t('siteEdit.view')}</button>
                      {i > 0 && (
                        <button onClick={() => onRestore(v)} className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900">
                          <RotateCcw className="h-3 w-3" /> {t('siteEdit.restore')}
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ol>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}

/* ───────── Small building blocks ───────── */
function Section({ icon, title, count, defaultOpen, children }: { icon: ReactNode; title: string; count?: number; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(!!defaultOpen)
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2.5 bg-slate-50/70 px-4 py-3 text-left">
        <span className="text-brand-600">{icon}</span>
        <span className="flex-1 font-semibold text-slate-900">{title}</span>
        {count !== undefined && <span className="rounded-md bg-white px-1.5 py-0.5 text-xs font-semibold text-slate-500 ring-1 ring-slate-200">{count}</span>}
        <ChevronDown className={clsx('h-4 w-4 text-slate-400 transition', open && 'rotate-180')} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18 }}>
            <div className="space-y-4 p-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 flex items-baseline justify-between gap-2 text-sm font-medium text-slate-700">
        {label}{hint && <span className="text-[11px] font-normal text-slate-400">{hint}</span>}
      </span>
      {children}
    </label>
  )
}

function Area({ value, onChange, placeholder, rows = 3 }: { value: string; onChange: (v: string) => void; placeholder?: string; rows?: number }) {
  return (
    <textarea value={value} placeholder={placeholder} rows={rows} onChange={(e) => onChange(e.target.value)}
      className="w-full resize-y rounded-xl border border-slate-200 px-3 py-2 text-sm leading-relaxed text-slate-800 placeholder:text-slate-300 focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100" />
  )
}

function ItemCard({ n, canEdit, first, last, onUp, onDown, onRemove, children }: {
  n: number; canEdit: boolean; first: boolean; last: boolean; onUp: () => void; onDown: () => void; onRemove: () => void; children: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <div className="space-y-2 rounded-xl bg-slate-50 p-3">
      <div className="flex items-center gap-1">
        <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">{n}</span>
        {canEdit && (
          <div className="ml-auto flex items-center">
            <IconBtn label={t('siteEdit.up')} disabled={first} onClick={onUp}><ArrowUp className="h-3.5 w-3.5" /></IconBtn>
            <IconBtn label={t('siteEdit.down')} disabled={last} onClick={onDown}><ArrowDown className="h-3.5 w-3.5" /></IconBtn>
            <IconBtn label={t('common.delete')} onClick={onRemove} danger><Trash2 className="h-3.5 w-3.5" /></IconBtn>
          </div>
        )}
      </div>
      {children}
    </div>
  )
}

function IconBtn({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}
      className={clsx('grid h-7 w-7 place-items-center rounded-lg text-slate-400 transition disabled:opacity-30', danger ? 'hover:bg-rose-50 hover:text-rose-600' : 'hover:bg-white hover:text-slate-700')}>
      {children}
    </button>
  )
}

function AddButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-200 py-2.5 text-sm font-semibold text-brand-700 hover:border-brand-300 hover:bg-brand-50">
      <Plus className="h-4 w-4" /> {children}
    </button>
  )
}

function Segmented({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: Array<{ value: string; label: ReactNode; title?: string }> }) {
  return (
    <div className="flex rounded-lg bg-slate-100 p-0.5 text-sm font-medium">
      {options.map((o) => (
        <button key={o.value} type="button" title={o.title} aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={clsx('grid h-8 place-items-center rounded-md px-3 transition', value === o.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
