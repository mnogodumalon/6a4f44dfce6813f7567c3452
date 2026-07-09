import { useDashboardData } from '@/hooks/useDashboardData';
import { enrichAuftraege, enrichBaudokumentation } from '@/lib/enrich';
import type { EnrichedAuftraege } from '@/types/enriched';
import type { Auftraege, Baudokumentation, Kunden, Monteure } from '@/types/app';
import { APP_IDS, LOOKUP_OPTIONS } from '@/types/app';
import { LivingAppsService, extractRecordId, createRecordUrl } from '@/services/livingAppsService';
import { formatDate, formatDateTime, lookupKey } from '@/lib/formatters';
import { useState, useMemo, useCallback } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import {
  IconAlertCircle, IconTool, IconRefresh, IconCheck, IconCalendarEvent,
  IconUsers, IconClipboardList, IconMapPin, IconPhone, IconAlertTriangle,
  IconPlus, IconHammer,
} from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { DashboardGrid } from '@/components/DashboardGrid';
import { WorkList } from '@/components/WorkList';
import { HeroBanner } from '@/components/HeroBanner';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { KanbanWidget } from '@/components/widgets/KanbanWidget';
import {
  RecordOverlayHost,
  RecordHeader,
  RecordKeyFacts,
  useRecordOverlayStack,
} from '@/components/widgets/RecordView';
import { AuftraegeDetails } from '@/components/details/AuftraegeDetails';
import { BaudokumentationDetails } from '@/components/details/BaudokumentationDetails';
import { KundenDetails } from '@/components/details/KundenDetails';
import { MonteureDetails } from '@/components/details/MonteureDetails';
import { AuftraegeDialog } from '@/components/dialogs/AuftraegeDialog';
import { BaudokumentationDialog } from '@/components/dialogs/BaudokumentationDialog';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import { useClock, gruss, namen, undoToast } from '@/lib/polish';
import { format, startOfWeek, endOfWeek, isAfter, isBefore, parseISO } from 'date-fns';
import { de } from 'date-fns/locale';

const APPGROUP_ID = '6a4f44dfce6813f7567c3452';
const REPAIR_ENDPOINT = '/claude/build/repair';

type OverlayItem =
  | { type: 'auftrag'; id: string }
  | { type: 'baudokumentation'; id: string }
  | { type: 'kunde'; id: string }
  | { type: 'monteur'; id: string };

const STATUS_COLUMNS = (LOOKUP_OPTIONS['auftraege']?.['status'] ?? []).map(o => ({
  key: o.key,
  label: o.label,
  tone: (o.key === 'fertig' ? 'success' : o.key === 'in_arbeit' ? 'primary' : 'default') as 'success' | 'primary' | 'default',
}));

