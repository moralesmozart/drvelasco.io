import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { LandingContent } from '../lib/types'
import { LandingView } from './Landing'

export interface PreviewMessage { type: 'landing-preview'; content: LandingContent | null; lang: string }

/**
 * Runs inside the admin editor's frame: shows the landing page with the draft texts it receives.
 * Only accepts messages from this same site, and keeps clicks inside the preview.
 */
export default function LandingPreview() {
  const { i18n } = useTranslation()
  const [content, setContent] = useState<LandingContent | null>(null)

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== window.parent) return
      const d = e.data as PreviewMessage
      if (d?.type !== 'landing-preview') return
      setContent(d.content)
      if (d.lang && !i18n.language.startsWith(d.lang)) void i18n.changeLanguage(d.lang)
    }
    window.addEventListener('message', onMsg)
    window.parent?.postMessage({ type: 'landing-preview-ready' }, location.origin)
    // links and buttons don't navigate inside the preview
    const stop = (e: MouseEvent) => { if ((e.target as HTMLElement).closest('a')) e.preventDefault() }
    document.addEventListener('click', stop, true)
    return () => { window.removeEventListener('message', onMsg); document.removeEventListener('click', stop, true) }
  }, [i18n])

  return <LandingView content={content} loading={!content} />
}
