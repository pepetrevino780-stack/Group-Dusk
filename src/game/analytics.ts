// Analytics with a pluggable sink (CLAUDE.md section 24). Console in dev, no-op in production
// until a backend exists. Never send personal data; keep payloads small and anonymous.
import { CONFIG } from '../config';

export type AnalyticsEvent =
  | 'session_start' | 'tutorial_step' | 'tutorial_skip' | 'tutorial_done' | 'stage_start' | 'stage_finish'
  | 'stage_restart' | 'stage_quit' | 'crash' | 'ad_offer' | 'ad_result' | 'car_buy' | 'upgrade_buy' | 'shop_buy'
  | 'daily_play' | 'challenge_result' | 'career_race' | 'duel' | 'achievement' | 'replay_watch' | 'photo_save' | 'mystery_box';

export type AnalyticsProps = Record<string, string | number | boolean>;
export type AnalyticsSink = (event: AnalyticsEvent, props: AnalyticsProps) => void;

const consoleSink: AnalyticsSink = (event, props) => {
  console.debug('[analytics]', event, props);
};
const noopSink: AnalyticsSink = () => {};

let sink: AnalyticsSink = noopSink;

export function setAnalyticsSink(s: AnalyticsSink): void {
  sink = s;
}

export function useDefaultSink(isDev: boolean): void {
  sink = isDev ? consoleSink : noopSink;
}

export function track(event: AnalyticsEvent, props: AnalyticsProps = {}): void {
  try {
    sink(event, props);
  } catch {
    // analytics must never break the game
  }
}

/** Coarse force bucket for crash events (no raw values needed). */
export function forceBucket(n: number): string {
  if (n < CONFIG.analytics.forceMediumN) return 'light';
  if (n < CONFIG.analytics.forceHeavyN) return 'medium';
  return 'heavy';
}