export default function DashboardOverview() {
  const {
    monteure, auftraege, baudokumentation, kunden,
    setAuftraege,
    monteureMap, auftraegeMap, kundenMap,
    loading, error, fetchAll,
  } = useDashboardData();

  const clock = useClock();

  // ALL hooks before early returns
  const overlay = useRecordOverlayStack<OverlayItem>();

  const [auftraegeDialogOpen, setAuftraegeDialogOpen] = useState(false);
  const [editingAuftrag, setEditingAuftrag] = useState<EnrichedAuftraege | null>(null);
  const [newAuftragStatus, setNewAuftragStatus] = useState<string | undefined>(undefined);

  const [baudokDialogOpen, setBaudokDialogOpen] = useState(false);
  const [prefillAuftragId, setPrefillAuftragId] = useState<string | undefined>(undefined);

  const enrichedAuftraege = useMemo(
    () => enrichAuftraege(auftraege, { kundenMap, monteureMap }),
    [auftraege, kundenMap, monteureMap],
  );

  const enrichedBaudokumentation = useMemo(
    () => enrichBaudokumentation(baudokumentation, { auftraegeMap }),
    [baudokumentation, auftraegeMap],
  );

  const today = format(clock, 'yyyy-MM-dd');
  const weekStart = startOfWeek(clock, { locale: de });
  const weekEnd = endOfWeek(clock, { locale: de });

  const dieseWoche = useMemo(
    () =>
      enrichedAuftraege.filter(a => {
        if (!a.fields.wunschtermin) return false;
        try {
          const d = parseISO(a.fields.wunschtermin);
          return !isBefore(d, weekStart) && !isAfter(d, weekEnd);
        } catch { return false; }
      }),
    [enrichedAuftraege, weekStart, weekEnd],
  );

  const ueberfaellig = useMemo(
    () =>
      enrichedAuftraege.filter(a => {
        const st = lookupKey(a.fields.status);
        if (st === 'fertig') return false;
        if (!a.fields.wunschtermin) return false;
        try {
          return isBefore(parseISO(a.fields.wunschtermin), parseISO(today));
        } catch { return false; }
      }),
    [enrichedAuftraege, today],
  );

  const offen = useMemo(
    () => enrichedAuftraege.filter(a => lookupKey(a.fields.status) === 'offen'),
    [enrichedAuftraege],
  );

  const inArbeit = useMemo(
    () => enrichedAuftraege.filter(a => lookupKey(a.fields.status) === 'in_arbeit'),
    [enrichedAuftraege],
  );

  // Monteure diese Woche (Aufträge mit zugewiesenem Monteur in dieser Woche)
  const monteureThisWeek = useMemo(() => {
    const map = new Map<string, { monteur: Monteure; auftraege: EnrichedAuftraege[] }>();
    dieseWoche.forEach(a => {
      const mId = extractRecordId(a.fields.monteur);
      if (!mId) return;
      const m = monteureMap.get(mId);
      if (!m) return;
      if (!map.has(mId)) map.set(mId, { monteur: m, auftraege: [] });
      map.get(mId)!.auftraege.push(a);
    });
    return Array.from(map.values());
  }, [dieseWoche, monteureMap]);

  const advanceStatus = useCallback(
    async (auftrag: EnrichedAuftraege) => {
      const currentKey = lookupKey(auftrag.fields.status);
      const nextKey =
        currentKey === 'offen' ? 'in_arbeit'
        : currentKey === 'in_arbeit' ? 'fertig'
        : null;
      if (!nextKey) return;

      const prev = auftrag.fields.status;
      setAuftraege(prev =>
        prev.map(a =>
          a.record_id === auftrag.record_id
            ? { ...a, fields: { ...a.fields, status: STATUS_COLUMNS.find(c => c.key === nextKey) || a.fields.status } }
            : a,
        ),
      );

      undoToast(
        `Auftrag "${auftrag.fields.auftragstitel ?? ''}" → ${STATUS_COLUMNS.find(c => c.key === nextKey)?.label ?? nextKey}`,
        async () => {
          await LivingAppsService.updateAuftraegeEntry(auftrag.record_id, { status: prev });
          fetchAll();
        },
      );

      LivingAppsService.updateAuftraegeEntry(auftrag.record_id, { status: nextKey }).catch(() =>
        fetchAll(),
      );
    },
    [setAuftraege, fetchAll],
  );

  const handleCardMove = useCallback(
    async (cardId: string, newColumn: string) => {
      const id = cardId.split(':')[1];
      const auftrag = auftraege.find(a => a.record_id === id);
      if (!auftrag) return;

      const prev = auftrag.fields.status;
      setAuftraege(prev =>
        prev.map(a =>
          a.record_id === id
            ? { ...a, fields: { ...a.fields, status: STATUS_COLUMNS.find(c => c.key === newColumn) || a.fields.status } }
            : a,
        ),
      );

      undoToast(
        `Status geändert → ${STATUS_COLUMNS.find(c => c.key === newColumn)?.label ?? newColumn}`,
        async () => {
          await LivingAppsService.updateAuftraegeEntry(id, { status: prev });
          fetchAll();
        },
      );

      LivingAppsService.updateAuftraegeEntry(id, { status: newColumn }).catch(() => fetchAll());
    },
    [auftraege, setAuftraege, fetchAll],
  );

  const openAuftragDetail = useCallback(
    (r: Auftraege | EnrichedAuftraege) => overlay.replace({ type: 'auftrag', id: r.record_id }),
    [overlay],
  );

  const currentAuftrag = useMemo(
    () =>
      overlay.top?.type === 'auftrag'
        ? auftraege.find(a => a.record_id === (overlay.top as { type: 'auftrag'; id: string }).id)
        : undefined,
    [overlay.top, auftraege],
  );

  const currentBaudok = useMemo(
    () =>
      overlay.top?.type === 'baudokumentation'
        ? baudokumentation.find(b => b.record_id === (overlay.top as { type: 'baudokumentation'; id: string }).id)
        : undefined,
    [overlay.top, baudokumentation],
  );

  const currentKunde = useMemo(
    () =>
      overlay.top?.type === 'kunde'
        ? kunden.find(k => k.record_id === (overlay.top as { type: 'kunde'; id: string }).id)
        : undefined,
    [overlay.top, kunden],
  );

  const currentMonteur = useMemo(
    () =>
      overlay.top?.type === 'monteur'
        ? monteure.find(m => m.record_id === (overlay.top as { type: 'monteur'; id: string }).id)
        : undefined,
    [overlay.top, monteure],
  );

  if (loading) return <DashboardSkeleton />;
  if (error) return <DashboardError error={error} onRetry={fetchAll} />;

  // Helper: renders the Auftrag overlay content (header + details block)
  function renderAuftragOverlay(auftrag: Auftraege) {
    const statusKey = lookupKey(auftrag.fields.status);
    const nextLabel =
      statusKey === 'offen' ? 'In Arbeit setzen'
      : statusKey === 'in_arbeit' ? 'Als Fertig markieren'
      : null;
    const kundeId = extractRecordId(auftrag.fields.kunde);
    const kundeRec = kundeId ? kunden.find(k => k.record_id === kundeId) : undefined;
    return (
      <>
        <RecordHeader
          title={auftrag.fields.auftragstitel ?? 'Auftrag'}
          subtitle={[auftrag.fields.baustelle_strasse, auftrag.fields.baustelle_hausnummer, auftrag.fields.baustelle_plz, auftrag.fields.baustelle_ort].filter(Boolean).join(' ')}
          meta={auftrag.fields.wunschtermin ? (<span className="flex items-center gap-1 text-sm text-muted-foreground"><IconCalendarEvent size={14} />{formatDateTime(auftrag.fields.wunschtermin)}</span>) : undefined}
          badges={auftrag.fields.status ? (<span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${statusKey === 'fertig' ? 'bg-emerald-100 text-emerald-700' : statusKey === 'in_arbeit' ? 'bg-blue-100 text-blue-700' : 'bg-muted text-muted-foreground'}`}>{auftrag.fields.status?.label ?? statusKey}</span>) : undefined}
          actions={nextLabel ? (<Button size="sm" onClick={() => { const e = enrichedAuftraege.find(a => a.record_id === auftrag.record_id); if (e) advanceStatus(e); }}>{nextLabel}</Button>) : undefined}
        />
        {kundeRec && (<RecordKeyFacts items={[{ label: 'Kunde', value: [kundeRec.fields.vorname, kundeRec.fields.nachname].filter(Boolean).join(' ') || '—', icon: IconUsers }, { label: 'Telefon', value: kundeRec.fields.telefon ?? '—', icon: IconPhone }]} />)}
        <AuftraegeDetails record={auftrag} kundenList={kunden} onOpenKunden={k => overlay.push({ type: 'kunde', id: k.record_id })} monteureList={monteure} onOpenMonteure={m => overlay.push({ type: 'monteur', id: m.record_id })} baudokumentationList={baudokumentation} onOpenBaudokumentation={b => overlay.push({ type: 'baudokumentation', id: b.record_id })} onAddBaudokumentation={() => { setPrefillAuftragId(auftrag.record_id); setBaudokDialogOpen(true); }} />
      </>
    );
  }

  // Context line
  const wochenMonteure = monteureThisWeek.map(m =>
    [m.monteur.fields.monteur_vorname, m.monteur.fields.monteur_nachname].filter(Boolean).join(' '),
  );
  const kontextLine =
    dieseWoche.length > 0
      ? `Diese Woche ${dieseWoche.length} Auftrag${dieseWoche.length !== 1 ? 'aufträge' : ''} — ${wochenMonteure.length > 0 ? `auf der Baustelle: ${namen(wochenMonteure)}` : 'kein Monteur zugewiesen'}.`
      : 'Keine Aufträge diese Woche — guten Start!';

  const kanbanCards = enrichedAuftraege.map(a => ({
    id: `auftrag:${a.record_id}`,
    column: lookupKey(a.fields.status) ?? '',
    title: a.fields.auftragstitel ?? 'Ohne Titel',
    subtitle: (
      <span className="flex flex-col gap-0.5 text-xs text-muted-foreground">
        {a.kundeName && <span>{a.kundeName}</span>}
        {a.fields.baustelle_ort && (
          <span className="flex items-center gap-1">
            <IconMapPin size={11} className="shrink-0" />
            {[a.fields.baustelle_strasse, a.fields.baustelle_hausnummer, a.fields.baustelle_ort]
              .filter(Boolean)
              .join(' ')}
          </span>
        )}
        {a.fields.wunschtermin && (
          <span className="flex items-center gap-1">
            <IconCalendarEvent size={11} className="shrink-0" />
            {formatDateTime(a.fields.wunschtermin)}
          </span>
        )}
      </span>
    ),
    tone: (
      ueberfaellig.some(u => u.record_id === a.record_id) ? 'destructive'
      : lookupKey(a.fields.status) === 'fertig' ? 'success'
      : lookupKey(a.fields.status) === 'in_arbeit' ? 'primary'
      : 'default'
    ) as 'destructive' | 'success' | 'primary' | 'default',
  }));

  return (
    <>
      {/* Page header */}
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {gruss(clock)}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{kontextLine}</p>
        </div>
        <Button
          onClick={() => {
            setEditingAuftrag(null);
            setNewAuftragStatus(undefined);
            setAuftraegeDialogOpen(true);
          }}
          className="shrink-0"
        >
          <IconPlus size={16} className="mr-1 shrink-0" />
          Neuer Auftrag
        </Button>
      </div>

      <DashboardGrid
        variant="wide"
        hero={
          ueberfaellig.length > 0 ? (
            <HeroBanner
              tone="destructive"
              icon={<IconAlertTriangle size={18} />}
              action={{
                label: 'In Arbeit setzen',
                onClick: () => advanceStatus(ueberfaellig[0]),
              }}
            >
              <b>{namen(ueberfaellig.map(u => u.kundeName || u.fields.auftragstitel || ''))}</b>
              {ueberfaellig.length === 1
                ? ` — Termin war ${formatDateTime(ueberfaellig[0].fields.wunschtermin)}.`
                : ` — ${ueberfaellig.length} überfällige Aufträge.`}
            </HeroBanner>
          ) : undefined
        }
        kpis={
          <StatStrip>
            <StatStripItem
              title="Offen"
              value={offen.length}
              icon={<IconClipboardList size={16} />}
              tone={offen.length > 5 ? 'warning' : 'default'}
            />
            <StatStripItem
              title="In Arbeit"
              value={inArbeit.length}
              icon={<IconHammer size={16} />}
              tone={inArbeit.length > 0 ? 'primary' : 'default'}
            />
            <StatStripItem
              title="Diese Woche"
              value={dieseWoche.length}
              icon={<IconCalendarEvent size={16} />}
              tone="default"
            />
            <StatStripItem
              title="Monteure aktiv"
              value={monteureThisWeek.length}
              icon={<IconUsers size={16} />}
              tone={monteureThisWeek.length === 0 && dieseWoche.length > 0 ? 'warning' : 'default'}
            />
          </StatStrip>
        }
        primary={
          <KanbanWidget
            columns={STATUS_COLUMNS}
            cards={kanbanCards}
            onCardClick={card => {
              const id = card.id.split(':')[1];
              overlay.replace({ type: 'auftrag', id });
            }}
            onCardMove={handleCardMove}
            onAddCard={column => {
              setEditingAuftrag(null);
              setNewAuftragStatus(column);
              setAuftraegeDialogOpen(true);
            }}
          />
        }
        aside={
          <>
            <WorkList
              title="Fällig & überfällig"
              icon={<IconAlertCircle size={16} className="text-destructive" />}
              items={[
                ...ueberfaellig.map(a => ({
                  id: a.record_id,
                  title: a.fields.auftragstitel ?? 'Auftrag',
                  secondLine: (
                    <>
                      <span className="font-medium text-destructive">Überfällig</span>
                      {a.kundeName && <span className="text-muted-foreground"> · {a.kundeName}</span>}
                    </>
                  ),
                  action: {
                    label: '→ In Arbeit',
                    onClick: () => advanceStatus(a),
                  },
                })),
                ...dieseWoche
                  .filter(a => !ueberfaellig.some(u => u.record_id === a.record_id))
                  .map(a => ({
                    id: a.record_id,
                    title: a.fields.auftragstitel ?? 'Auftrag',
                    secondLine: (
                      <>
                        <span className="text-muted-foreground">
                          {formatDateTime(a.fields.wunschtermin)}
                        </span>
                        {a.kundeName && (
                          <span className="text-muted-foreground"> · {a.kundeName}</span>
                        )}
                      </>
                    ),
                    action:
                      lookupKey(a.fields.status) !== 'fertig'
                        ? {
                            label: lookupKey(a.fields.status) === 'offen' ? '→ In Arbeit' : '✓ Fertig',
                            onClick: () => advanceStatus(a),
                          }
                        : undefined,
                  })),
              ]}
              onItemClick={id => overlay.replace({ type: 'auftrag', id })}
              empty={{
                text: 'Alle Termine im Zeitplan — kein Handlungsbedarf.',
                action: {
                  label: 'Neuer Auftrag',
                  onClick: () => {
                    setEditingAuftrag(null);
                    setAuftraegeDialogOpen(true);
                  },
                },
              }}
              max={6}
            />
            <WorkList
              title="Monteure diese Woche"
              icon={<IconUsers size={16} className="text-muted-foreground" />}
              items={monteureThisWeek.map(({ monteur, auftraege: mAuftraege }) => ({
                id: monteur.record_id,
                title: [monteur.fields.monteur_vorname, monteur.fields.monteur_nachname]
                  .filter(Boolean)
                  .join(' '),
                secondLine: (
                  <>
                    <span className="text-muted-foreground">
                      {mAuftraege.length} Auftrag{mAuftraege.length !== 1 ? 'aufträge' : ''}
                    </span>
                    {mAuftraege[0]?.fields.baustelle_ort && (
                      <span className="text-muted-foreground"> · {mAuftraege[0].fields.baustelle_ort}</span>
                    )}
                  </>
                ),
                icon: <IconUsers size={14} className="text-muted-foreground" />,
                action: monteur.fields.monteur_telefon
                  ? {
                      label: (
                        <span className="flex items-center gap-1">
                          <IconPhone size={12} />
                          Anrufen
                        </span>
                      ),
                      onClick: () => { window.location.href = `tel:${monteur.fields.monteur_telefon}`; },
                    }
                  : undefined,
              }))}
              onItemClick={id => overlay.replace({ type: 'monteur', id })}
              empty={{
                text: 'Kein Monteur diese Woche eingeplant.',
                action: {
                  label: 'Auftrag anlegen',
                  onClick: () => {
                    setEditingAuftrag(null);
                    setAuftraegeDialogOpen(true);
                  },
                },
              }}
              max={5}
            />
          </>
        }
      />

      {/* Overlay stack — ONE shell for the whole stack */}
      <RecordOverlayHost
        overlay={overlay}
        placement="side"
        size="lg"
        render={() => (
          <>
            {currentAuftrag && renderAuftragOverlay(currentAuftrag)}

            {currentBaudok && (
              <>
                <RecordHeader
                  title={`Baudokumentation ${currentBaudok.fields.aufnahmedatum ? formatDate(currentBaudok.fields.aufnahmedatum) : ''}`}
                  subtitle={enrichedBaudokumentation.find(b => b.record_id === currentBaudok.record_id)?.auftragName}
                />
                <BaudokumentationDetails
                  record={currentBaudok}
                  auftraegeList={auftraege}
                  onOpenAuftraege={a => overlay.push({ type: 'auftrag', id: a.record_id })}
                />
              </>
            )}

            {currentKunde && (
              <>
                <RecordHeader
                  title={[currentKunde.fields.vorname, currentKunde.fields.nachname].filter(Boolean).join(' ') || 'Kunde'}
                  subtitle={currentKunde.fields.firma}
                  meta={
                    currentKunde.fields.telefon ? (
                      <a
                        href={`tel:${currentKunde.fields.telefon}`}
                        className="flex items-center gap-1 text-sm text-primary hover:underline"
                      >
                        <IconPhone size={14} />
                        {currentKunde.fields.telefon}
                      </a>
                    ) : undefined
                  }
                />
                <KundenDetails
                  record={currentKunde}
                  auftraegeList={auftraege}
                  onOpenAuftraege={a => overlay.push({ type: 'auftrag', id: a.record_id })}
                  onAddAuftraege={() => {
                    const kid = currentKunde.record_id;
                    setEditingAuftrag(null);
                    setNewAuftragStatus(undefined);
                    setAuftraegeDialogOpen(true);
                    // prefill kunde via defaultValues handled in dialog
                    void kid;
                  }}
                />
              </>
            )}

            {currentMonteur && (
              <>
                <RecordHeader
                  title={[currentMonteur.fields.monteur_vorname, currentMonteur.fields.monteur_nachname].filter(Boolean).join(' ') || 'Monteur'}
                  meta={
                    currentMonteur.fields.monteur_telefon ? (
                      <a
                        href={`tel:${currentMonteur.fields.monteur_telefon}`}
                        className="flex items-center gap-1 text-sm text-primary hover:underline"
                      >
                        <IconPhone size={14} />
                        {currentMonteur.fields.monteur_telefon}
                      </a>
                    ) : undefined
                  }
                />
                <MonteureDetails
                  record={currentMonteur}
                  auftraegeList={auftraege}
                  onOpenAuftraege={a => overlay.push({ type: 'auftrag', id: a.record_id })}
                  onAddAuftraege={() => {
                    setEditingAuftrag(null);
                    setNewAuftragStatus(undefined);
                    setAuftraegeDialogOpen(true);
                  }}
                />
              </>
            )}
          </>
        )}
        footer={top => {
          if (top.type !== 'auftrag') return undefined;
          const auftrag = auftraege.find(a => a.record_id === top.id);
          if (!auftrag) return undefined;
          const statusKey = lookupKey(auftrag.fields.status);
          const nextLabel =
            statusKey === 'offen' ? 'In Arbeit setzen'
            : statusKey === 'in_arbeit' ? 'Als Fertig markieren'
            : null;
          if (!nextLabel) return undefined;
          const enriched = enrichedAuftraege.find(a => a.record_id === top.id);
          return (
            <Button
              onClick={() => { if (enriched) advanceStatus(enriched); }}
              className="w-full"
            >
              {nextLabel}
            </Button>
          );
        }}
      />

      {/* Dialogs */}
      <AuftraegeDialog
        open={auftraegeDialogOpen}
        onClose={() => { setAuftraegeDialogOpen(false); setEditingAuftrag(null); }}
        onSubmit={async fields => {
          if (editingAuftrag) {
            await LivingAppsService.updateAuftraegeEntry(editingAuftrag.record_id, fields);
          } else {
            await LivingAppsService.createAuftraegeEntry(fields);
          }
          fetchAll();
        }}
        defaultValues={editingAuftrag ? { ...editingAuftrag.fields, status: newAuftragStatus ?? editingAuftrag.fields.status } : newAuftragStatus ? { status: newAuftragStatus } : undefined}
        recordId={editingAuftrag?.record_id}
        kundenList={kunden}
        monteureList={monteure}
        enablePhotoScan={AI_PHOTO_SCAN['Auftraege']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Auftraege']}
      />

      <BaudokumentationDialog
        open={baudokDialogOpen}
        onClose={() => { setBaudokDialogOpen(false); setPrefillAuftragId(undefined); }}
        onSubmit={async fields => {
          await LivingAppsService.createBaudokumentationEntry(fields);
          fetchAll();
        }}
        defaultValues={
          prefillAuftragId
            ? { auftrag: createRecordUrl(APP_IDS.AUFTRAEGE, prefillAuftragId) }
            : undefined
        }
        auftraegeList={auftraege}
        enablePhotoScan={AI_PHOTO_SCAN['Baudokumentation']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Baudokumentation']}
      />
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-9 w-36" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 rounded-2xl" />)}
      </div>
      <Skeleton className="h-96 rounded-2xl" />
    </div>
  );
}

function DashboardError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const [repairing, setRepairing] = useState(false);
  const [repairStatus, setRepairStatus] = useState('');
  const [repairDone, setRepairDone] = useState(false);
  const [repairFailed, setRepairFailed] = useState(false);

  const handleRepair = async () => {
    setRepairing(true);
    setRepairStatus('Reparatur wird gestartet...');
    setRepairFailed(false);

    const errorContext = JSON.stringify({
      type: 'data_loading',
      message: error.message,
      stack: (error.stack ?? '').split('\n').slice(0, 10).join('\n'),
      url: window.location.href,
    });

    try {
      const resp = await fetch(REPAIR_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ appgroup_id: APPGROUP_ID, error_context: errorContext }),
      });

      if (!resp.ok || !resp.body) {
        setRepairing(false);
        setRepairFailed(true);
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const raw of lines) {
          const line = raw.trim();
          if (!line.startsWith('data: ')) continue;
          const content = line.slice(6);
          if (content.startsWith('[STATUS]')) {
            setRepairStatus(content.replace(/^\[STATUS]\s*/, ''));
          }
          if (content.startsWith('[DONE]')) {
            setRepairDone(true);
            setRepairing(false);
          }
          if (content.startsWith('[ERROR]') && !content.includes('Dashboard-Links')) {
            setRepairFailed(true);
          }
        }
      }
    } catch {
      setRepairing(false);
      setRepairFailed(true);
    }
  };

  if (repairDone) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <div className="w-12 h-12 rounded-2xl bg-green-500/10 flex items-center justify-center">
          <IconCheck size={22} className="text-green-500" />
        </div>
        <div className="text-center">
          <h3 className="font-semibold text-foreground mb-1">Dashboard repariert</h3>
          <p className="text-sm text-muted-foreground max-w-xs">Das Problem wurde behoben. Bitte lade die Seite neu.</p>
        </div>
        <Button size="sm" onClick={() => window.location.reload()}>
          <IconRefresh size={14} className="mr-1" />Neu laden
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4">
      <div className="w-12 h-12 rounded-2xl bg-destructive/10 flex items-center justify-center">
        <IconAlertCircle size={22} className="text-destructive" />
      </div>
      <div className="text-center">
        <h3 className="font-semibold text-foreground mb-1">Fehler beim Laden</h3>
        <p className="text-sm text-muted-foreground max-w-xs">
          {repairing ? repairStatus : error.message}
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={onRetry} disabled={repairing}>Erneut versuchen</Button>
        <Button size="sm" onClick={handleRepair} disabled={repairing}>
          {repairing
            ? <span className="inline-block w-3.5 h-3.5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin mr-1" />
            : <IconTool size={14} className="mr-1" />}
          {repairing ? 'Reparatur läuft...' : 'Dashboard reparieren'}
        </Button>
      </div>
      {repairFailed && <p className="text-sm text-destructive">Automatische Reparatur fehlgeschlagen. Bitte kontaktiere den Support.</p>}
    </div>
  );
}
