// AUTOMATICALLY GENERATED TYPES - DO NOT EDIT

export type LookupValue = { key: string; label: string };
export type GeoLocation = { lat: number; long: number; info?: string };

export type AttachmentType = 'file' | 'note' | 'url' | 'json';
export interface Attachment {
  id: string;
  type: AttachmentType;
  label: string | null;
  value: string | null;
  active: boolean;
  createdat?: string | null;
  updatedat?: string | null;
}

export interface AttachmentInput {
  type: AttachmentType;
  label?: string;
  value: string;
  active?: boolean;
}

export interface Monteure {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    monteur_vorname?: string;
    monteur_nachname?: string;
    monteur_telefon?: string;
    monteur_email?: string;
  };
}

export interface Auftraege {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    auftragstitel?: string;
    auftragsnummer?: string;
    kunde?: string; // applookup -> URL zu 'Kunden' Record
    baustelle_strasse?: string;
    baustelle_hausnummer?: string;
    baustelle_plz?: string;
    baustelle_ort?: string;
    baustelle_geo?: GeoLocation; // { lat, long, info }
    arbeitsbeschreibung?: string;
    monteur?: string; // applookup -> URL zu 'Monteure' Record
    wunschtermin?: string; // Format: YYYY-MM-DD oder ISO String
    status?: LookupValue;
  };
}

export interface Baudokumentation {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    auftrag?: string; // applookup -> URL zu 'Auftraege' Record
    aufnahmedatum?: string; // Format: YYYY-MM-DD oder ISO String
    foto?: string;
    notiz?: string;
  };
}

export interface Kunden {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    vorname?: string;
    nachname?: string;
    firma?: string;
    telefon?: string;
    email?: string;
    strasse?: string;
    hausnummer?: string;
    plz?: string;
    ort?: string;
  };
}

export const APP_IDS = {
  MONTEURE: '6a4f44c10a9cd6edeaaa163a',
  AUFTRAEGE: '6a4f44c1a438801cfe0368a7',
  BAUDOKUMENTATION: '6a4f44c2c5f423a8d05dd8d7',
  KUNDEN: '6a4f44bdeaad8ddc9eff4bc9',
} as const;


export const LOOKUP_OPTIONS: Record<string, Record<string, {key: string, label: string}[]>> = {
  'auftraege': {
    status: [{ key: "offen", label: "Offen" }, { key: "in_arbeit", label: "In Arbeit" }, { key: "fertig", label: "Fertig" }],
  },
};

export const FIELD_TYPES: Record<string, Record<string, string>> = {
  'monteure': {
    'monteur_vorname': 'string/text',
    'monteur_nachname': 'string/text',
    'monteur_telefon': 'string/tel',
    'monteur_email': 'string/email',
  },
  'auftraege': {
    'auftragstitel': 'string/text',
    'auftragsnummer': 'string/text',
    'kunde': 'applookup/select',
    'baustelle_strasse': 'string/text',
    'baustelle_hausnummer': 'string/text',
    'baustelle_plz': 'string/text',
    'baustelle_ort': 'string/text',
    'baustelle_geo': 'geo',
    'arbeitsbeschreibung': 'string/textarea',
    'monteur': 'applookup/select',
    'wunschtermin': 'date/datetimeminute',
    'status': 'lookup/radio',
  },
  'baudokumentation': {
    'auftrag': 'applookup/select',
    'aufnahmedatum': 'date/date',
    'foto': 'file',
    'notiz': 'string/textarea',
  },
  'kunden': {
    'vorname': 'string/text',
    'nachname': 'string/text',
    'firma': 'string/text',
    'telefon': 'string/tel',
    'email': 'string/email',
    'strasse': 'string/text',
    'hausnummer': 'string/text',
    'plz': 'string/text',
    'ort': 'string/text',
  },
};

export const HUB_TOPOLOGY: Record<string, { field: string; entity: string }[]> = {
};

type StripLookup<T> = {
  [K in keyof T]: T[K] extends LookupValue | undefined ? string | LookupValue | undefined
    : T[K] extends LookupValue[] | undefined ? string[] | LookupValue[] | undefined
    : T[K];
};

// Helper Types for creating new records (lookup fields as plain strings for API)
export type CreateMonteure = StripLookup<Monteure['fields']>;
export type CreateAuftraege = StripLookup<Auftraege['fields']>;
export type CreateBaudokumentation = StripLookup<Baudokumentation['fields']>;
export type CreateKunden = StripLookup<Kunden['fields']>;