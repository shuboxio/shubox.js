export interface FileRules {
  /** Comma separated MIME types, `type/*` wildcards and `.extensions`. Empty allows any. */
  acceptedFiles: string;
  /** In units of 1024 × 1024 bytes. */
  maxFilesize: number;
  /** How many files one batch may hold. */
  maxFiles?: number;
}

/** Why the file may not be uploaded, or `null` if it may. */
export function rejectReason(file: File, rules: FileRules, acceptedInBatch: number): string | null {
  if (rules.maxFilesize && file.size > rules.maxFilesize * 1024 * 1024) {
    return 'File is too big.';
  }

  if (!matches(file, rules.acceptedFiles)) {
    return "You can't upload files of this type.";
  }

  if (rules.maxFiles !== undefined && acceptedInBatch >= rules.maxFiles) {
    return 'You can not upload any more files.';
  }

  return null;
}

function matches(file: File, acceptedFiles: string): boolean {
  const accepted = acceptedFiles
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  if (accepted.length === 0) return true;

  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();

  return accepted.some((entry) => {
    if (entry.startsWith('.')) return name.endsWith(entry);
    if (entry.endsWith('/*')) return type.startsWith(entry.slice(0, -1));
    return type === entry;
  });
}
