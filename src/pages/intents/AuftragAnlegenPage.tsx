import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { IntentWizardShell } from '@/components/IntentWizardShell';
import { EntitySelectStep } from '@/components/EntitySelectStep';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  IconUser,
  IconBuildingCommunity,
  IconHelmet,
  IconCalendarEvent,
  IconCheck,
  IconPlus,
  IconArrowLeft,
  IconArrowRight,
  IconClipboardList,
} from '@tabler/icons-react';
import type { Kunden, Monteure } from '@/types/app';
import { APP_IDS, LOOKUP_OPTIONS } from '@/types/app';
import {
  LivingAppsService,
  createRecordUrl,
} from '@/services/livingAppsService';

const STEPS = [
  { label: 'Kunde' },
  { label: 'Auftragsdaten' },
  { label: 'Monteur & Termin' },
  { label: 'Zusammenfassung' },
];

const statusOptions = LOOKUP_OPTIONS['auftraege']?.['status'] ?? [];
const defaultStatus =
  statusOptions.find((o) => o.key === 'offen')?.key ??
  statusOptions[0]?.key ??
  'offen';

// ---------------------------------------------------------------------------
// Step 1 — Inline "neuer Kunde" mini-form
// ---------------------------------------------------------------------------
interface NewKundeFormState {
  vorname: string;
  nachname: string;
  firma: string;
  telefon: string;
  email: string;
}

interface Step1Props {
  kunden: Kunden[];
  onSelect: (id: string) => void;
  onKundeCreated: (id: string, kunden: Kunden[]) => void;
}

