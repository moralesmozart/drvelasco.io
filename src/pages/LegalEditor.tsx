import { useQuery, useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { ChevronLeft, Eye, ExternalLink, FileText, History, RotateCcw, Send, ShieldCheck } from 'lucide-react'
import clsx from 'clsx'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Avatar } from '../components/Avatar'
import { Header } from '../components/Layout'
import { Markdown } from '../components/Markdown'
import { Button, Input, Label, Spinner } from '../components/ui'
import { repo } from '../lib/repo'
import type { LegalSlug, LegalVersion } from '../lib/types'

const DOCS: Array<{ slug: LegalSlug; icon: typeof FileText }> = [
  { slug: 'termos', icon: FileText },
  { slug: 'privacidade', icon: ShieldCheck },
]

/** Admin: edit Termos / Privacidade. Each save publishes a new version; old ones stay in the history. */
export default function LegalEditor() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const slug = (params.get('doc') === 'privacidade' ? 'privacidade' : 'termos') as LegalSlug
  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/admin" className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-800">
            <ChevronLeft className="h-4 w-4" /> {t('common.back')}
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t('legal.title')}</h1>
        </div>
        <div className="flex gap-2">
          {DOCS.map((d) => (
            <button
              key={d.slug}
              onClick={() => setParams({ doc: d.slug })}
              className={clsx('inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition',
                slug === d.slug ? 'bg-care-700 text-white shadow' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-slate-300')}
            >
              <d.icon className="h-4 w-4" /> {t(`legal.${d.slug}`)}
            </button>
          ))}
        </div>
        <DocEditor key={slug} slug={slug} highlight={Number(params.get('v')) || null} />
      </main>
    </div>
  )
}

