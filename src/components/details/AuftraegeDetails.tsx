import type { Auftraege, Kunden, Monteure, Baudokumentation } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { SatelliteSection } from '@/components/SatelliteSection';

export interface AuftraegeDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Auftraege;
  /** N:1-Ziel „Kunden": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  kundenList: Kunden[];
  /** Klick auf die Kunden-Relation → overlay.push auf dessen Detail. */
  onOpenKunden?: (record: Kunden) => void;
  /** N:1-Ziel „Monteure": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  monteureList: Monteure[];
  /** Klick auf die Monteure-Relation → overlay.push auf dessen Detail. */
  onOpenMonteure?: (record: Monteure) => void;
  /** 1:N „Baudokumentation": VOLLE Liste — der Block filtert auf diesen Record. */
  baudokumentationList: Baudokumentation[];
  /** Zeilen-Klick → overlay.push auf das Baudokumentation-Detail (nie der Edit-Dialog). */
  onOpenBaudokumentation: (record: Baudokumentation) => void;
  /** Kontextuelles „+": öffnet den Baudokumentation-Dialog mit diesem Record vorgesetzt. */
  onAddBaudokumentation: () => void;
}

export function AuftraegeDetails({
  record,
  kundenList,
  onOpenKunden,
  monteureList,
  onOpenMonteure,
  baudokumentationList,
  onOpenBaudokumentation,
  onAddBaudokumentation,
}: AuftraegeDetailsProps) {
  const kundeTarget = kundenList.find(r => r.record_id === extractRecordId(record.fields.kunde));
  const monteurTarget = monteureList.find(r => r.record_id === extractRecordId(record.fields.monteur));
  return (
    <>
      <RecordSection title="Details" cols={2}>
        <RecordField label="Auftragstitel" value={record.fields.auftragstitel} format="text" />
        <RecordField label="Auftragsnummer" value={record.fields.auftragsnummer} format="text" />
        <RecordField label="Straße (Baustelle)" value={record.fields.baustelle_strasse} format="text" />
        <RecordField label="Hausnummer (Baustelle)" value={record.fields.baustelle_hausnummer} format="text" />
        <RecordField label="Postleitzahl (Baustelle)" value={record.fields.baustelle_plz} format="text" />
        <RecordField label="Ort (Baustelle)" value={record.fields.baustelle_ort} format="text" />
        <RecordField label="Standort Baustelle" value={record.fields.baustelle_geo?.info ?? (record.fields.baustelle_geo ? `${record.fields.baustelle_geo.lat}, ${record.fields.baustelle_geo.long}` : null)} />
        <RecordField label="Beschreibung der Arbeiten" value={record.fields.arbeitsbeschreibung} format="longtext" className="md:col-span-2" />
        <RecordField label="Wunschtermin" value={record.fields.wunschtermin} format="datetime" />
        <RecordField label="Auftragsstatus" value={record.fields.status} format="pill" />
      </RecordSection>

      {/* N:1 — verknüpfte Records: IMMER klickbar, nie eine Text-Sackgasse. */}
      <RecordSection title="Verknüpft" cols={2}>
        <RecordRelation
          label="Kunde"
          name={kundeTarget?.fields.vorname ?? '—'}
          meta={[kundeTarget?.fields.telefon, kundeTarget?.fields.email].filter(Boolean).join(' · ') || undefined}
          onClick={kundeTarget && onOpenKunden ? () => onOpenKunden!(kundeTarget!) : undefined}
        />
        <RecordRelation
          label="Monteur"
          name={monteurTarget?.fields.monteur_vorname ?? '—'}
          meta={[monteurTarget?.fields.monteur_telefon, monteurTarget?.fields.monteur_email].filter(Boolean).join(' · ') || undefined}
          onClick={monteurTarget && onOpenMonteure ? () => onOpenMonteure!(monteurTarget!) : undefined}
        />
      </RecordSection>

      <SatelliteSection
        title="Baudokumentation"
        items={baudokumentationList.filter(r => extractRecordId(r.fields.auftrag) === record.record_id)}
        map={r => ({ name: 'Baudokumentation', meta: r.fields.aufnahmedatum })}
        onOpen={onOpenBaudokumentation}
        onAdd={onAddBaudokumentation}
        getKey={r => r.record_id}
      />

      <RecordAttachments appId={APP_IDS.AUFTRAEGE} recordId={record.record_id} />
    </>
  );
}
