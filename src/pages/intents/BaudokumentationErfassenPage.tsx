import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import { IntentWizardShell } from '@/components/IntentWizardShell';
import { EntitySelectStep } from '@/components/EntitySelectStep';
import { StatusBadge } from '@/components/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  IconBuilding,
  IconCalendar,
  IconCamera,
  IconCheck,
  IconChevronRight,
  IconClipboardList,
  IconFileDescription,
  IconMapPin,
  IconPlus,
  IconRefresh,
} from '@tabler/icons-react';
import { useDashboardData } from '@/hooks/useDashboardData';
import { APP_IDS, LOOKUP_OPTIONS } from '@/types/app';
import { LivingAppsService, extractRecordId, createRecordUrl } from '@/services/livingAppsService';
import type { Auftraege } from '@/types/app';

interface DocEntry {
  aufnahmedatum: string;
  notiz: string;
  fotoName?: string;
}

const STEPS = [
  { label: 'Auftrag wählen' },
  { label: 'Dokumentation' },
  { label: 'Abschluss' },
];

const statusOptions = LOOKUP_OPTIONS['auftraege']?.['status'] ?? [];

function formatWunschtermin(val: string | undefined): string {
  if (!val) return '—';
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return val;
    return format(d, 'dd. MMM yyyy', { locale: de });
  } catch {
    return val;
  }
}

