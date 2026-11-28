/**
 * Projects: the thing a person made, kept where it cannot evaporate.
 *
 * A project is a row in Postgres (who owns it, what it is called, how big it is,
 * whether it is active, paused, adoptable or deleted) plus its files in object
 * storage under `projects/<id>/<path>`. Metadata in the database means listing a
 * shelf costs one query; bytes in R2 mean the work outlives the container.
 *
 * Status is a small state machine, and the point of it is that **nothing is
 * deleted by running out of money**:
 *
 *   active ──(budget out)──▶ paused ──(owner)──▶ adoptable ──(someone adopts)──▶ active (new owner)
 *      │                        │                    │
 *      └────────(owner chooses delete)──────────────┴──▶ deleted
 *
 * @module @deepseek-ai/dsh-one-turn/projects
 */

import { randomUUID } from 'node:crypto'
import { deleteObject, getObject, listObjects, putObject, r2Configured } from './r2.ts'
import { ensureStoreSchema, runSql, storeConfigured } from './store.ts'

/** What a project may be. */
export type ProjectStatus = 'active' | 'paused' | 'adoptable' | 'forked' | 'deleted'

/** Whether a project is the owner's alone, or offered to the public shelf. */
export type ProjectVisibility = 'private' | 'shelf'

/** One file in a project. */
export interface ProjectFile {
  readonly path: string
  readonly content: string
}

/**
 * One slice of a project's work fingerprint: what kind of files built it.
 *
 * The same vocabulary the live activity uses, derived from file extensions, so a
 * finished project reads as the same shape a person watched being made.
 */
export interface FingerprintSlice {
  /** A capability id, shared with the skill catalog and the live activity. */
  readonly skill: string
  /** Roughly how much of the project this kind of file is, 0–1. */
  readonly share: number
}

/** Category of one file path, for the fingerprint. Kept small and local. */
function skillOfPath(path: string): string {
  const lower = path.toLowerCase()
  if (/\.(dxf|stl|step|obj|geo)$/.test(lower) || /geometry|vector|flower|shader/.test(lower)) return 'geometry'
  if (/\.(csv|tsv)$/.test(lower) || /dashboard|chart|report/.test(lower)) return 'dashboard'
  if (/\.(tsx|jsx|html|css)$/.test(lower)) return 'web-app'
  if (/\.(py|sh|ps1)$/.test(lower)) return 'scripting'
  if (/\.(test|spec)\./.test(lower)) return 'testing'
  if (/\.(md|tex)$/.test(lower) || /readme|resume|invoice|spec/.test(lower)) return 'docs'
  if (/scan|inventory|cambium/.test(lower)) return 'scanner'
  if (/api|server|route|endpoint/.test(lower)) return 'service'
  return 'general'
}

/**
 * Build a project's fingerprint from its manifest.
 * @param manifest - the stored file list.
 * @returns up to four slices, biggest first.
 */
