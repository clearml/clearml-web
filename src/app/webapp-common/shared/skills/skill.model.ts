/**
 * Shared skill types for the three skills surfaces (tenant admin, PMC, Customer Hub).
 *
 * Contract source: `server/schema/services/skills.conf` (tenant) and
 * `server/platform_server/schema/services/skills.conf` (PMC) in allegro-engine.
 */

/**
 * Where a skill came from, as the UI labels it.
 *
 * Per the DAG-20102 decision log a managed skill is either **platform** (authored in
 * the Customer Hub, synced through the PMC, assigned to a tenant) or **tenant**
 * (uploaded by the tenant admin into their own tenant). The three built-in skills
 * (`create-app`, `clone-app`, `monitor-app`) ship inside the MCP image and are never
 * managed content, so they never appear in any of these catalogs.
 */
export type SkillTier = 'platform' | 'tenant';

/**
 * The backend answers `platform` / `tenant` as of the tier rename (allegro-engine
 * `1ef04bb8f`), so this is a pass-through today. The pre-rename `base` / `custom`
 * values are kept mapped so a UI build stays compatible with an apiserver that
 * hasn't picked up the rename yet.
 */
const RAW_TIER: Record<string, SkillTier> = {
  platform: 'platform',
  base: 'platform',
  tenant: 'tenant',
  custom: 'tenant'
};

export const normalizeSkillTier = (raw: string): SkillTier => RAW_TIER[raw] ?? 'tenant';

export const SKILL_TIER_LABEL: Record<SkillTier, string> = {
  platform: 'Platform',
  tenant: 'Tenant'
};

/** A catalog entry, as answered by `skills.get_all`. */
export interface Skill {
  name: string;
  description: string;
  version: string;
  tier: SkillTier;
  /**
   * Paths of the auxiliary files shipping with the skill, relative to its root
   * (e.g. `references/api.md`), sorted. A skill's document and its files are one
   * atomic, versioned unit; the contents themselves only travel in the download
   * archive, so this is the package's table of contents, not its payload.
   */
  file_paths: string[];
}

/** `skills.get` — a catalog entry plus the full SKILL.md document. */
export interface SkillWithDocument {
  skill: Skill;
  skill_md: string;
}

/**
 * One entry of `skills.upload` → `installed[]`.
 *
 * `created === false` together with a `previous_version` is the force-override case:
 * an existing skill of the same name was replaced (last write wins), which is the
 * documented update path.
 */
export interface SkillUploadEntry {
  name: string;
  version: string;
  created: boolean;
  previous_version?: string | null;
}

/** A per-file rejection reason, as carried by a rejected upload. */
export interface SkillUploadError {
  file?: string;
  message: string;
}

interface ApiErrorEnvelope {
  error?: {
    meta?: {
      result_msg?: string;
      result_subcode?: number;
      /** Structured per-file violations — one entry per offending file. */
      error_data?: {errors?: {file?: string; msg?: string}[]};
    };
  };
  message?: string;
}

/**
 * Turn a rejected upload into a list the dialog renders verbatim (DAG-20243: "the UI
 * renders the per-skill rejection errors verbatim").
 *
 * Uploads are atomic: one bad file rejects the whole request, and the response carries
 * `meta.error_data.errors` as `{file, msg}` entries alongside the joined summary in
 * `meta.result_msg`. Falls back to the summary, then to a generic message, so a
 * transport-level failure still renders something.
 */
export const parseSkillUploadErrors = (err: unknown): SkillUploadError[] => {
  const envelope = err as ApiErrorEnvelope;
  const perFile = envelope?.error?.meta?.error_data?.errors;
  if (Array.isArray(perFile) && perFile.length > 0) {
    return perFile.map(entry => ({
      file: entry.file,
      message: entry.msg || 'Rejected'
    }));
  }
  const resultMsg = envelope?.error?.meta?.result_msg ?? envelope?.message;
  return [{message: resultMsg || 'Upload failed'}];
};

/**
 * The label the server reports each uploaded file under, in upload order.
 *
 * Mirrors `labelled_parts` in allegro-engine's `bll/skills/skill_document.py`: a name
 * that occurs once is reported as-is, and a repeated one is numbered by upload order —
 * two bare documents report as `SKILL.md #1` and `SKILL.md #2`. This is what lets an
 * error be pinned back on the file row it is about.
 */
export const skillUploadLabels = (files: File[]): string[] => {
  const counts = files.reduce<Record<string, number>>((acc, file) => {
    acc[file.name] = (acc[file.name] ?? 0) + 1;
    return acc;
  }, {});
  const seen: Record<string, number> = {};
  return files.map(file => {
    seen[file.name] = (seen[file.name] ?? 0) + 1;
    return counts[file.name] === 1 ? file.name : `${file.name} #${seen[file.name]}`;
  });
};

/**
 * Upload limits the server documents on `skills.upload`. Checked client-side so an
 * oversized batch fails immediately with a per-file message instead of round-tripping;
 * the server enforces them regardless.
 */
export const SKILL_UPLOAD_MAX_FILES = 20;
export const SKILL_UPLOAD_MAX_FILE_BYTES = 5 * 1024 * 1024;

/**
 * Pre-flight the documented limits, yielding what the server would answer: the same
 * wording, and the same labels for repeated file names.
 */
export const validateSkillUploadFiles = (files: File[]): SkillUploadError[] => {
  const labels = skillUploadLabels(files);
  const errors: SkillUploadError[] = files
    .map((file, i) => ({file, label: labels[i]}))
    .filter(({file}) => file.size > SKILL_UPLOAD_MAX_FILE_BYTES)
    .map(({label}) => ({
      file: label,
      message: `exceeds the ${SKILL_UPLOAD_MAX_FILE_BYTES / (1024 * 1024)} MB per-file limit`
    }));
  if (files.length > SKILL_UPLOAD_MAX_FILES) {
    errors.push({message: `at most ${SKILL_UPLOAD_MAX_FILES} files per upload (${files.length} selected)`});
  }
  return errors;
};

/** Parsed SKILL.md: the YAML frontmatter block and the markdown body after it. */
export interface ParsedSkillMd {
  frontmatter: string | null;
  body: string;
}

const FRONTMATTER = /^﻿?---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

/**
 * Split a SKILL.md into its frontmatter and body.
 *
 * The frontmatter is the single source of truth for a skill's name and version
 * (DAG-20102 versioning model), so the detail view shows it separately rather than
 * letting `marked` swallow it — a leading `---` would otherwise render as a rule.
 */
export const splitSkillMd = (skillMd: string): ParsedSkillMd => {
  const match = FRONTMATTER.exec(skillMd ?? '');
  return match
    ? {frontmatter: match[1], body: (skillMd ?? '').slice(match[0].length)}
    : {frontmatter: null, body: skillMd ?? ''};
};
