import type { Baudokumentation, Auftraege } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { MediaThumbnail } from '@/components/widgets/MediaViewer';

export interface BaudokumentationDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Baudokumentation;
  /** N:1-Ziel „Auftraege": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  auftraegeList: Auftraege[];
  /** Klick auf die Auftraege-Relation → overlay.push auf dessen Detail. */
  onOpenAuftraege?: (record: Auftraege) => void;
}

export function BaudokumentationDetails({
  record,
  auftraegeList,
  onOpenAuftraege,
}: BaudokumentationDetailsProps) {
  const auftragTarget = auftraegeList.find(r => r.record_id === extractRecordId(record.fields.auftrag));
  return (
    <>
      <RecordSection title="Details" cols={2}>
        <RecordField label="Datum der Aufnahme" value={record.fields.aufnahmedatum} format="date" />
        <RecordField label="Foto" className="md:col-span-2">
          {record.fields.foto ? (
            <MediaThumbnail src={record.fields.foto as string} fit="contain" className="max-h-64 w-full rounded-lg" />
          ) : '—'}
        </RecordField>
        <RecordField label="Notiz" value={record.fields.notiz} format="longtext" className="md:col-span-2" />
      </RecordSection>

      {/* N:1 — verknüpfte Records: IMMER klickbar, nie eine Text-Sackgasse. */}
      <RecordSection title="Verknüpft" cols={1}>
        <RecordRelation
          label="Auftrag"
          name={auftragTarget?.fields.auftragstitel ?? '—'}
          meta={[auftragTarget?.fields.auftragsnummer, auftragTarget?.fields.baustelle_strasse].filter(Boolean).join(' · ') || undefined}
          onClick={auftragTarget && onOpenAuftraege ? () => onOpenAuftraege!(auftragTarget!) : undefined}
        />
      </RecordSection>

      <RecordAttachments appId={APP_IDS.BAUDOKUMENTATION} recordId={record.record_id} />
    </>
  );
}
