import type {
  DatasetManifest,
  DisasterEntry,
  EntityRegistry,
  EventDetail,
  EventIndexItem,
  LocalizationMap,
  SituationEntry,
  SupportedLanguage,
} from '../../shared/types';

const locCache = new Map<SupportedLanguage, LocalizationMap>();
const chunkCache = new Map<string, Record<string, EventDetail>>();
const inflightChunks = new Map<string, Promise<Record<string, EventDetail>>>();

async function fetchJson<T>(relativePath: string): Promise<T> {
  const res = await fetch(relativePath);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${relativePath}: ${res.status} ${res.statusText}`);
  }
  return (await res.json()) as T;
}

export interface CoreDataset {
  manifest: DatasetManifest;
  entities: EntityRegistry;
  eventsIndex: EventIndexItem[];
  situations: SituationEntry[];
  disasters: DisasterEntry[];
}

export async function loadCoreDataset(): Promise<CoreDataset> {
  const [manifest, entities, eventsIndex, situations, disasters] = await Promise.all([
    fetchJson<DatasetManifest>('data/manifest.json'),
    fetchJson<EntityRegistry>('data/entities.json'),
    fetchJson<EventIndexItem[]>('data/events-index.json'),
    fetchJson<SituationEntry[]>('data/situations.json'),
    fetchJson<DisasterEntry[]>('data/disasters.json'),
  ]);
  return { manifest, entities, eventsIndex, situations, disasters };
}

export async function loadLocalization(lang: SupportedLanguage): Promise<LocalizationMap> {
  const cached = locCache.get(lang);
  if (cached) return cached;
  const data = await fetchJson<LocalizationMap>(`data/loc/${lang}.json`);
  locCache.set(lang, data);
  return data;
}

export async function loadEventDetail(chunkId: string, eventId: string): Promise<EventDetail | null> {
  let chunk = chunkCache.get(chunkId);
  if (!chunk) {
    let promise = inflightChunks.get(chunkId);
    if (!promise) {
      promise = fetchJson<Record<string, EventDetail>>(`data/events/${chunkId}.json`).then((data) => {
        chunkCache.set(chunkId, data);
        inflightChunks.delete(chunkId);
        return data;
      });
      inflightChunks.set(chunkId, promise);
    }
    chunk = await promise;
  }
  return chunk[eventId] ?? null;
}
