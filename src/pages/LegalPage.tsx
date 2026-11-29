import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Spinner } from '../components/ui'
import { Markdown } from '../components/Markdown'
import { repo } from '../lib/repo'
import type { LegalSlug } from '../lib/types'
import { FloatingIcons, SiteFooter, SiteHeader, useLanding } from '../site/SiteChrome'

/** Public page for Termos e Condições / Política de Privacidade (always the latest version). */
export default function LegalPage({ slug }: { slug: LegalSlug }) {
  const { t, i18n } = useTranslation()
  const { content } = useLanding()
  const doc = useQuery({ queryKey: ['legal', slug], queryFn: () => repo.getLegalDoc(slug) })
  useEffect(() => { window.scrollTo(0, 0) }, [slug])
  const Icon = slug === 'termos' ? FileText : ShieldCheck

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip bg-[#f5faf8]">
      <SiteHeader brand={content?.brand} />
      <div className="relative flex-1">
        <FloatingIcons dense={false} />
        <main className="relative z-10 mx-auto max-w-3xl px-4 pb-20 pt-28 sm:px-6">
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-care-700">
            <ArrowLeft className="h-4 w-4" /> {t('site.back')}
          </Link>
          {doc.isLoading ? (
            <div className="grid place-items-center py-24"><Spinner /></div>
          ) : !doc.data ? (
            <p className="mt-10 rounded-2xl bg-white/80 p-8 text-center text-slate-500">{t('site.notPublished')}</p>
          ) : (
            <motion.article initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
              className="mt-6 rounded-3xl border border-white/80 bg-white/85 p-6 shadow-[0_20px_60px_-30px_rgba(15,23,42,0.35)] backdrop-blur-xl sm:p-10">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-care-50 text-care-700"><Icon className="h-6 w-6" /></span>
              <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{doc.data.title}</h1>
              <p className="mt-2 text-sm text-slate-500">
                {t('site.updated', { date: new Date(doc.data.created_at).toLocaleDateString(i18n.language, { dateStyle: 'long' }) })}
                {' · '}{t('site.version', { v: doc.data.version })}
              </p>
              <hr className="my-6 border-slate-100" />
              <Markdown source={doc.data.content} />
            </motion.article>
          )}
        </main>
      </div>
      <SiteFooter content={content} />
    </div>
  )
}