function DocEditor({ slug, highlight }: { slug: LegalSlug; highlight: number | null }) {
  const { t, i18n } = useTranslation()
  const qc = useQueryClient()
  const versions = useQuery({ queryKey: ['legal-versions', slug], queryFn: () => repo.listLegalVersions(slug) })
  const team = useQuery({ queryKey: ['team'], queryFn: () => repo.listTeam(), retry: false })
  const latest = versions.data?.[0]
  const [draft, setDraft] = useState<{ title: string; content: string } | null>(null)
  const [note, setNote] = useState('')
  const [viewing, setViewing] = useState<LegalVersion | null>(null)
  const [busy, setBusy] = useState(false)
  const [loadedFor, setLoadedFor] = useState<number | null>(null)

  // start from the latest version (or the one asked for in the URL)
  if (versions.data && loadedFor === null) {
    const start = latest ?? null
    setDraft({ title: start?.title ?? t(`legal.${slug}`), content: start?.content ?? '' })
    setLoadedFor(start?.version ?? 0)
    const h = highlight ? versions.data.find((v) => v.version === highlight) : null
    if (h && h.version !== latest?.version) setViewing(h)
  }

  if (versions.isLoading || !draft) return <div className="grid place-items-center py-24"><Spinner /></div>
  const changed = !latest || draft.title.trim() !== latest.title || draft.content !== latest.content
  const author = (v: LegalVersion) => team.data?.find((m) => m.user_id === v.created_by)
  const when = (iso: string) => new Date(iso).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })

  async function publish() {
    if (!draft) return
    setBusy(true)
    try {
      const v = await repo.saveLegalDoc(slug, draft.title.trim(), draft.content, note.trim() || undefined)
      toast.success(t('legal.published', { v }))
      setNote('')
      setViewing(null)
      await qc.invalidateQueries({ queryKey: ['legal-versions', slug] })
      qc.invalidateQueries({ queryKey: ['legal', slug] })
    } catch {
      toast.error(t('common.error'))
    } finally { setBusy(false) }
  }

  const preview = viewing ?? { ...draft, version: null }
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_280px]">
      {/* editor */}
      <section className="space-y-4 rounded-2xl bg-white p-5 shadow-card">
        <div>
          <Label htmlFor="legal-title">{t('legal.docTitle')}</Label>
          <Input id="legal-title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
        </div>
        <div>
          <Label htmlFor="legal-content" hint={t('legal.formatHint')}>{t('legal.content')}</Label>
          <textarea
            id="legal-content"
            value={draft.content}
            onChange={(e) => { setDraft({ ...draft, content: e.target.value }); setViewing(null) }}
            className="scroll-thin h-[55vh] w-full resize-y rounded-xl border border-slate-200 p-3 font-mono text-[13px] leading-relaxed text-slate-800 focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100"
          />
        </div>
        <div>
          <Label htmlFor="legal-note">{t('legal.note')}</Label>
          <Input id="legal-note" value={note} maxLength={140} placeholder={t('legal.notePlaceholder')} onChange={(e) => setNote(e.target.value)} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={publish} loading={busy} disabled={!changed || !draft.content.trim() || !draft.title.trim()}>
            <Send className="h-4 w-4" /> {t('legal.publish')}
          </Button>
          <a href={`#/${slug}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
            {t('legal.viewPublic')} <ExternalLink className="h-3.5 w-3.5" />
          </a>
          {!changed && <span className="text-xs text-slate-400">{t('legal.noChanges')}</span>}
        </div>
        <p className="text-xs text-slate-400">{t('legal.publishHint')}</p>
      </section>

      {/* preview */}
      <section className="rounded-2xl bg-white p-5 shadow-card">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Eye className="h-4 w-4 text-brand-600" />
            {viewing ? t('legal.viewingVersion', { v: viewing.version }) : t('legal.preview')}
          </h2>
          {viewing && (
            <button onClick={() => setViewing(null)} className="text-xs font-medium text-brand-700 hover:underline">{t('legal.backToDraft')}</button>
          )}
        </div>
        <div className={clsx('scroll-thin max-h-[72vh] overflow-y-auto rounded-xl p-4', viewing ? 'bg-amber-50/60 ring-1 ring-amber-200' : 'bg-slate-50')}>
          <h1 className="mb-4 text-2xl font-bold tracking-tight text-slate-900">{preview.title}</h1>
          <Markdown source={preview.content} />
        </div>
      </section>

      {/* history */}
      <aside className="rounded-2xl bg-white p-5 shadow-card">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900"><History className="h-4 w-4" /> {t('legal.history')}</h2>
        {!versions.data?.length ? (
          <p className="text-sm text-slate-400">{t('legal.noVersions')}</p>
        ) : (
          <ol className="space-y-2">
            {versions.data.map((v, i) => {
              const a = author(v)
              return (
                <motion.li key={v.version} layout
                  className={clsx('rounded-xl border p-3 text-sm', viewing?.version === v.version ? 'border-amber-300 bg-amber-50' : 'border-slate-200')}>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{t('site.version', { v: v.version })}</span>
                    {i === 0 && <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700">{t('legal.current')}</span>}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">{when(v.created_at)}</p>
                  {a && (
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                      <Avatar name={a.name || a.email} avatar={a.avatar} className="!h-5 !w-5 !text-[9px]" /> {a.name || a.email.split('@')[0]}
                    </p>
                  )}
                  {v.note && <p className="mt-1 text-xs italic text-slate-600">“{v.note}”</p>}
                  <div className="mt-2 flex gap-3 text-xs font-medium">
                    <button onClick={() => setViewing(v)} className="text-brand-700 hover:underline">{t('legal.view')}</button>
                    {i > 0 && (
                      <button
                        onClick={() => { setDraft({ title: v.title, content: v.content }); setViewing(null); setNote(t('legal.restoredNote', { v: v.version })); toast.info(t('legal.restored', { v: v.version })) }}
                        className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900"
                      >
                        <RotateCcw className="h-3 w-3" /> {t('legal.restore')}
                      </button>
                    )}
                  </div>
                </motion.li>
              )
            })}
          </ol>
        )}
      </aside>
    </div>
  )
}
