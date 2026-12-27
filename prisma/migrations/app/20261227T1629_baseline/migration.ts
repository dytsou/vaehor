#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/afb022e70175c7bb4a91aa2276ae498b34fd80a68a905ec26f0d2ddf8fbf1bf8/contract';
import endContract from '../../snapshots/afb022e70175c7bb4a91aa2276ae498b34fd80a68a905ec26f0d2ddf8fbf1bf8/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'ScheduledUploadAdminAlertStatus',
        members: ['OPEN', 'ACKNOWLEDGED', 'RESOLVED'],
      }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'ScheduledUploadAdminEmailStatus',
        members: ['PENDING', 'SENDING', 'SENT', 'FAILED'],
      }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'ScheduledUploadCleanupStatus',
        members: ['NONE', 'PENDING', 'COMPLETE'],
      }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'ScheduledUploadItemKind',
        members: ['FILE', 'FOLDER'],
      }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'ScheduledUploadItemStatus',
        members: ['PENDING', 'STAGING', 'STAGED', 'UPLOADING', 'COMPLETE', 'FAILED'],
      }),
      this.createNativeEnumType({
        schema: 'public',
        typeName: 'ScheduledUploadStatus',
        members: [
          'STAGING',
          'WAITING',
          'RELEASING',
          'PARTIAL',
          'NEEDS_ATTENTION',
          'COMPLETED',
          'CANCELED',
          'ABANDONED',
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Account',
        columns: [
          col('accessToken', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('accessTokenExpiresAt', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('accountId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('idToken', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('password', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('providerId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('refreshToken', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('refreshTokenExpiresAt', 'timestamp(3)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('scope', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'], { name: 'Account_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'ActivityLog',
        columns: [
          col('city', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('country', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('destinationFolder', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('error', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('errorCode', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('ipAddress', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('itemId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('itemName', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('itemSize', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('itemType', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('metadata', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('severity', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('sourcePath', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('targetPath', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('targetUser', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('timestamp', 'float8', { notNull: true, codecRef: { codecId: 'pg/float8@1' } }),
          col('type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userAgent', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('userEmail', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('userRole', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'], { name: 'ActivityLog_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'AdminConfig',
        columns: [
          col('key', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('value', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['key'], { name: 'AdminConfig_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'ProtectedFolder',
        columns: [
          col('createdAt', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('folderId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('password', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'], { name: 'ProtectedFolder_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'ScheduledUpload',
        columns: [
          col('adminAlertLastError', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('adminAlertStatus', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('adminAlertedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('claimedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('cleanupStatus', '"ScheduledUploadCleanupStatus"', {
            notNull: true,
            default: lit('NONE'),
            codecRef: {
              codecId: 'pg/enum@1',
              typeParams: { typeName: 'ScheduledUploadCleanupStatus' },
            },
          }),
          col('completedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('creatorAccessEmail', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('creatorEmail', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('creatorId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('destinationId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('firstWriteAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('firstWriteAttemptAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('itemCount', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('lastErrorCode', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('lastErrorMessage', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('leaseRecoveredAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('leaseRecoveryCount', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('pollerLagMs', 'int8', { codecRef: { codecId: 'pg/int8@1' } }),
          col('releaseLeaseToken', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('releaseLeaseUntil', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('retryAfter', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('roleRevocationCount', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('scheduledAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('scheduledLocalTime', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('scheduledTimeZone', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('scheduledUtcOffset', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('stageCompleteAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('stagedBytes', 'int8', {
            notNull: true,
            default: lit('0'),
            codecRef: { codecId: 'pg/int8@1' },
          }),
          col('status', '"ScheduledUploadStatus"', {
            notNull: true,
            default: lit('STAGING'),
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'ScheduledUploadStatus' } },
          }),
          col('totalBytes', 'int8', {
            notNull: true,
            default: lit('0'),
            codecRef: { codecId: 'pg/int8@1' },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('workerRetryCount', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
        ],
        constraints: [primaryKey(['id'], { name: 'ScheduledUpload_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'ScheduledUploadAdminAlert',
        columns: [
          col('acknowledgedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('acknowledgedByEmail', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('emailAttempts', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('emailLastError', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('emailLeaseToken', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('emailLeaseUntil', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('emailRetryAfter', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('emailStatus', '"ScheduledUploadAdminEmailStatus"', {
            notNull: true,
            default: lit('PENDING'),
            codecRef: {
              codecId: 'pg/enum@1',
              typeParams: { typeName: 'ScheduledUploadAdminEmailStatus' },
            },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('occurrence', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('reasonCode', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('resolvedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('resolvedByEmail', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('scheduleId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('status', '"ScheduledUploadAdminAlertStatus"', {
            notNull: true,
            default: lit('OPEN'),
            codecRef: {
              codecId: 'pg/enum@1',
              typeParams: { typeName: 'ScheduledUploadAdminAlertStatus' },
            },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id'], { name: 'ScheduledUploadAdminAlert_pkey' }),
          checkExpression(
            'ScheduledUploadAdminAlert_emailAttempts_check',
            sql`("emailAttempts" >= 0)`,
          ),
          checkExpression('ScheduledUploadAdminAlert_occurrence_check', sql`(occurrence > 0)`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'ScheduledUploadAttempt',
        columns: [
          col('errorCode', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('errorMessage', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('finishedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('itemId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('kind', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('retryAfter', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('scheduleId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('startedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('status', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'], { name: 'ScheduledUploadAttempt_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'ScheduledUploadItem',
        columns: [
          col('attemptCount', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('contentType', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('encryptedUploadSession', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('kind', '"ScheduledUploadItemKind"', {
            notNull: true,
            codecRef: { codecId: 'pg/enum@1', typeParams: { typeName: 'ScheduledUploadItemKind' } },
          }),
          col('lastErrorCode', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('lastErrorMessage', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('manifestPath', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('releaseVerifiedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('remoteFileId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('remoteUploadOffset', 'int8', {
            notNull: true,
            default: lit('0'),
            codecRef: { codecId: 'pg/int8@1' },
          }),
          col('retryAfter', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('scheduleId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('sha256', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('size', 'int8', {
            notNull: true,
            default: lit('0'),
            codecRef: { codecId: 'pg/int8@1' },
          }),
          col('stagedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('status', '"ScheduledUploadItemStatus"', {
            notNull: true,
            default: lit('PENDING'),
            codecRef: {
              codecId: 'pg/enum@1',
              typeParams: { typeName: 'ScheduledUploadItemStatus' },
            },
          }),
          col('storageKey', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('uploadLeaseUntil', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('uploadSessionKeyVersion', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('uploadSessionNonce', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('uploadSessionTag', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('uploadToken', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('uploadedBytes', 'int8', {
            notNull: true,
            default: lit('0'),
            codecRef: { codecId: 'pg/int8@1' },
          }),
        ],
        constraints: [primaryKey(['id'], { name: 'ScheduledUploadItem_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'Session',
        columns: [
          col('createdAt', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('expiresAt', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('ipAddress', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('isGuest', 'bool', { default: lit(false), codecRef: { codecId: 'pg/bool@1' } }),
          col('token', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('twoFactorRequired', 'bool', {
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('updatedAt', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('userAgent', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'], { name: 'Session_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'ShareLink',
        columns: [
          col('createdAt', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('expiresAt', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('hasWatermark', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('isCollection', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('itemName', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('jti', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('loginRequired', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('maxUses', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('path', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('preventDownload', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('token', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('views', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('watermarkText', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'], { name: 'ShareLink_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'User',
        columns: [
          col('createdAt', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('email', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('emailVerified', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('image', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('name', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('role', 'text', {
            notNull: true,
            default: lit('USER'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updatedAt', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'], { name: 'User_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'Verification',
        columns: [
          col('createdAt', 'timestamp(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('expiresAt', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('identifier', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamp(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 3 } },
          }),
          col('value', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'], { name: 'Verification_pkey' })],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Account',
        index: 'Account_providerId_accountId_key',
        columns: ['providerId', 'accountId'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Account',
        index: 'Account_userId_idx',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ActivityLog',
        index: 'ActivityLog_severity_idx',
        columns: ['severity'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ActivityLog',
        index: 'ActivityLog_timestamp_idx',
        columns: ['timestamp'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ActivityLog',
        index: 'ActivityLog_type_idx',
        columns: ['type'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ActivityLog',
        index: 'ActivityLog_userEmail_idx',
        columns: ['userEmail'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ProtectedFolder',
        index: 'ProtectedFolder_folderId_key',
        columns: ['folderId'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'ScheduledUpload',
        index: 'ScheduledUpload_cleanupStatus_updatedAt_idx',
        columns: ['cleanupStatus', 'updatedAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ScheduledUpload',
        index: 'ScheduledUpload_creatorId_status_scheduledAt_idx',
        columns: ['creatorId', 'status', 'scheduledAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ScheduledUpload',
        index: 'ScheduledUpload_releaseLeaseToken_key',
        columns: ['releaseLeaseToken'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'ScheduledUpload',
        index: 'ScheduledUpload_status_scheduledAt_idx',
        columns: ['status', 'scheduledAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ScheduledUpload',
        index: 'ScheduledUpload_status_scheduledAt_retryAfter_releaseLeaseUntil',
        columns: ['status', 'scheduledAt', 'retryAfter', 'releaseLeaseUntil'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ScheduledUploadAdminAlert',
        index: 'ScheduledUploadAdminAlert_emailLeaseToken_key',
        columns: ['emailLeaseToken'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'ScheduledUploadAdminAlert',
        index: 'ScheduledUploadAdminAlert_emailStatus_emailRetryAfter_emailLeas',
        columns: ['emailStatus', 'emailRetryAfter', 'emailLeaseUntil'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ScheduledUploadAdminAlert',
        index: 'ScheduledUploadAdminAlert_scheduleId_reasonCode_occurrence_key',
        columns: ['scheduleId', 'reasonCode', 'occurrence'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'ScheduledUploadAdminAlert',
        index: 'ScheduledUploadAdminAlert_status_createdAt_idx',
        columns: ['status', 'createdAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ScheduledUploadAttempt',
        index: 'ScheduledUploadAttempt_itemId_startedAt_idx',
        columns: ['itemId', 'startedAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ScheduledUploadAttempt',
        index: 'ScheduledUploadAttempt_scheduleId_startedAt_idx',
        columns: ['scheduleId', 'startedAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ScheduledUploadItem',
        index: 'ScheduledUploadItem_scheduleId_manifestPath_key',
        columns: ['scheduleId', 'manifestPath'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'ScheduledUploadItem',
        index: 'ScheduledUploadItem_scheduleId_status_idx',
        columns: ['scheduleId', 'status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ScheduledUploadItem',
        index: 'ScheduledUploadItem_status_retryAfter_idx',
        columns: ['status', 'retryAfter'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Session',
        index: 'Session_token_key',
        columns: ['token'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Session',
        index: 'Session_userId_idx',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ShareLink',
        index: 'ShareLink_createdAt_idx',
        columns: ['createdAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ShareLink',
        index: 'ShareLink_expiresAt_idx',
        columns: ['expiresAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ShareLink',
        index: 'ShareLink_jti_key',
        columns: ['jti'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'ShareLink',
        index: 'ShareLink_token_key',
        columns: ['token'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'User',
        index: 'User_email_key',
        columns: ['email'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Verification',
        index: 'Verification_identifier_idx',
        columns: ['identifier'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Account',
        foreignKey: {
          name: 'Account_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ScheduledUpload',
        foreignKey: {
          name: 'ScheduledUpload_creatorId_fkey',
          columns: ['creatorId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ScheduledUploadAdminAlert',
        foreignKey: {
          name: 'ScheduledUploadAdminAlert_scheduleId_fkey',
          columns: ['scheduleId'],
          references: { schema: 'public', table: 'ScheduledUpload', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ScheduledUploadAttempt',
        foreignKey: {
          name: 'ScheduledUploadAttempt_itemId_fkey',
          columns: ['itemId'],
          references: { schema: 'public', table: 'ScheduledUploadItem', columns: ['id'] },
          onDelete: 'setNull',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ScheduledUploadAttempt',
        foreignKey: {
          name: 'ScheduledUploadAttempt_scheduleId_fkey',
          columns: ['scheduleId'],
          references: { schema: 'public', table: 'ScheduledUpload', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ScheduledUploadItem',
        foreignKey: {
          name: 'ScheduledUploadItem_scheduleId_fkey',
          columns: ['scheduleId'],
          references: { schema: 'public', table: 'ScheduledUpload', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Session',
        foreignKey: {
          name: 'Session_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
