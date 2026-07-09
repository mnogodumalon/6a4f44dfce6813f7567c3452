import type { Monteure, Auftraege } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { SatelliteSection } from '@/components/SatelliteSection';

export interface MonteureDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Monteure;
  /** 1:N „Aufträge": VOLLE Liste — der Block filtert auf diesen Record. */
  auftraegeList: Auftraege[];
  /** Zeilen-Klick → overlay.push auf das Auftraege-Detail (nie der Edit-Dialog). */
  onOpenAuftraege: (record: Auftraege) => void;
  /** Kontextuelles „+": öffnet den Auftraege-Dialog mit diesem Record vorgesetzt. */
  onAddAuftraege: () => void;
}

export function MonteureDetails({
  record,
  auftraegeList,
  onOpenAuftraege,
  onAddAuftraege,
}: MonteureDetailsProps) {
  return (
    <>
      <RecordSection title="Details" cols={2}>
        <RecordField label="Vorname" value={record.fields.monteur_vorname} format="text" />
        <RecordField label="Nachname" value={record.fields.monteur_nachname} format="text" />
        <RecordField label="Telefon" value={record.fields.monteur_telefon} format="text" />
        <RecordField label="E-Mail" value={record.fields.monteur_email} format="email" />
      </RecordSection>

      <SatelliteSection
        title="Aufträge"
        items={auftraegeList.filter(r => extractRecordId(r.fields.monteur) === record.record_id)}
        map={r => ({ name: r.fields.auftragstitel ?? 'Aufträge', meta: r.fields.wunschtermin })}
        onOpen={onOpenAuftraege}
        onAdd={onAddAuftraege}
        getKey={r => r.record_id}
      />

      <RecordAttachments appId={APP_IDS.MONTEURE} recordId={record.record_id} />
    </>
  );
}