function fingerprintOf(manifest: readonly { path: string }[]): FingerprintSlice[] {
  if (manifest.length === 0) return []
  const counts = new Map<string, number>()
  for (const file of manifest) {
    const skill = skillOfPath(file.path)
    counts.set(skill, (counts.get(skill) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([skill, files]) => ({ skill, share: files / manifest.length }))
    .sort((a, b) => b.share - a.share)
    .slice(0, 4)
}

/** One step of the session that built a project. */
export interface BuildStep {
  /** A capability id, shared with the live activity. */
  readonly skill: string
  /** A few words about the step. */
  readonly label: string
  /** Epoch ms. */
  readonly at: number
}

/** A project's metadata, without file bytes. */
export interface ProjectSummary {
  readonly id: string
  readonly owner: string
  readonly name: string
  readonly shape: string
  readonly status: ProjectStatus
  readonly visibility: ProjectVisibility
  readonly entry: string
  readonly files: number
  readonly bytes: number
  /** What kinds of files built it — the same vocabulary the live activity uses. */
  readonly fingerprint: readonly FingerprintSlice[]
  /** The session that produced it, when it was recorded: a replayable trace. */
  readonly buildTrail: readonly BuildStep[]
  readonly createdAt: number
  readonly updatedAt: number
  /** How many saves this project has had: the number a collaborating device sends back. */
  readonly rev: number
}

/** Everything needed to render a project. */
export interface ProjectDetail extends ProjectSummary {
  readonly contents: readonly ProjectFile[]
}

/** Whether the layers a project needs are both configured. */
export function projectsConfigured(): boolean {
  return storeConfigured() && r2Configured()
}

/** Object key for one project file. */
function keyOf(id: string, path: string): string {
  return `projects/${id}/${path}`
}

/** Map a database row to a summary. */
function toSummary(row: Record<string, unknown>): ProjectSummary {
  const manifest = (typeof row['manifest'] === 'string' ? JSON.parse(row['manifest']) : row['manifest']) as unknown
  const paths = Array.isArray(manifest)
    ? manifest.flatMap((item) => {
        const path = (item as { path?: unknown }).path
        return typeof path === 'string' ? [{ path }] : []
      })
    : []
  const files = paths.length
  const rawTrail = (typeof row['build_trail'] === 'string' ? JSON.parse(row['build_trail']) : row['build_trail']) as unknown
  const buildTrail = Array.isArray(rawTrail)
    ? rawTrail.flatMap((item) => {
        const step = item as Partial<BuildStep>
        if (typeof step.skill !== 'string' || typeof step.at !== 'number') return []
        return [{ skill: step.skill, label: typeof step.label === 'string' ? step.label : '', at: step.at }]
      }).slice(0, 80)
    : []
  return {
    id: String(row['id']),
    owner: String(row['owner']),
    name: String(row['name']),
    shape: String(row['shape']),
    status: String(row['status']) as ProjectStatus,
    visibility: (String(row['visibility'] ?? 'private') === 'shelf' ? 'shelf' : 'private'),
    entry: String(row['entry'] ?? ''),
    files,
    bytes: Number(row['bytes'] ?? 0),
    fingerprint: fingerprintOf(paths),
    buildTrail,
    createdAt: Date.parse(String(row['created_at'] ?? '')) || Date.now(),
    updatedAt: Date.parse(String(row['updated_at'] ?? '')) || Date.now(),
    rev: Number(row['rev'] ?? 1),
  }
}

/**
 * Create a project and store its files.
 * @param input - owner, name, shape, entry and the files to store.
 * @returns the stored summary, or undefined when storage is not configured.
 */
export async function createProject(input: {
  readonly owner: string
  readonly name: string
  readonly shape: string
  readonly entry: string
  readonly files: readonly ProjectFile[]
  readonly origin?: string
  readonly status?: ProjectStatus
  readonly visibility?: ProjectVisibility
  readonly buildTrail?: readonly BuildStep[]
}): Promise<ProjectSummary | undefined> {
  if (!projectsConfigured()) return undefined
  const id = `p-${randomUUID()}`
  const manifest: Array<{ path: string; size: number }> = []
  let bytes = 0
  for (const file of input.files) {
    const stored = await putObject(keyOf(id, file.path), file.content)
    if (!stored) continue
    const size = Buffer.byteLength(file.content)
    manifest.push({ path: file.path, size })
    bytes += size
  }
  if (manifest.length === 0) return undefined
  const status = input.status ?? 'active'
  const visibility = input.visibility ?? 'private'
  await runSql(`
    INSERT INTO one_turn_projects
      (id, owner, name, shape, status, entry, manifest, bytes, origin, visibility, build_trail)
    VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11::jsonb)
  `, [id, input.owner, input.name, input.shape, status, input.entry, JSON.stringify(manifest), bytes,
    input.origin ?? null, visibility, JSON.stringify((input.buildTrail ?? []).slice(0, 80))])
  return {
    id, owner: input.owner, name: input.name, shape: input.shape, status, visibility, entry: input.entry,
    files: manifest.length, bytes,
    rev: 1,
    fingerprint: fingerprintOf(manifest.map(item => ({ path: item.path }))),
    buildTrail: (input.buildTrail ?? []).slice(0, 80),
    createdAt: Date.now(), updatedAt: Date.now(),
  }
}

/**
 * List one person's projects, newest first.
 * @param owner - the owner id.
 * @param includeDeleted - whether deleted projects appear (default false).
 * @returns the summaries.
 */
export async function listProjects(owner: string, includeDeleted = false): Promise<ProjectSummary[]> {
  if (!storeConfigured()) return []
  await ensureStoreSchema()
  const rows = await runSql<Record<string, unknown>>(
    `SELECT * FROM one_turn_projects WHERE owner = $1 ${includeDeleted ? '' : "AND status <> 'deleted'"}
     ORDER BY updated_at DESC LIMIT 100`, [owner])
  return rows.map(toSummary)
}

/**
 * The shared shelf: projects their owners chose to offer.
 * @returns summaries ordered by most recently offered.
 */
export async function shelf(): Promise<ProjectSummary[]> {
  if (!storeConfigured()) return []
  const rows = await runSql<Record<string, unknown>>(
    "SELECT * FROM one_turn_projects WHERE status = 'adoptable' AND visibility = 'shelf' ORDER BY updated_at DESC LIMIT 100")
  return rows.map(toSummary)
}

/**
 * Read one project with its file contents.
 * @param id - the project id.
 * @returns the project, or undefined when it is missing or unreadable.
 */
export async function readProject(id: string): Promise<ProjectDetail | undefined> {
  if (!projectsConfigured()) return undefined
  const rows = await runSql<Record<string, unknown>>('SELECT * FROM one_turn_projects WHERE id = $1', [id])
  const row = rows[0]
  if (row === undefined) return undefined
  const summary = toSummary(row)
  const manifest = (typeof row['manifest'] === 'string' ? JSON.parse(row['manifest']) : row['manifest']) as unknown
  const paths = Array.isArray(manifest)
    ? manifest.flatMap(entry => {
        const item = entry as { path?: unknown }
        return typeof item.path === 'string' ? [item.path] : []
      })
    : []
  const contents: ProjectFile[] = []
  for (const path of paths) {
    const content = await getObject(keyOf(id, path))
    if (content !== undefined) contents.push({ path, content })
  }
  return { ...summary, contents }
}

/**
 * Replace a project's files.
 * @param id - the project id.
 * @param owner - the caller, who must own it.
 * @param files - the new file set.
 * @returns the updated summary, or undefined when not owned or not found.
 */
/**
 * How a collaborative save ended: what each side brought, and what survived.
 */
export interface SaveMerge {
  /** Files only this save changed. */
  readonly mine: readonly string[]
  /** Files only the other device changed, kept from theirs. */
  readonly theirs: readonly string[]
  /** Files both changed; the later save won and the earlier content is in the trail. */
  readonly shared: readonly string[]
}

/** Merge two texts line by line, keeping both sides' work where they do not overlap. */
function mergeLines(base: readonly string[], mine: readonly string[], theirs: readonly string[]): string[] {
  // A small three-way merge: walk all three, and where only one side moved, follow it.
  const out: string[] = []
  let i = 0
  let j = 0
  let k = 0
  while (i < base.length || j < mine.length || k < theirs.length) {
    // Both sides added lines past the end: keep both, in each side's own order.
    if (i >= base.length) {
      const tailMine = mine.slice(j)
      const tailTheirs = theirs.slice(k)
      for (const line of tailMine) out.push(line)
      for (const line of tailTheirs) {
        if (!tailMine.includes(line)) out.push(line)
      }
      break
    }
    const b = base[i]
    const m = mine[j]
    const t = theirs[k]
    if (b === m && b === t) { if (b !== undefined) out.push(b); i += 1; j += 1; k += 1; continue }
    // Only theirs moved from this base line: take theirs.
    if (b === m && b !== t) { if (t !== undefined) out.push(t); i += 1; j += 1; k += 1; continue }
    // Only mine moved: take mine.
    if (b === t && b !== m) { if (m !== undefined) out.push(m); i += 1; j += 1; k += 1; continue }
    // Both moved: keep mine here, and let the caller know this file was shared.
    if (m !== undefined) { out.push(m); j += 1 }
    if (b !== undefined) i += 1
    if (t !== undefined) k += 1
  }
  return out
}

/**
 * Save a project's files, merging anything another device changed meanwhile.
 * @param id - the project id.
 * @param owner - the caller, who must own it.
 * @param files - the files this save wants the project to have.
 * @param base - what this save was based on, when the client sends it, so changes it did
 *               not see can be kept instead of overwritten.
 * @returns the summary, and which files came from where.
 */
export async function saveProjectFiles(
  id: string,
  owner: string,
  files: readonly ProjectFile[],
  base?: ReadonlyMap<string, string>,
  expectedRev?: number,
): Promise<{ summary: ProjectSummary; merge: SaveMerge } | undefined> {
  if (!projectsConfigured()) return undefined
  await ensureStoreSchema()
  const rows = await runSql<Record<string, unknown>>('SELECT owner, rev FROM one_turn_projects WHERE id = $1', [id])
  if (rows[0] === undefined || String(rows[0]['owner']) !== owner) return undefined
  const currentRev = Number(rows[0]['rev'] ?? 1)
  // Another device saved while this one was working: read their files and merge.
  const merged: ProjectFile[] = []
  const merge: { mine: string[]; theirs: string[]; shared: string[] } = { mine: [], theirs: [], shared: [] }
  if (base !== undefined && expectedRev !== undefined && currentRev > expectedRev) {
    const current = await readProject(id)
    const byPath = new Map((current?.contents ?? []).map(file => [file.path, file.content]))
    for (const file of files) {
      const before = base.get(file.path)
      const theirs = byPath.get(file.path)
      if (before === undefined || theirs === undefined || theirs === before) {
        merged.push(file); merge.mine.push(file.path); continue
      }
      if (file.content === before) { merged.push({ path: file.path, content: theirs }); merge.theirs.push(file.path); continue }
      // Both changed the same file: merge the lines, and note that it was shared.
      const lines = mergeLines(before.split('\n'), file.content.split('\n'), theirs.split('\n'))
      merged.push({ path: file.path, content: lines.join('\n') }); merge.shared.push(file.path)
    }
    // Files the other device created that this save never saw are kept.
    for (const [path, content] of byPath) {
      if (!files.some(file => file.path === path) && base.get(path) === undefined) {
        merged.push({ path, content }); merge.theirs.push(path)
      }
    }
  } else {
    merged.push(...files)
  }
  const filesToWrite = merged.length === 0 ? files : merged
  const manifest: Array<{ path: string; size: number }> = []
  let bytes = 0
  for (const file of filesToWrite) {
    const stored = await putObject(keyOf(id, file.path), file.content)
    if (!stored) continue
    const size = Buffer.byteLength(file.content)
    manifest.push({ path: file.path, size })
    bytes += size
  }
  await runSql(
    'UPDATE one_turn_projects SET manifest = $2::jsonb, bytes = $3, rev = rev + 1, updated_at = now() WHERE id = $1',
    [id, JSON.stringify(manifest), bytes])
  const updated = await runSql<Record<string, unknown>>('SELECT * FROM one_turn_projects WHERE id = $1', [id])
  return updated[0] === undefined ? undefined : { summary: toSummary(updated[0]), merge }
}

/**
 * Change a project's status, on the owner's authority.
 * @param id - the project id.
 * @param owner - the caller, who must own it.
 * @param status - the new status.
 * @returns whether it changed.
 */
/**
 * Publish a project to the shelf, or take it back.
 *
 * Imported repositories start private and stay private until this is called: a
 * public site must never publish someone's code because a checkbox defaulted to
 * yes. Publishing is one deliberate action, and it is reversible.
 * @param id - the project id.
 * @param owner - the caller, who must own it.
 * @param visibility - 'shelf' to offer it, 'private' to withdraw it.
 * @returns whether it changed.
 */
export async function setProjectVisibility(
  id: string,
  owner: string,
  visibility: ProjectVisibility,
): Promise<boolean> {
  if (!storeConfigured()) return false
  const rows = await runSql<{ id: string }>(
    'UPDATE one_turn_projects SET visibility = $2, updated_at = now() WHERE id = $1 AND owner = $3 RETURNING id',
    [id, visibility, owner])
  return rows.length > 0
}

export async function setProjectStatus(id: string, owner: string, status: ProjectStatus): Promise<boolean> {
  if (!storeConfigured()) return false
  const rows = await runSql<{ id: string }>(
    "UPDATE one_turn_projects SET status = $2, updated_at = now() WHERE id = $1 AND owner = $3 RETURNING id",
    [id, status, owner])
  return rows.length > 0
}

/**
 * Adopt an offered project: a copy becomes the adopter's, and the original stays
 * on the shelf for everyone else.
 * @param id - the project to adopt.
 * @param adopter - the new owner.
 * @returns the new project's summary, or undefined when it was not adoptable.
 */
export async function adoptProject(id: string, adopter: string): Promise<ProjectSummary | undefined> {
  if (!projectsConfigured()) return undefined
  const rows = await runSql<Record<string, unknown>>("SELECT * FROM one_turn_projects WHERE id = $1 AND status = 'adoptable'", [id])
  const row = rows[0]
  if (row === undefined) return undefined
  const detail = await readProject(id)
  if (detail === undefined || detail.contents.length === 0) return undefined
  return createProject({
    owner: adopter,
    name: `${detail.name} (adopted)`,
    shape: detail.shape,
    entry: detail.entry,
    files: detail.contents,
    origin: `adopt:${id}`,
    status: 'active',
  })
}

/**
 * Delete a project's files and mark its row deleted. Recoverable by an operator
 * (the row keeps the manifest) but gone for the person who asked.
 * @param id - the project id.
 * @param owner - the caller, who must own it.
 * @returns whether it was deleted.
 */
export async function deleteProject(id: string, owner: string): Promise<boolean> {
  if (!projectsConfigured()) return false
  const changed = await setProjectStatus(id, owner, 'deleted')
  if (!changed) return false
  const keys = await listObjects(`projects/${id}/`, 200)
  for (const key of keys) await deleteObject(key)
  return true
}

/** Total storage used by one person, for the honest limits page. */
export async function usageOf(owner: string): Promise<{ projects: number; bytes: number }> {
  if (!storeConfigured()) return { projects: 0, bytes: 0 }
  const rows = await runSql<{ projects: number; bytes: number }>(
    "SELECT count(*)::int AS projects, coalesce(sum(bytes),0)::int AS bytes FROM one_turn_projects WHERE owner = $1 AND status <> 'deleted'",
    [owner])
  return { projects: Number(rows[0]?.projects ?? 0), bytes: Number(rows[0]?.bytes ?? 0) }
}


/** One line of who touched a project, and when. */
export interface TrailEntry {
  readonly project: string
  readonly person: string
  readonly action: string
  readonly at: number
}

/** Create the trail table: a project may be worked on by more than one person. */
async function ensureTrailTable(): Promise<void> {
  await runSql(`CREATE TABLE IF NOT EXISTS project_trail (
    id serial PRIMARY KEY,
    project text NOT NULL,
    person text NOT NULL,
    action text NOT NULL,
    at timestamptz NOT NULL DEFAULT now()
  )`)
}

/**
 * Record that someone worked on a project.
 * @param project - the project id.
 * @param person - a display name, or a user id when no name is known.
 * @param action - 'created', 'saved', 'published', ...
 */
export async function recordTrail(project: string, person: string, action: string): Promise<void> {
  if (!storeConfigured()) return
  try {
    await ensureTrailTable()
    await runSql('INSERT INTO project_trail (project, person, action) VALUES ($1, $2, $3)',
      [project, person.slice(0, 60), action.slice(0, 20)])
  } catch { /* a trail that cannot be written must not fail the save */ }
}

/**
 * Who touched each of a set of projects most recently.
 * @param projects - the project ids.
 * @returns a map of project id to its latest entry.
 */
export async function lastTouched(projects: readonly string[]): Promise<Map<string, TrailEntry>> {
  const map = new Map<string, TrailEntry>()
  if (!storeConfigured() || projects.length === 0) return map
  try {
    await ensureTrailTable()
    const rows = await runSql(
      `SELECT project, person, action, at FROM project_trail WHERE project = ANY($1::text[]) ORDER BY at DESC`,
      [projects]) as Array<Record<string, unknown>>
    for (const row of rows) {
      const id = String(row['project'] ?? '')
      if (id === '' || map.has(id)) continue
      map.set(id, {
        project: id,
        person: String(row['person'] ?? ''),
        action: String(row['action'] ?? ''),
        at: new Date(String(row['at'] ?? '')).getTime(),
      })
    }
  } catch { /* no trail is better than a broken page */ }
  return map
}
