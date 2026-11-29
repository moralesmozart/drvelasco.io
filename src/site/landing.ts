import {
  Award, Clock, FileCheck, Globe, GraduationCap, Handshake, HeartHandshake, HeartPulse, Plane, ShieldCheck, Sparkles, Stethoscope, Users,
  type LucideIcon,
} from 'lucide-react'
import type { LandingContent } from '../lib/types'

/** Icons available for the highlight blocks (key stored in the database → icon) */
export const BLOCK_ICONS: Record<string, LucideIcon> = {
  shield: ShieldCheck, graduation: GraduationCap, handshake: Handshake, heart: HeartPulse, care: HeartHandshake,
  stethoscope: Stethoscope, award: Award, clock: Clock, globe: Globe, users: Users, plane: Plane, file: FileCheck, sparkles: Sparkles,
}

/** Texts for one language: Spanish overrides Portuguese item by item, falling back to Portuguese. */
export function resolveLanding(c: LandingContent | null | undefined, lang: string): LandingContent | null {
  if (!c) return null
  const es = lang.startsWith('es') ? c.es : undefined
  if (!es) return c
  const pick = (a?: string, b?: string) => (a && a.trim() ? a : b)
  return {
    ...c,
    tagline: pick(es.tagline, c.tagline),
    mission: pick(es.mission, c.mission),
    steps_title: pick(es.steps_title, c.steps_title),
    cta: pick(es.cta, c.cta),
    cta_hint: pick(es.cta_hint, c.cta_hint),
    blocks: c.blocks.map((b, i) => ({ ...b, title: pick(es.blocks?.[i]?.title, b.title)!, text: pick(es.blocks?.[i]?.text, b.text)! })),
    steps: c.steps.map((s, i) => ({ ...s, title: pick(es.steps?.[i]?.title, s.title)!, text: pick(es.steps?.[i]?.text, s.text) })),
  }
}

export const emptyLanding = (): LandingContent => ({
  brand: '', tagline: '', blocks: [], mission: '', steps_title: '', steps: [], cta: '', cta_hint: '', es: {},
})
