import { useState, useEffect, useMemo, useCallback } from 'react';
import type { Monteure, Auftraege, Baudokumentation, Kunden } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';

/** Dashboard data + the OPTIMISTIC-WRITE API.
 *
 *  The per-entity setters (`set<Entity>`) are exported for exactly one job:
 *  optimistic updates on drag writes (onEventDrop / onEventResize /
 *  onCardMove). Call the setter FIRST — the bar/card lands instantly — then
 *  fire the PATCH in the background and call `fetchAll()` ONLY in the catch.
 *  Never await the PATCH before updating state (the UI freezes for the full
 *  round-trip on every drag) and never refetch after a successful write.
 *  There is no other mechanism (no `__optimistic`, no `mutate`).
 */
export function useDashboardData() {
  const [monteure, setMonteure] = useState<Monteure[]>([]);
  const [auftraege, setAuftraege] = useState<Auftraege[]>([]);
  const [baudokumentation, setBaudokumentation] = useState<Baudokumentation[]>([]);
  const [kunden, setKunden] = useState<Kunden[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchAll = useCallback(async () => {
    setError(null);
    try {
      const [monteureData, auftraegeData, baudokumentationData, kundenData] = await Promise.all([
        LivingAppsService.getMonteure(),
        LivingAppsService.getAuftraege(),
        LivingAppsService.getBaudokumentation(),
        LivingAppsService.getKunden(),
      ]);
      setMonteure(monteureData);
      setAuftraege(auftraegeData);
      setBaudokumentation(baudokumentationData);
      setKunden(kundenData);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Fehler beim Laden der Daten'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Silent background refresh (no loading state change → no flicker)
  useEffect(() => {
    async function silentRefresh() {
      try {
        const [monteureData, auftraegeData, baudokumentationData, kundenData] = await Promise.all([
          LivingAppsService.getMonteure(),
          LivingAppsService.getAuftraege(),
          LivingAppsService.getBaudokumentation(),
          LivingAppsService.getKunden(),
        ]);
        setMonteure(monteureData);
        setAuftraege(auftraegeData);
        setBaudokumentation(baudokumentationData);
        setKunden(kundenData);
      } catch {
        // silently ignore — stale data is better than no data
      }
    }
    function handleRefresh() { void silentRefresh(); }
    window.addEventListener('dashboard-refresh', handleRefresh);
    return () => window.removeEventListener('dashboard-refresh', handleRefresh);
  }, []);

  const monteureMap = useMemo(() => {
    const m = new Map<string, Monteure>();
    monteure.forEach(r => m.set(r.record_id, r));
    return m;
  }, [monteure]);

  const auftraegeMap = useMemo(() => {
    const m = new Map<string, Auftraege>();
    auftraege.forEach(r => m.set(r.record_id, r));
    return m;
  }, [auftraege]);

  const kundenMap = useMemo(() => {
    const m = new Map<string, Kunden>();
    kunden.forEach(r => m.set(r.record_id, r));
    return m;
  }, [kunden]);

  return { monteure, setMonteure, auftraege, setAuftraege, baudokumentation, setBaudokumentation, kunden, setKunden, loading, error, fetchAll, monteureMap, auftraegeMap, kundenMap };
}