export default function BaudokumentationErfassenPage() {
  const [searchParams] = useSearchParams();
  const { auftraege, kundenMap, loading, error, fetchAll } = useDashboardData();

  // Step state — initialized from URL param
  const urlStep = parseInt(searchParams.get('step') ?? '1', 10);
  const [step, setStep] = useState<number>(isNaN(urlStep) || urlStep < 1 || urlStep > 3 ? 1 : urlStep);

  // Step 1 — selected Auftrag
  const urlAuftragId = searchParams.get('auftragId') ?? '';
  const [selectedAuftragId, setSelectedAuftragId] = useState<string>(urlAuftragId);
  const [selectedAuftrag, setSelectedAuftrag] = useState<Auftraege | null>(null);

  // Step 2 — doc form state
  const today = format(new Date(), 'yyyy-MM-dd');
  const [aufnahmedatum, setAufnahmedatum] = useState<string>(today);
  const [notiz, setNotiz] = useState<string>('');
  const [foto, setFoto] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [sessionEntries, setSessionEntries] = useState<DocEntry[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Step 3 — status update
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [statusUpdated, setStatusUpdated] = useState(false);
  const [done, setDone] = useState(false);

  // When auftraege load, resolve selected auftrag and handle deep-link
  useEffect(() => {
    if (!auftraege.length) return;
    if (selectedAuftragId) {
      const found = auftraege.find(a => a.record_id === selectedAuftragId) ?? null;
      setSelectedAuftrag(found);
      if (found && step === 1) {
        setStep(2);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auftraege, selectedAuftragId]);

  // Keep selectedStatus in sync with auftrag's current status
  useEffect(() => {
    if (selectedAuftrag?.fields.status) {
      setSelectedStatus(selectedAuftrag.fields.status.key);
    }
  }, [selectedAuftrag]);

  const handleSelectAuftrag = (id: string) => {
    const found = auftraege.find(a => a.record_id === id) ?? null;
    setSelectedAuftragId(id);
    setSelectedAuftrag(found);
    setSessionEntries([]);
    setStatusUpdated(false);
    setDone(false);
    setStep(2);
  };

  const handleAddEntry = async () => {
    if (!selectedAuftragId) return;
    setSubmitting(true);
    setSubmitError(null);
    setSuccessMessage(null);
    try {
      const auftragUrl = createRecordUrl(APP_IDS.AUFTRAEGE, selectedAuftragId);
      let fotoUrl: string | undefined;
      if (foto) {
        const { uploadFile } = await import('@/services/livingAppsService');
        fotoUrl = await uploadFile(foto);
      }
      await LivingAppsService.createBaudokumentationEntry({
        auftrag: auftragUrl,
        aufnahmedatum: aufnahmedatum,
        notiz: notiz || undefined,
        foto: fotoUrl,
      });
      setSessionEntries(prev => [
        ...prev,
        { aufnahmedatum, notiz, fotoName: foto?.name },
      ]);
      setSuccessMessage('Eintrag erfasst!');
      setAufnahmedatum(today);
      setNotiz('');
      setFoto(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Fehler beim Speichern.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusUpdate = async () => {
    if (!selectedAuftragId || !selectedStatus) return;
    setStatusUpdating(true);
    try {
      await LivingAppsService.updateAuftraegeEntry(selectedAuftragId, {
        status: selectedStatus,
      });
      setStatusUpdated(true);
      await fetchAll();
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Fehler beim Aktualisieren.');
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleReset = () => {
    setSelectedAuftragId('');
    setSelectedAuftrag(null);
    setSessionEntries([]);
    setAufnahmedatum(today);
    setNotiz('');
    setFoto(null);
    setSelectedStatus('');
    setStatusUpdated(false);
    setDone(false);
    setSubmitError(null);
    setSuccessMessage(null);
    setStep(1);
  };

  // Resolve customer name from Auftrag
  const getKundeName = (auftrag: Auftraege): string => {
    const kundeUrl = auftrag.fields.kunde;
    if (!kundeUrl) return '';
    const kundeId = extractRecordId(kundeUrl);
    if (!kundeId) return '';
    const kunde = kundenMap.get(kundeId);
    if (!kunde) return '';
    const parts = [kunde.fields.vorname, kunde.fields.nachname].filter(Boolean);
    return parts.join(' ') || kunde.fields.firma || '';
  };

  // Auftrag info card shown at top of steps 2+3
  const AuftragInfoCard = () => {
    if (!selectedAuftrag) return null;
    const f = selectedAuftrag.fields;
    const ort = [f.baustelle_strasse, f.baustelle_hausnummer, f.baustelle_plz, f.baustelle_ort]
      .filter(Boolean).join(' ');
    const kundeName = getKundeName(selectedAuftrag);
    return (
      <div className="rounded-xl border bg-secondary/40 p-4 flex flex-col sm:flex-row sm:items-start gap-3 overflow-hidden">
        <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
          <IconBuilding size={18} className="text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-sm truncate">
              {f.auftragstitel || f.auftragsnummer || 'Auftrag'}
            </span>
            {f.status && (
              <StatusBadge statusKey={f.status.key} label={f.status.label} />
            )}
          </div>
          {ort && (
            <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1 truncate">
              <IconMapPin size={11} className="shrink-0" />
              {ort}
            </p>
          )}
          <div className="flex flex-wrap gap-3 mt-1 text-xs text-muted-foreground">
            {f.auftragsnummer && (
              <span>Nr.: <span className="font-medium text-foreground">{f.auftragsnummer}</span></span>
            )}
            {kundeName && (
              <span>Kunde: <span className="font-medium text-foreground">{kundeName}</span></span>
            )}
            {f.wunschtermin && (
              <span className="flex items-center gap-1">
                <IconCalendar size={11} className="shrink-0" />
                {formatWunschtermin(f.wunschtermin)}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <IntentWizardShell
      title="Baudokumentation erfassen"
      subtitle="Wähle einen Auftrag und erfasse Fotos und Notizen direkt vor Ort."
      steps={STEPS}
      currentStep={step}
      onStepChange={setStep}
      loading={loading}
      error={error}
      onRetry={fetchAll}
    >
      {/* ── STEP 1: Auftrag wählen ─────────────────────────────────────── */}
      {step === 1 && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
            <IconClipboardList size={16} className="shrink-0" />
            Wähle den Auftrag aus, für den du Dokumentationen erfassen möchtest.
          </div>
          <EntitySelectStep
            items={auftraege.map(a => {
              const f = a.fields;
              const ort = [f.baustelle_ort].filter(Boolean).join('');
              const statusLabel = f.status?.label ?? '';
              const subtitle = [ort, statusLabel].filter(Boolean).join(' — ');
              return {
                id: a.record_id,
                title: f.auftragstitel || f.auftragsnummer || a.record_id,
                subtitle: subtitle || undefined,
                status: f.status ? { key: f.status.key, label: f.status.label } : undefined,
                stats: f.auftragsnummer
                  ? [{ label: 'Nummer', value: f.auftragsnummer }]
                  : undefined,
                icon: <IconBuilding size={18} className="text-primary" />,
              };
            })}
            onSelect={handleSelectAuftrag}
            searchPlaceholder="Auftrag suchen..."
            emptyIcon={<IconClipboardList size={32} />}
            emptyText="Keine Aufträge gefunden."
          />
        </div>
      )}

      {/* ── STEP 2: Dokumentation erfassen ────────────────────────────── */}
      {step === 2 && (
        <div className="space-y-5">
          <AuftragInfoCard />

          {/* Live counter */}
          <div className="flex items-center gap-2 rounded-xl bg-primary/5 border border-primary/20 px-4 py-3">
            <IconCamera size={18} className="text-primary shrink-0" />
            <span className="text-sm font-medium text-primary">
              {sessionEntries.length === 0
                ? 'Noch keine Einträge erfasst'
                : `${sessionEntries.length} ${sessionEntries.length === 1 ? 'Eintrag erfasst' : 'Einträge erfasst'}`}
            </span>
          </div>

          {/* Form */}
          <div className="rounded-xl border bg-card p-5 space-y-4 overflow-hidden">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <IconFileDescription size={16} className="text-muted-foreground" />
              Neuen Eintrag hinzufügen
            </h3>

            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Aufnahmedatum
              </label>
              <Input
                type="date"
                value={aufnahmedatum}
                onChange={e => setAufnahmedatum(e.target.value)}
                className="w-full"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Notiz zur Aufnahme
              </label>
              <textarea
                value={notiz}
                onChange={e => setNotiz(e.target.value)}
                placeholder="Was wurde dokumentiert? Besonderheiten, Mängelhinweise..."
                rows={3}
                className="w-full min-w-0 rounded-md border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Foto hochladen
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={e => setFoto(e.target.files?.[0] ?? null)}
                className="w-full text-sm text-muted-foreground file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-primary/10 file:text-primary cursor-pointer"
              />
              {foto && (
                <p className="text-xs text-muted-foreground mt-1">
                  Ausgewählt: <span className="font-medium text-foreground">{foto.name}</span>
                </p>
              )}
            </div>

            {submitError && (
              <div className="rounded-lg bg-destructive/10 border border-destructive/20 px-3 py-2 text-sm text-destructive">
                {submitError}
              </div>
            )}

            {successMessage && (
              <div className="rounded-lg bg-green-50 border border-green-200 px-3 py-2 text-sm text-green-700 flex items-center gap-2">
                <IconCheck size={14} className="shrink-0" />
                {successMessage}
              </div>
            )}

            <Button
              onClick={handleAddEntry}
              disabled={submitting || !aufnahmedatum}
              className="w-full"
            >
              {submitting ? (
                <span className="flex items-center gap-2">
                  <IconRefresh size={15} className="animate-spin" />
                  Wird gespeichert...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <IconPlus size={15} />
                  Eintrag hinzufügen
                </span>
              )}
            </Button>
          </div>

          {/* List of session entries */}
          {sessionEntries.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                In dieser Sitzung erfasst
              </h4>
              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                {sessionEntries.map((entry, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border bg-card px-4 py-3 flex items-start gap-3 overflow-hidden"
                  >
                    <div className="w-7 h-7 rounded-full bg-green-100 flex items-center justify-center shrink-0 mt-0.5">
                      <IconCheck size={13} className="text-green-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-muted-foreground">
                        {formatWunschtermin(entry.aufnahmedatum)}
                        {entry.fotoName && (
                          <span className="ml-2 inline-flex items-center gap-1">
                            <IconCamera size={11} />
                            {entry.fotoName}
                          </span>
                        )}
                      </p>
                      {entry.notiz && (
                        <p className="text-sm mt-0.5 line-clamp-2 text-foreground">{entry.notiz}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Navigation */}
          <div className="flex flex-col sm:flex-row gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => setStep(1)}
              className="sm:flex-none"
            >
              Zurück
            </Button>
            <Button
              onClick={() => setStep(3)}
              className="flex-1 flex items-center justify-center gap-2"
            >
              Weiter zur Abschluss
              <IconChevronRight size={15} />
            </Button>
          </div>
        </div>
      )}

      {/* ── STEP 3: Abschluss ─────────────────────────────────────────── */}
      {step === 3 && (
        <div className="space-y-5">
          {done ? (
            <div className="rounded-2xl border bg-card shadow-lg p-8 flex flex-col items-center gap-4 text-center overflow-hidden">
              <div className="w-14 h-14 rounded-2xl bg-green-100 flex items-center justify-center">
                <IconCheck size={28} className="text-green-600" />
              </div>
              <div>
                <h2 className="text-lg font-bold">Baudokumentation erfasst!</h2>
                <p className="text-sm text-muted-foreground mt-1">
                  {sessionEntries.length} {sessionEntries.length === 1 ? 'Eintrag' : 'Einträge'} für{' '}
                  <span className="font-medium text-foreground">
                    {selectedAuftrag?.fields.auftragstitel ||
                      selectedAuftrag?.fields.auftragsnummer ||
                      'den Auftrag'}
                  </span>{' '}
                  gespeichert.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 w-full">
                <Button variant="outline" onClick={handleReset} className="flex-1">
                  Neuen Auftrag dokumentieren
                </Button>
                <a href="#/" className="flex-1">
                  <Button variant="default" className="w-full">
                    Zurück zum Dashboard
                  </Button>
                </a>
              </div>
            </div>
          ) : (
            <>
              <AuftragInfoCard />

              {/* Summary */}
              <div className="rounded-xl border bg-card p-5 space-y-4 overflow-hidden">
                <h3 className="text-sm font-semibold">Zusammenfassung</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-lg bg-secondary/40 px-4 py-3">
                    <p className="text-xs text-muted-foreground">Erfasste Einträge</p>
                    <p className="text-2xl font-bold mt-0.5">{sessionEntries.length}</p>
                  </div>
                  <div className="rounded-lg bg-secondary/40 px-4 py-3">
                    <p className="text-xs text-muted-foreground">Baustelle</p>
                    <p className="text-sm font-semibold mt-0.5 truncate">
                      {selectedAuftrag?.fields.baustelle_ort || '—'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Status update */}
              <div className="rounded-xl border bg-card p-5 space-y-4 overflow-hidden">
                <h3 className="text-sm font-semibold">Auftragsstatus aktualisieren</h3>
                <p className="text-xs text-muted-foreground">
                  Optional: Ändere den Status des Auftrags, falls die Arbeit abgeschlossen ist.
                </p>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                    Neuer Status
                  </label>
                  <select
                    value={selectedStatus}
                    onChange={e => setSelectedStatus(e.target.value)}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {statusOptions.map(opt => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {submitError && (
                  <div className="rounded-lg bg-destructive/10 border border-destructive/20 px-3 py-2 text-sm text-destructive">
                    {submitError}
                  </div>
                )}

                {statusUpdated && (
                  <div className="rounded-lg bg-green-50 border border-green-200 px-3 py-2 text-sm text-green-700 flex items-center gap-2">
                    <IconCheck size={14} className="shrink-0" />
                    Status wurde aktualisiert.
                  </div>
                )}

                <Button
                  variant="outline"
                  onClick={handleStatusUpdate}
                  disabled={
                    statusUpdating ||
                    statusUpdated ||
                    selectedStatus === selectedAuftrag?.fields.status?.key
                  }
                  className="w-full"
                >
                  {statusUpdating ? (
                    <span className="flex items-center gap-2">
                      <IconRefresh size={15} className="animate-spin" />
                      Wird gespeichert...
                    </span>
                  ) : (
                    'Status aktualisieren'
                  )}
                </Button>
              </div>

              {/* Navigation */}
              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                <Button
                  variant="outline"
                  onClick={() => setStep(2)}
                  className="sm:flex-none"
                >
                  Zurück
                </Button>
                <Button
                  onClick={() => setDone(true)}
                  className="flex-1 flex items-center justify-center gap-2"
                >
                  <IconCheck size={15} />
                  Fertig
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </IntentWizardShell>
  );
}
