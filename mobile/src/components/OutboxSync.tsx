import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { drainOutbox, nextOutboxRetryDelay, onOutboxChange } from '../services/outbox';
import { getSession, onSessionChange } from '../services/session';
import { isSyncOnline, updateSyncConnectivity } from '../services/syncConnectivity';

/** The OS may suspend the app; the durable queue resumes at next foreground/start. */
export default function OutboxSync() {
  useEffect(() => {
    let active = true;
    let inFlight = false;
    let pendingKick: 'none' | 'respect' | 'ignore' = 'none';
    let backoffTimer: ReturnType<typeof setTimeout> | null = null;
    let retryScheduleSeq = 0;
    let wasBackgrounded = AppState.currentState === 'background';
    const canRun = () => active && AppState.currentState === 'active' && isSyncOnline();

    const clearBackoffTimer = () => {
      if (backoffTimer) {
        clearTimeout(backoffTimer);
        backoffTimer = null;
      }
    };

    const scheduleNextRetry = () => {
      clearBackoffTimer();
      const seq = ++retryScheduleSeq;
      if (!canRun() || inFlight) return;
      void nextOutboxRetryDelay(getSession())
        .then(delay => {
          if (!active || seq !== retryScheduleSeq || inFlight || delay === null || !canRun()) return;
          clearBackoffTimer();
          backoffTimer = setTimeout(() => {
            backoffTimer = null;
            kick(false);
          }, Math.min(Math.max(delay, 0) + 100, 300_000));
        })
        .catch(() => {});
    };

    const kick = (ignoreBackoff = false) => {
      if (!canRun()) return;
      if (inFlight) {
        if (ignoreBackoff) pendingKick = 'ignore';
        else if (pendingKick === 'none') pendingKick = 'respect';
        return;
      }
      inFlight = true;
      retryScheduleSeq += 1;
      clearBackoffTimer();
      void drainOutbox(getSession(), canRun, { respectBackoff: !ignoreBackoff })
        .catch(() => {})
        .finally(() => {
          inFlight = false;
          if (!active) return;
          const next = pendingKick;
          pendingKick = 'none';
          if (next !== 'none' && canRun()) {
            kick(next === 'ignore');
            return;
          }
          scheduleNextRetry();
        });
    };

    const connectivityChanged = (connected: boolean) => {
      if (!active) return;
      const previouslyOnline = isSyncOnline();
      // A self-hosted server may be reachable on a LAN even if the public internet probe fails.
      updateSyncConnectivity(connected);
      kick(!previouslyOnline && isSyncOnline());
    };
    const webConnectivity = () => connectivityChanged(navigator.onLine);
    const web = Platform.OS === 'web' && typeof window !== 'undefined';
    // Some browsers expose navigator.connection but emit only window online/offline events.
    if (web) {
      window.addEventListener('online', webConnectivity);
      window.addEventListener('offline', webConnectivity);
    }
    const syncConnectivity = () => {
      if (web) {
        connectivityChanged(navigator.onLine);
        return;
      }
      void NetInfo.fetch?.()
        .then(state => {
          if (active) connectivityChanged(state.isConnected !== false);
        })
        .catch(() => {});
    };
    const network = NetInfo.addEventListener(state => {
      connectivityChanged(web ? navigator.onLine : state.isConnected !== false);
    });
    const app = AppState.addEventListener('change', state => {
      if (state === 'background') {
        wasBackgrounded = true;
        return;
      }
      if (state === 'active') {
        const returningFromBackground = wasBackgrounded;
        wasBackgrounded = false;
        syncConnectivity();
        // Only bypass retry backoff when returning from true background suspension, not transient iOS inactive sheets.
        kick(returningFromBackground);
      }
    });
    const queue = onOutboxChange(() => kick(false));
    const session = onSessionChange(() => kick(true));
    const timer = setInterval(() => kick(false), 30000);
    syncConnectivity();
    kick(true);
    return () => {
      active = false;
      retryScheduleSeq += 1;
      clearBackoffTimer();
      network();
      app.remove();
      queue();
      session();
      clearInterval(timer);
      if (web) {
        window.removeEventListener('online', webConnectivity);
        window.removeEventListener('offline', webConnectivity);
      }
    };
  }, []);
  return null;
}