function Step1KundeAuswaehlen({ kunden, onSelect, onKundeCreated }: Step1Props) {
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState<NewKundeFormState>({
    vorname: '',
    nachname: '',
    firma: '',
    telefon: '',
    email: '',
  });

  const handleCreate = async () => {
    if (!form.vorname.trim() || !form.nachname.trim()) {
      setFormError('Vorname und Nachname sind erforderlich.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const result = await LivingAppsService.createKundenEntry({
        vorname: form.vorname.trim(),
        nachname: form.nachname.trim(),
        firma: form.firma.trim() || undefined,
        telefon: form.telefon.trim() || undefined,
        email: form.email.trim() || undefined,
      });
      // Refresh kunden list and auto-select new record
      const updatedKunden = await LivingAppsService.getKunden();
      // The API returns the new record — extract the record_id
      const newId: string =
        result?.record_id ??
        (result && typeof result === 'object' && 'id' in result
          ? (result as { id: string }).id
          : '');
      onKundeCreated(newId, updatedKunden);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Fehler beim Speichern.'
      );
    } finally {
      setSaving(false);
    }
  };

  const field = (
    key: keyof NewKundeFormState,
    label: string,
    type: string = 'text',
    required = false
  ) => (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`new-kunde-${key}`} className="text-sm font-medium">
        {label}
        {required && <span className="text-destructive ml-0.5">*</span>}
      </Label>
      <Input
        id={`new-kunde-${key}`}
        type={type}
        value={form[key]}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        className="w-full"
        disabled={saving}
      />
    </div>
  );

  return (
    <div className="space-y-4">
      <EntitySelectStep
        items={kunden.map((k) => ({
          id: k.record_id,
          title:
            [k.fields.vorname, k.fields.nachname].filter(Boolean).join(' ') ||
            '(Kein Name)',
          subtitle: k.fields.firma || k.fields.ort || undefined,
          icon: <IconUser size={18} className="text-primary" />,
        }))}
        onSelect={onSelect}
        searchPlaceholder="Kunde suchen..."
        emptyIcon={<IconUser size={32} />}
        emptyText="Kein Kunde gefunden."
        createLabel="Neuen Kunden anlegen"
        onCreateNew={() => setShowForm((v) => !v)}
      />

      {showForm && (
        <div className="rounded-2xl border bg-card p-5 space-y-4 shadow-sm">
          <h3 className="font-semibold text-base">Neuen Kunden anlegen</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {field('vorname', 'Vorname', 'text', true)}
            {field('nachname', 'Nachname', 'text', true)}
            {field('firma', 'Firma')}
            {field('telefon', 'Telefon', 'tel')}
            {field('email', 'E-Mail', 'email')}
          </div>
          {formError && (
            <p className="text-sm text-destructive">{formError}</p>
          )}
          <div className="flex gap-2 pt-1">
            <Button
              variant="outline"
              onClick={() => {
                setShowForm(false);
                setFormError(null);
              }}
              disabled={saving}
              className="flex-1"
            >
              Abbrechen
            </Button>
            <Button onClick={handleCreate} disabled={saving} className="flex-1">
              {saving ? 'Wird gespeichert...' : 'Kunden anlegen & auswählen'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 2 — Auftragsdaten (inline form)
// ---------------------------------------------------------------------------
interface AuftragFormState {
  auftragstitel: string;
  auftragsnummer: string;
  arbeitsbeschreibung: string;
  baustelle_strasse: string;
  baustelle_hausnummer: string;
  baustelle_plz: string;
  baustelle_ort: string;
}

interface Step2Props {
  data: AuftragFormState;
  onChange: (data: AuftragFormState) => void;
  onBack: () => void;
  onNext: () => void;
}

function Step2Auftragsdaten({ data, onChange, onBack, onNext }: Step2Props) {
  const [touched, setTouched] = useState(false);
  const valid = data.auftragstitel.trim().length > 0;

  const set = (key: keyof AuftragFormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    onChange({ ...data, [key]: e.target.value });

  const textInput = (
    key: keyof AuftragFormState,
    label: string,
    required = false
  ) => (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`auftrag-${key}`} className="text-sm font-medium">
        {label}
        {required && <span className="text-destructive ml-0.5">*</span>}
      </Label>
      <Input
        id={`auftrag-${key}`}
        type="text"
        value={data[key]}
        onChange={set(key)}
        className="w-full"
      />
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Auftragsinfos */}
      <div className="rounded-2xl border bg-card p-5 space-y-4">
        <div className="flex items-center gap-2 mb-1">
          <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
            <IconClipboardList size={16} className="text-primary" />
          </div>
          <h3 className="font-semibold text-base">Auftragsinformationen</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {textInput('auftragstitel', 'Auftragstitel', true)}
          {textInput('auftragsnummer', 'Auftragsnummer')}
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="auftrag-arbeitsbeschreibung" className="text-sm font-medium">
            Arbeitsbeschreibung
          </Label>
          <textarea
            id="auftrag-arbeitsbeschreibung"
            value={data.arbeitsbeschreibung}
            onChange={set('arbeitsbeschreibung')}
            rows={4}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      </div>

      {/* Baustelle */}
      <div className="rounded-2xl border bg-card p-5 space-y-4">
        <div className="flex items-center gap-2 mb-1">
          <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
            <IconBuildingCommunity size={16} className="text-primary" />
          </div>
          <h3 className="font-semibold text-base">Baustellenadresse</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {textInput('baustelle_strasse', 'Straße')}
          {textInput('baustelle_hausnummer', 'Hausnummer')}
          {textInput('baustelle_plz', 'PLZ')}
          {textInput('baustelle_ort', 'Ort')}
        </div>
      </div>

      {touched && !valid && (
        <p className="text-sm text-destructive">Bitte gib einen Auftragstitel ein.</p>
      )}

      <div className="flex gap-3 pt-1">
        <Button variant="outline" onClick={onBack} className="gap-1.5">
          <IconArrowLeft size={16} />
          Zurück
        </Button>
        <Button
          onClick={() => {
            setTouched(true);
            if (valid) onNext();
          }}
          className="flex-1 gap-1.5"
        >
          Weiter: Monteur & Termin
          <IconArrowRight size={16} />
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 3 — Monteur & Termin
// ---------------------------------------------------------------------------
interface Step3Props {
  monteure: Monteure[];
  selectedMonteurId: string | null;
  wunschtermin: string;
  onSelectMonteur: (id: string) => void;
  onChangeTermin: (val: string) => void;
  onBack: () => void;
  onNext: () => void;
}

function Step3MonteurTermin({
  monteure,
  selectedMonteurId,
  wunschtermin,
  onSelectMonteur,
  onChangeTermin,
  onBack,
  onNext,
}: Step3Props) {
  const selectedMonteur = monteure.find((m) => m.record_id === selectedMonteurId);

  return (
    <div className="space-y-5">
      {/* Monteur auswählen */}
      <div className="rounded-2xl border bg-card p-5 space-y-3">
        <div className="flex items-center gap-2 mb-1">
          <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
            <IconHelmet size={16} className="text-primary" />
          </div>
          <h3 className="font-semibold text-base">Monteur auswählen</h3>
        </div>
        {monteure.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            Keine Monteure gefunden.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {monteure.map((m) => {
              const name =
                [m.fields.monteur_vorname, m.fields.monteur_nachname]
                  .filter(Boolean)
                  .join(' ') || '(Kein Name)';
              const isSelected = m.record_id === selectedMonteurId;
              return (
                <button
                  key={m.record_id}
                  onClick={() => onSelectMonteur(m.record_id)}
                  className={`w-full text-left flex items-center gap-3 p-4 rounded-xl border transition-colors ${
                    isSelected
                      ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                      : 'border-border bg-background hover:bg-accent hover:border-primary/30'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isSelected ? 'bg-primary text-primary-foreground' : 'bg-muted'
                    }`}
                  >
                    {isSelected ? (
                      <IconCheck size={18} stroke={2.5} />
                    ) : (
                      <IconHelmet size={18} className="text-muted-foreground" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-sm truncate">{name}</p>
                    {m.fields.monteur_telefon && (
                      <p className="text-xs text-muted-foreground truncate">
                        {m.fields.monteur_telefon}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Wunschtermin */}
      <div className="rounded-2xl border bg-card p-5 space-y-3">
        <div className="flex items-center gap-2 mb-1">
          <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
            <IconCalendarEvent size={16} className="text-primary" />
          </div>
          <h3 className="font-semibold text-base">Wunschtermin</h3>
        </div>
        <div className="flex flex-col gap-1 max-w-xs">
          <Label htmlFor="wunschtermin" className="text-sm font-medium">
            Datum & Uhrzeit
          </Label>
          <Input
            id="wunschtermin"
            type="datetime-local"
            value={wunschtermin}
            onChange={(e) => onChangeTermin(e.target.value)}
            className="w-full"
          />
        </div>
      </div>

      {/* Live-Vorschau */}
      {(selectedMonteur || wunschtermin) && (
        <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 space-y-2">
          <p className="text-xs font-semibold text-primary uppercase tracking-wide">
            Vorschau
          </p>
          {selectedMonteur && (
            <p className="text-sm">
              <span className="text-muted-foreground">Monteur:</span>{' '}
              <span className="font-medium">
                {[
                  selectedMonteur.fields.monteur_vorname,
                  selectedMonteur.fields.monteur_nachname,
                ]
                  .filter(Boolean)
                  .join(' ')}
              </span>
            </p>
          )}
          {wunschtermin && (
            <p className="text-sm">
              <span className="text-muted-foreground">Termin:</span>{' '}
              <span className="font-medium">
                {new Date(wunschtermin).toLocaleString('de-DE', {
                  weekday: 'short',
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </p>
          )}
        </div>
      )}

      <div className="flex gap-3 pt-1">
        <Button variant="outline" onClick={onBack} className="gap-1.5">
          <IconArrowLeft size={16} />
          Zurück
        </Button>
        <Button onClick={onNext} className="flex-1 gap-1.5">
          Weiter: Zusammenfassung
          <IconArrowRight size={16} />
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 4 — Zusammenfassung & Speichern
// ---------------------------------------------------------------------------
interface Step4Props {
  kunde: Kunden | undefined;
  auftragForm: AuftragFormState;
  monteur: Monteure | undefined;
  wunschtermin: string;
  onBack: () => void;
  onSubmit: () => void;
  submitting: boolean;
  submitError: string | null;
}

function Step4Zusammenfassung({
  kunde,
  auftragForm,
  monteur,
  wunschtermin,
  onBack,
  onSubmit,
  submitting,
  submitError,
}: Step4Props) {
  const kundeName =
    [kunde?.fields.vorname, kunde?.fields.nachname].filter(Boolean).join(' ') ||
    '–';
  const monteurName =
    [monteur?.fields.monteur_vorname, monteur?.fields.monteur_nachname]
      .filter(Boolean)
      .join(' ') || '–';
  const baustelle = [
    auftragForm.baustelle_strasse &&
      `${auftragForm.baustelle_strasse} ${auftragForm.baustelle_hausnummer}`.trim(),
    auftragForm.baustelle_plz &&
      `${auftragForm.baustelle_plz} ${auftragForm.baustelle_ort}`.trim(),
  ]
    .filter(Boolean)
    .join(', ') || '–';

  const termin = wunschtermin
    ? new Date(wunschtermin).toLocaleString('de-DE', {
        weekday: 'long',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '–';

  const rows: { label: string; value: string }[] = [
    { label: 'Kunde', value: kundeName },
    { label: 'Auftragstitel', value: auftragForm.auftragstitel || '–' },
    { label: 'Auftragsnummer', value: auftragForm.auftragsnummer || '–' },
    { label: 'Baustelle', value: baustelle },
    { label: 'Monteur', value: monteurName },
    { label: 'Wunschtermin', value: termin },
  ];

  if (auftragForm.arbeitsbeschreibung) {
    rows.splice(2, 0, {
      label: 'Arbeitsbeschreibung',
      value: auftragForm.arbeitsbeschreibung,
    });
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border bg-card overflow-hidden">
        <div className="px-5 py-4 border-b bg-muted/30">
          <h3 className="font-semibold text-base">Zusammenfassung</h3>
          <p className="text-sm text-muted-foreground mt-0.5">
            Bitte überprüf alle Angaben vor dem Speichern.
          </p>
        </div>
        <dl className="divide-y">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-4 px-5 py-3"
            >
              <dt className="text-sm text-muted-foreground shrink-0 sm:w-40">
                {row.label}
              </dt>
              <dd className="text-sm font-medium text-foreground break-words min-w-0">
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {submitError && (
        <div className="rounded-xl bg-destructive/10 border border-destructive/20 px-4 py-3 text-sm text-destructive">
          {submitError}
        </div>
      )}

      <div className="flex gap-3 pt-1">
        <Button
          variant="outline"
          onClick={onBack}
          disabled={submitting}
          className="gap-1.5"
        >
          <IconArrowLeft size={16} />
          Zurück
        </Button>
        <Button
          onClick={onSubmit}
          disabled={submitting}
          className="flex-1 gap-1.5"
        >
          {submitting ? 'Wird gespeichert...' : 'Auftrag anlegen'}
          {!submitting && <IconCheck size={16} stroke={2.5} />}
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------
export default function AuftragAnlegenPage() {
  const [searchParams] = useSearchParams();

  // Data state — all hooks BEFORE any early returns
  const [kunden, setKunden] = useState<Kunden[]>([]);
  const [monteure, setMonteure] = useState<Monteure[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  // Wizard step (1-indexed)
  const [step, setStep] = useState<number>(() => {
    const urlStep = parseInt(searchParams.get('step') ?? '', 10);
    return urlStep >= 1 && urlStep <= 4 ? urlStep : 1;
  });

  // Step 1 — Kunde
  const [selectedKundeId, setSelectedKundeId] = useState<string | null>(() => {
    return searchParams.get('kundeId') ?? null;
  });

  // Step 2 — Auftragsdaten
  const [auftragForm, setAuftragForm] = useState<AuftragFormState>({
    auftragstitel: '',
    auftragsnummer: '',
    arbeitsbeschreibung: '',
    baustelle_strasse: '',
    baustelle_hausnummer: '',
    baustelle_plz: '',
    baustelle_ort: '',
  });

  // Step 3 — Monteur & Termin
  const [selectedMonteurId, setSelectedMonteurId] = useState<string | null>(null);
  const [wunschtermin, setWunschtermin] = useState('');

  // Step 4 — Submit
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successTitle, setSuccessTitle] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setError(null);
    try {
      const [kundenData, monteureData] = await Promise.all([
        LivingAppsService.getKunden(),
        LivingAppsService.getMonteure(),
      ]);
      setKunden(kundenData);
      setMonteure(monteureData);
    } catch (err) {
      setError(
        err instanceof Error ? err : new Error('Fehler beim Laden der Daten.')
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSubmit = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const fields: Record<string, unknown> = {
        auftragstitel: auftragForm.auftragstitel.trim(),
        status: defaultStatus,
      };
      if (auftragForm.auftragsnummer.trim())
        fields.auftragsnummer = auftragForm.auftragsnummer.trim();
      if (auftragForm.arbeitsbeschreibung.trim())
        fields.arbeitsbeschreibung = auftragForm.arbeitsbeschreibung.trim();
      if (auftragForm.baustelle_strasse.trim())
        fields.baustelle_strasse = auftragForm.baustelle_strasse.trim();
      if (auftragForm.baustelle_hausnummer.trim())
        fields.baustelle_hausnummer = auftragForm.baustelle_hausnummer.trim();
      if (auftragForm.baustelle_plz.trim())
        fields.baustelle_plz = auftragForm.baustelle_plz.trim();
      if (auftragForm.baustelle_ort.trim())
        fields.baustelle_ort = auftragForm.baustelle_ort.trim();
      if (selectedKundeId)
        fields.kunde = createRecordUrl(APP_IDS.KUNDEN, selectedKundeId);
      if (selectedMonteurId)
        fields.monteur = createRecordUrl(APP_IDS.MONTEURE, selectedMonteurId);
      if (wunschtermin)
        // slice to HH:MM — no seconds
        fields.wunschtermin = wunschtermin.slice(0, 16);

      await LivingAppsService.createAuftraegeEntry(fields as Parameters<typeof LivingAppsService.createAuftraegeEntry>[0]);
      setSuccessTitle(auftragForm.auftragstitel.trim());
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Fehler beim Speichern.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setStep(1);
    setSelectedKundeId(null);
    setAuftragForm({
      auftragstitel: '',
      auftragsnummer: '',
      arbeitsbeschreibung: '',
      baustelle_strasse: '',
      baustelle_hausnummer: '',
      baustelle_plz: '',
      baustelle_ort: '',
    });
    setSelectedMonteurId(null);
    setWunschtermin('');
    setSubmitError(null);
    setSuccessTitle(null);
  };

  // Success screen
  if (successTitle !== null) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <a
            href="#/"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors mb-2"
          >
            <IconArrowLeft size={14} className="shrink-0" />
            Zurück zum Dashboard
          </a>
          <h1 className="text-2xl font-bold tracking-tight">Auftrag anlegen</h1>
        </div>
        <div className="rounded-2xl border bg-card p-8 flex flex-col items-center text-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-green-100 flex items-center justify-center">
            <IconCheck size={28} className="text-green-600" stroke={2.5} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground mb-1">
              Auftrag angelegt!
            </h2>
            <p className="text-muted-foreground text-sm max-w-sm">
              Der Auftrag{' '}
              <span className="font-semibold text-foreground">
                &ldquo;{successTitle}&rdquo;
              </span>{' '}
              wurde erfolgreich gespeichert.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 w-full max-w-sm">
            <Button onClick={handleReset} variant="outline" className="flex-1 gap-1.5">
              <IconPlus size={16} />
              Weiteren Auftrag anlegen
            </Button>
            <a href="#/" className="flex-1">
              <Button className="w-full gap-1.5">
                <IconArrowLeft size={16} />
                Zum Dashboard
              </Button>
            </a>
          </div>
        </div>
      </div>
    );
  }

  const selectedKunde = kunden.find((k) => k.record_id === selectedKundeId);
  const selectedMonteur = monteure.find((m) => m.record_id === selectedMonteurId);

  return (
    <IntentWizardShell
      title="Auftrag anlegen"
      subtitle="Neuen Auftrag in 4 Schritten anlegen"
      steps={STEPS}
      currentStep={step}
      onStepChange={setStep}
      loading={loading}
      error={error}
      onRetry={fetchData}
    >
      {/* Step 1 */}
      {step === 1 && (
        <div className="space-y-4">
          <div className="rounded-2xl border bg-card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-primary/10 flex items-center justify-center">
                <IconUser size={16} className="text-primary" />
              </div>
              <h3 className="font-semibold text-base">Kunde auswählen</h3>
            </div>
            <Step1KundeAuswaehlen
              kunden={kunden}
              onSelect={(id) => {
                setSelectedKundeId(id);
                setStep(2);
              }}
              onKundeCreated={(id, updatedKunden) => {
                setKunden(updatedKunden);
                if (id) {
                  setSelectedKundeId(id);
                  setStep(2);
                }
              }}
            />
          </div>
        </div>
      )}

      {/* Step 2 */}
      {step === 2 && (
        <div className="space-y-4">
          {selectedKunde && (
            <div className="rounded-xl border bg-muted/30 px-4 py-3 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <IconUser size={15} className="text-primary" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Ausgewählter Kunde</p>
                <p className="text-sm font-medium truncate">
                  {[selectedKunde.fields.vorname, selectedKunde.fields.nachname]
                    .filter(Boolean)
                    .join(' ')}
                  {selectedKunde.fields.firma && (
                    <span className="text-muted-foreground font-normal">
                      {' · '}
                      {selectedKunde.fields.firma}
                    </span>
                  )}
                </p>
              </div>
            </div>
          )}
          <Step2Auftragsdaten
            data={auftragForm}
            onChange={setAuftragForm}
            onBack={() => setStep(1)}
            onNext={() => setStep(3)}
          />
        </div>
      )}

      {/* Step 3 */}
      {step === 3 && (
        <Step3MonteurTermin
          monteure={monteure}
          selectedMonteurId={selectedMonteurId}
          wunschtermin={wunschtermin}
          onSelectMonteur={setSelectedMonteurId}
          onChangeTermin={setWunschtermin}
          onBack={() => setStep(2)}
          onNext={() => setStep(4)}
        />
      )}

      {/* Step 4 */}
      {step === 4 && (
        <Step4Zusammenfassung
          kunde={selectedKunde}
          auftragForm={auftragForm}
          monteur={selectedMonteur}
          wunschtermin={wunschtermin}
          onBack={() => setStep(3)}
          onSubmit={handleSubmit}
          submitting={submitting}
          submitError={submitError}
        />
      )}
    </IntentWizardShell>
  );
}
