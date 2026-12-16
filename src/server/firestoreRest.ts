import fs from 'node:fs';
import path from 'node:path';

export type FirestoreScalar = string | number | boolean | null | Date;

interface FirestoreRestValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
  nullValue?: null;
  arrayValue?: { values?: FirestoreRestValue[] };
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
}

interface FirestoreRestDoc {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
  createTime?: string;
  updateTime?: string;
}

export interface FirestoreRestStore {
  getDocument(collectionPath: string, docId: string, idToken: string): Promise<Record<string, unknown> | null>;
  createDocumentWithServerTime(
    collectionPath: string,
    docId: string,
    fields: Record<string, FirestoreScalar>,
    serverTimeFields: string[],
    idToken: string
  ): Promise<void>;
  upsertDocumentWithServerTime(
    collectionPath: string,
    docId: string,
    fields: Record<string, FirestoreScalar>,
    updateMaskFields: string[],
    serverTimeFields: string[],
    idToken: string
  ): Promise<void>;
  deleteDocument(collectionPath: string, docId: string, idToken: string): Promise<void>;
}

let cachedConfig: { projectId: string; firestoreDatabaseId: string } | null = null;

export function getFirebaseConfigIds(): { projectId: string; firestoreDatabaseId: string } {
  if (cachedConfig) return cachedConfig;
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
    projectId?: string;
    firestoreDatabaseId?: string;
  };
  if (!parsed.projectId) {
    throw new Error('Missing projectId in firebase-applet-config.json');
  }
  cachedConfig = {
    projectId: parsed.projectId,
    firestoreDatabaseId: parsed.firestoreDatabaseId || '(default)',
  };
  return cachedConfig;
}

function encodeValue(val: FirestoreScalar): FirestoreRestValue {
  if (val === null) return { nullValue: null };
  if (val instanceof Date) return { timestampValue: val.toISOString() };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  return { stringValue: String(val) };
}

function decodeValue(val: FirestoreRestValue): unknown {
  if ('stringValue' in val) return val.stringValue ?? '';
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue ?? 0);
  if ('doubleValue' in val) return Number(val.doubleValue ?? 0);
  if ('timestampValue' in val) return val.timestampValue ?? '';
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) return (val.arrayValue?.values ?? []).map(decodeValue);
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue?.fields ?? {})) {
      out[k] = decodeValue(v);
    }
    return out;
  }
  return null;
}

function encodeFields(fields: Record<string, FirestoreScalar>): Record<string, FirestoreRestValue> {
  const out: Record<string, FirestoreRestValue> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) {
      out[key] = encodeValue(value);
    }
  }
  return out;
}

function decodeFields(fields?: Record<string, FirestoreRestValue>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields) return out;
  for (const [k, v] of Object.entries(fields)) {
    out[k] = decodeValue(v);
  }
  return out;
}

function buildDocumentsRootPath(): string {
  const { projectId, firestoreDatabaseId } = getFirebaseConfigIds();
  return `projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents`;
}

function buildDatabaseBaseUrl(): string {
  return `https://firestore.googleapis.com/v1/${buildDocumentsRootPath()}`;
}

export class HttpFirestoreRestStore implements FirestoreRestStore {
  async getDocument(
    collectionPath: string,
    docId: string,
    idToken: string
  ): Promise<Record<string, unknown> | null> {
    const url = `${buildDatabaseBaseUrl()}/${collectionPath}/${encodeURIComponent(docId)}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (res.status === 404) {
      return null;
    }
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Firestore GET ${collectionPath}/${docId} failed (${res.status}): ${body}`);
    }
    const doc = (await res.json()) as FirestoreRestDoc;
    return decodeFields(doc.fields);
  }

  async createDocumentWithServerTime(
    collectionPath: string,
    docId: string,
    fields: Record<string, FirestoreScalar>,
    serverTimeFields: string[],
    idToken: string
  ): Promise<void> {
    const docName = `${buildDocumentsRootPath()}/${collectionPath}/${docId}`;
    const url = `${buildDatabaseBaseUrl()}:commit`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        writes: [
          {
            update: {
              name: docName,
              fields: encodeFields(fields),
            },
            updateTransforms: serverTimeFields.map((fieldPath) => ({
              fieldPath,
              setToServerValue: 'REQUEST_TIME',
            })),
            currentDocument: { exists: false },
          },
        ],
      }),
    });
    if (res.status === 409 || res.status === 400) {
      const text = await res.text().catch(() => '');
      if (text.includes('ALREADY_EXISTS') || res.status === 409) {
        const err = new Error('Document already exists.');
        (err as Error & { status?: number }).status = 409;
        throw err;
      }
      throw new Error(`Firestore CREATE ${collectionPath}/${docId} failed (${res.status}): ${text}`);
    }
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Firestore CREATE ${collectionPath}/${docId} failed (${res.status}): ${body}`);
    }
  }

  async upsertDocumentWithServerTime(
    collectionPath: string,
    docId: string,
    fields: Record<string, FirestoreScalar>,
    updateMaskFields: string[],
    serverTimeFields: string[],
    idToken: string
  ): Promise<void> {
    const docName = `${buildDocumentsRootPath()}/${collectionPath}/${docId}`;
    const url = `${buildDatabaseBaseUrl()}:commit`;
    const write: Record<string, unknown> = {
      update: {
        name: docName,
        fields: encodeFields(fields),
      },
      updateTransforms: serverTimeFields.map((fieldPath) => ({
        fieldPath,
        setToServerValue: 'REQUEST_TIME',
      })),
    };
    if (updateMaskFields.length > 0) {
      write.updateMask = { fieldPaths: updateMaskFields };
    }
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ writes: [write] }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Firestore UPSERT ${collectionPath}/${docId} failed (${res.status}): ${body}`);
    }
  }

  async deleteDocument(collectionPath: string, docId: string, idToken: string): Promise<void> {
    const url = `${buildDatabaseBaseUrl()}/${collectionPath}/${encodeURIComponent(docId)}`;
    const res = await fetch(url, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (res.status === 404) return;
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Firestore DELETE ${collectionPath}/${docId} failed (${res.status}): ${body}`);
    }
  }
}
