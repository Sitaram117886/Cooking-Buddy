export type DatabaseErrorCode =
  | 'VALIDATION_ERROR'
  | 'REVISION_CONFLICT'
  | 'SESSION_OWNERSHIP_LOST'
  | 'CONSTRAINT_VIOLATION'
  | 'RECORD_NOT_FOUND'
  | 'STORAGE_QUOTA_EXCEEDED'
  | 'CORRUPTED_RECORD'
  | 'DATABASE_ERROR';

export class DatabaseError extends Error {
  readonly code: DatabaseErrorCode;
  readonly cause?: unknown;

  constructor(code: DatabaseErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = 'DatabaseError';
    this.code = code;
    this.cause = cause;
  }
}

export class ValidationError extends DatabaseError {
  readonly issues: readonly string[];

  constructor(message: string, issues: readonly string[], cause?: unknown) {
    super('VALIDATION_ERROR', message, cause);
    this.name = 'ValidationError';
    this.issues = issues;
  }
}

export class RevisionConflictError extends DatabaseError {
  readonly table: string;
  readonly recordId: string;
  readonly expectedRevision: number;
  readonly actualRevision: number;

  constructor(table: string, recordId: string, expectedRevision: number, actualRevision: number) {
    super(
      'REVISION_CONFLICT',
      `Stale write rejected on ${table} (${recordId}): expected revision ${expectedRevision}, stored revision is ${actualRevision}. Refresh before retrying.`,
    );
    this.name = 'RevisionConflictError';
    this.table = table;
    this.recordId = recordId;
    this.expectedRevision = expectedRevision;
    this.actualRevision = actualRevision;
  }
}

export class SessionOwnershipLostError extends DatabaseError {
  readonly sessionId: string;
  readonly expectedOwnerTabId: string;
  readonly expectedFencingToken: number;
  readonly actualOwnerTabId: string | null;
  readonly actualFencingToken: number | null;

  constructor(params: {
    sessionId: string;
    expectedOwnerTabId: string;
    expectedFencingToken: number;
    actualOwnerTabId: string | null;
    actualFencingToken: number | null;
  }) {
    super(
      'SESSION_OWNERSHIP_LOST',
      `Cooking session ${params.sessionId} ownership lost (expected ${params.expectedOwnerTabId}#${params.expectedFencingToken}, stored ${params.actualOwnerTabId ?? 'none'}#${params.actualFencingToken ?? 0}).`,
    );
    this.name = 'SessionOwnershipLostError';
    this.sessionId = params.sessionId;
    this.expectedOwnerTabId = params.expectedOwnerTabId;
    this.expectedFencingToken = params.expectedFencingToken;
    this.actualOwnerTabId = params.actualOwnerTabId;
    this.actualFencingToken = params.actualFencingToken;
  }
}

export class ConstraintViolationError extends DatabaseError {
  readonly table: string;
  readonly constraint: string;

  constructor(table: string, constraint: string, message: string) {
    super('CONSTRAINT_VIOLATION', message);
    this.name = 'ConstraintViolationError';
    this.table = table;
    this.constraint = constraint;
  }
}

export class RecordNotFoundError extends DatabaseError {
  readonly table: string;
  readonly recordId: string;

  constructor(table: string, recordId: string) {
    super('RECORD_NOT_FOUND', `Record not found in ${table}: ${recordId}`);
    this.name = 'RecordNotFoundError';
    this.table = table;
    this.recordId = recordId;
  }
}

export class StorageQuotaError extends DatabaseError {
  constructor(cause?: unknown) {
    super(
      'STORAGE_QUOTA_EXCEEDED',
      'Local browser storage is full. Your previously saved data was preserved. Export a backup or free browser storage before retrying.',
      cause,
    );
    this.name = 'StorageQuotaError';
  }
}

export class CorruptedRecordError extends DatabaseError {
  readonly table: string;
  readonly recordId: string;

  constructor(table: string, recordId: string, details: string, cause?: unknown) {
    super(
      'CORRUPTED_RECORD',
      `Corrupted record detected in ${table} (${recordId}): ${details}`,
      cause,
    );
    this.name = 'CorruptedRecordError';
    this.table = table;
    this.recordId = recordId;
  }
}

function isQuotaErrorLike(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const candidate = error as {
    name?: unknown;
    message?: unknown;
    inner?: unknown;
    cause?: unknown;
  };
  if (candidate.name === 'QuotaExceededError') {
    return true;
  }
  if (typeof candidate.message === 'string' && candidate.message.toLowerCase().includes('quota')) {
    return true;
  }
  if (candidate.inner && isQuotaErrorLike(candidate.inner)) {
    return true;
  }
  if (candidate.cause && isQuotaErrorLike(candidate.cause)) {
    return true;
  }
  return false;
}

function isWebKitEphemeralBlobErrorLike(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const candidate = error as {
    message?: unknown;
    inner?: unknown;
    cause?: unknown;
  };
  if (
    typeof candidate.message === 'string' &&
    /Error preparing Blob\/File data to be stored in object store/i.test(candidate.message)
  ) {
    return true;
  }
  if (candidate.inner && isWebKitEphemeralBlobErrorLike(candidate.inner)) {
    return true;
  }
  if (candidate.cause && isWebKitEphemeralBlobErrorLike(candidate.cause)) {
    return true;
  }
  return false;
}

export function normalizeDatabaseError(error: unknown): Error {
  if (error instanceof DatabaseError) {
    return error;
  }
  if (isQuotaErrorLike(error)) {
    return new StorageQuotaError(error);
  }
  if (isWebKitEphemeralBlobErrorLike(error)) {
    return new DatabaseError(
      'DATABASE_ERROR',
      "Your browser's Private Browsing mode does not support storing custom cover images locally. Switch to a regular browser window or use Revert to Auto Collage instead.",
      error,
    );
  }
  if (error instanceof Error) {
    return error;
  }
  return new DatabaseError('DATABASE_ERROR', String(error), error);
}
