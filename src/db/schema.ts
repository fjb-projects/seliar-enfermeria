import { sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type {
  StaffAuditRecord,
  StaffAuditState,
  StaffRecord,
} from "../lib/compensatory-bank.server";
import type { CompensatoryJsonValue } from "../lib/compensatory-lifecycle.server";
import type { HrReportSnapshot } from "../lib/hr-novelties";
import {
  boolean,
  check,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp as timestampColumn,
  uniqueIndex,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

const timestamp = (name: string) => timestampColumn(name, { withTimezone: true, mode: "date" });

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const accountRole = pgEnum("account_role", ["efa", "admin"]);

// Every account is a nurse account; these rows represent additional grants only.
// Administration implies EFA in server authorization, not through a duplicated grant.

export const accountAccess = pgTable(
  "account_access",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "restrict" }),
    isActive: boolean("is_active").notNull().default(true),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [check("account_access_version_positive", sql`${table.version} > 0`)],
);

export const accountRoleGrant = pgTable(
  "account_role_grant",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    role: accountRole("role").notNull(),
    grantedByUserId: text("granted_by_user_id").references(() => user.id, {
      onDelete: "restrict",
    }),
    grantedAt: timestamp("granted_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.role] })],
);

export const accountAudit = pgTable(
  "account_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorUserId: text("actor_user_id").references(() => user.id, { onDelete: "restrict" }),
    targetUserId: text("target_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    action: text("action").notNull(),
    versionBefore: integer("version_before"),
    versionAfter: integer("version_after").notNull(),
    beforeState: jsonb("before_state").$type<Record<string, unknown> | null>(),
    afterState: jsonb("after_state").$type<Record<string, unknown>>().notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    unique("account_audit_target_version_unique").on(table.targetUserId, table.versionAfter),
    check(
      "account_audit_action_allowed",
      sql`${table.action} in ('created', 'roles_changed', 'disabled', 'reactivated', 'password_reset')`,
    ),
    check(
      "account_audit_version_transition_valid",
      sql`(${table.versionBefore} is null and ${table.versionAfter} = 1) or (${table.versionBefore} is not null and ${table.versionBefore} > 0 and ${table.versionAfter} = ${table.versionBefore} + 1)`,
    ),
    check(
      "account_audit_state_is_object",
      sql`jsonb_typeof(${table.afterState}) = 'object' and (${table.beforeState} is null or jsonb_typeof(${table.beforeState}) = 'object')`,
    ),
    check(
      "account_audit_state_keys_allowlisted",
      sql`(${table.afterState} - 'isActive' - 'roles') = '{}'::jsonb and (${table.beforeState} is null or (${table.beforeState} - 'isActive' - 'roles') = '{}'::jsonb)`,
    ),
  ],
);

export const efaBase = pgTable(
  "efa_base",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    version: integer("version").notNull().default(1),
    address: text("address"),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    locationPublished: boolean("location_published").notNull().default(false),
    locationVersion: integer("location_version").notNull().default(0),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    unique("efa_base_normalized_name_unique").on(table.normalizedName),
    check(
      "efa_base_name_valid",
      sql`char_length(btrim(${table.name})) between 1 and 120 and char_length(${table.normalizedName}) between 1 and 120`,
    ),
    check("efa_base_version_positive", sql`${table.version} > 0`),
    check(
      "efa_base_address_valid",
      sql`${table.address} is null or char_length(btrim(${table.address})) between 1 and 240`,
    ),
    check(
      "efa_base_location_coordinates_valid",
      sql`(${table.latitude} is null and ${table.longitude} is null)
          or (${table.latitude} is not null and ${table.longitude} is not null
              and ${table.latitude} between -90 and 90 and ${table.longitude} between -180 and 180)`,
    ),
    check(
      "efa_base_location_publication_valid",
      sql`not ${table.locationPublished} or ${table.address} is not null or ${table.latitude} is not null`,
    ),
  ],
);

export const efaBaseAudit = pgTable(
  "efa_base_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    baseId: uuid("base_id")
      .notNull()
      .references(() => efaBase.id, { onDelete: "restrict" }),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    action: text("action").notNull(),
    versionBefore: integer("version_before"),
    versionAfter: integer("version_after").notNull(),
    beforeState: jsonb("before_state").$type<{ name: string; isActive: boolean } | null>(),
    afterState: jsonb("after_state").$type<{ name: string; isActive: boolean }>().notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    unique("efa_base_audit_base_version_unique").on(table.baseId, table.versionAfter),
    check(
      "efa_base_audit_action_allowed",
      sql`${table.action} in ('created', 'renamed', 'disabled', 'reactivated')`,
    ),
    check(
      "efa_base_audit_version_transition_valid",
      sql`(${table.versionBefore} is null and ${table.versionAfter} = 1) or (${table.versionBefore} is not null and ${table.versionBefore} > 0 and ${table.versionAfter} = ${table.versionBefore} + 1)`,
    ),
    check(
      "efa_base_audit_state_keys_allowlisted",
      sql`(${table.afterState} - 'name' - 'isActive') = '{}'::jsonb and (${table.beforeState} is null or (${table.beforeState} - 'name' - 'isActive') = '{}'::jsonb)`,
    ),
  ],
);

export const efaInstitution = pgTable(
  "efa_institution",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    version: integer("version").notNull().default(1),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    unique("efa_institution_normalized_name_unique").on(table.normalizedName),
    check(
      "efa_institution_name_valid",
      sql`char_length(btrim(${table.name})) between 1 and 120 and char_length(${table.normalizedName}) between 1 and 120`,
    ),
    check("efa_institution_version_positive", sql`${table.version} > 0`),
  ],
);

export const efaInstitutionAudit = pgTable(
  "efa_institution_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    institutionId: uuid("institution_id")
      .notNull()
      .references(() => efaInstitution.id, { onDelete: "restrict" }),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    action: text("action").notNull(),
    versionBefore: integer("version_before"),
    versionAfter: integer("version_after").notNull(),
    beforeState: jsonb("before_state").$type<{ name: string; isActive: boolean } | null>(),
    afterState: jsonb("after_state").$type<{ name: string; isActive: boolean }>().notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    unique("efa_institution_audit_version_unique").on(table.institutionId, table.versionAfter),
    check(
      "efa_institution_audit_action_allowed",
      sql`${table.action} in ('created', 'renamed', 'disabled', 'reactivated')`,
    ),
    check(
      "efa_institution_audit_version_transition_valid",
      sql`(${table.versionBefore} is null and ${table.versionAfter} = 1) or (${table.versionBefore} is not null and ${table.versionBefore} > 0 and ${table.versionAfter} = ${table.versionBefore} + 1)`,
    ),
    check(
      "efa_institution_audit_state_keys_allowlisted",
      sql`(${table.afterState} - 'name' - 'isActive') = '{}'::jsonb and (${table.beforeState} is null or (${table.beforeState} - 'name' - 'isActive') = '{}'::jsonb)`,
    ),
  ],
);

export const efaGuard = pgTable(
  "efa_guard",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    startedAt: timestamp("started_at").notNull().defaultNow(),
    endedAt: timestamp("ended_at"),
    declaredAtCentral: boolean("declared_at_central").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("efa_guard_id_owner_user_unique").on(table.id, table.ownerUserId),
    check("efa_guard_version_positive", sql`${table.version} > 0`),
    check(
      "efa_guard_end_after_start",
      sql`${table.endedAt} is null or ${table.endedAt} >= ${table.startedAt}`,
    ),
    uniqueIndex("efa_guard_one_open_per_owner_unique")
      .on(table.ownerUserId)
      .where(sql`${table.endedAt} is null`),
  ],
);

export const efaGuardAudit = pgTable(
  "efa_guard_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    guardId: uuid("guard_id")
      .notNull()
      .references(() => efaGuard.id, { onDelete: "restrict" }),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    action: text("action").notNull(),
    versionBefore: integer("version_before"),
    versionAfter: integer("version_after").notNull(),
    beforeState: jsonb("before_state").$type<{
      startedAt: string;
      endedAt: string | null;
    } | null>(),
    afterState: jsonb("after_state")
      .$type<{ startedAt: string; endedAt: string | null }>()
      .notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    unique("efa_guard_audit_guard_version_unique").on(table.guardId, table.versionAfter),
    check(
      "efa_guard_audit_action_allowed",
      sql`${table.action} in ('started', 'ended', 'end_corrected')`,
    ),
    check(
      "efa_guard_audit_version_transition_valid",
      sql`(${table.versionBefore} is null and ${table.versionAfter} = 1) or (${table.versionBefore} is not null and ${table.versionBefore} > 0 and ${table.versionAfter} = ${table.versionBefore} + 1)`,
    ),
    check(
      "efa_guard_audit_state_is_object",
      sql`jsonb_typeof(${table.afterState}) = 'object' and (${table.beforeState} is null or jsonb_typeof(${table.beforeState}) = 'object')`,
    ),
    check(
      "efa_guard_audit_state_keys_allowlisted",
      sql`(${table.afterState} - 'startedAt' - 'endedAt') = '{}'::jsonb and (${table.beforeState} is null or (${table.beforeState} - 'startedAt' - 'endedAt') = '{}'::jsonb)`,
    ),
  ],
);

export const efaGuardBaseEvent = pgTable(
  "efa_guard_base_event",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    guardId: uuid("guard_id")
      .notNull()
      .references(() => efaGuard.id, { onDelete: "restrict" }),
    baseId: uuid("base_id")
      .notNull()
      .references(() => efaBase.id, { onDelete: "restrict" }),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    sequence: integer("sequence").notNull(),
    action: text("action").notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    unique("efa_guard_base_event_guard_sequence_unique").on(table.guardId, table.sequence),
    check("efa_guard_base_event_sequence_positive", sql`${table.sequence} > 0`),
    check("efa_guard_base_event_action_allowed", sql`${table.action} in ('added', 'removed')`),
  ],
);

export const efaMobileArrival = pgTable(
  "efa_mobile_arrival",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    guardId: uuid("guard_id")
      .notNull()
      .references(() => efaGuard.id, { onDelete: "restrict" }),
    baseId: uuid("base_id")
      .notNull()
      .references(() => efaBase.id, { onDelete: "restrict" }),
    baseNameSnapshot: text("base_name_snapshot").notNull(),
    role: text("role").notNull(),
    arrivedAt: timestamp("arrived_at").notNull(),
    deletedAt: timestamp("deleted_at"),
    clientCreationKey: uuid("client_creation_key").notNull(),
    version: integer("version").notNull().default(1),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    unique("efa_mobile_arrival_id_guard_unique").on(table.id, table.guardId),
    unique("efa_mobile_arrival_guard_base_role_unique").on(table.guardId, table.baseId, table.role),
    unique("efa_mobile_arrival_guard_creation_key_unique").on(
      table.guardId,
      table.clientCreationKey,
    ),
    check("efa_mobile_arrival_role_allowed", sql`${table.role} in ('nurse', 'driver', 'doctor')`),
    check("efa_mobile_arrival_version_positive", sql`${table.version} > 0`),
    check(
      "efa_mobile_arrival_base_name_snapshot_valid",
      sql`char_length(btrim(${table.baseNameSnapshot})) between 1 and 120`,
    ),
  ],
);

export const efaMobileArrivalAudit = pgTable(
  "efa_mobile_arrival_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    arrivalId: uuid("arrival_id").notNull(),
    guardId: uuid("guard_id").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    operationId: uuid("operation_id").notNull(),
    action: text("action").notNull(),
    versionBefore: integer("version_before"),
    versionAfter: integer("version_after").notNull(),
    beforeState: jsonb("before_state").$type<{
      arrivedAt: string;
      deletedAt: string | null;
    } | null>(),
    afterState: jsonb("after_state")
      .$type<{ arrivedAt: string; deletedAt: string | null }>()
      .notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_mobile_arrival_audit_arrival_guard_fk",
      columns: [table.arrivalId, table.guardId],
      foreignColumns: [efaMobileArrival.id, efaMobileArrival.guardId],
    }).onDelete("restrict"),
    unique("efa_mobile_arrival_audit_version_unique").on(table.arrivalId, table.versionAfter),
    check(
      "efa_mobile_arrival_audit_action_allowed",
      sql`${table.action} in ('created', 'updated', 'deleted', 'restored')`,
    ),
    check(
      "efa_mobile_arrival_audit_version_transition_valid",
      sql`(${table.versionBefore} is null and ${table.versionAfter} = 1) or (${table.versionBefore} > 0 and ${table.versionAfter} = ${table.versionBefore} + 1)`,
    ),
    check(
      "efa_mobile_arrival_audit_action_version_valid",
      sql`(${table.action} = 'created' and ${table.versionBefore} is null and ${table.versionAfter} = 1) or (${table.action} in ('updated', 'deleted', 'restored') and ${table.versionBefore} is not null and ${table.versionAfter} = ${table.versionBefore} + 1)`,
    ),
    check(
      "efa_mobile_arrival_audit_state_valid",
      sql`jsonb_typeof(${table.afterState}) = 'object' and (${table.beforeState} is null or jsonb_typeof(${table.beforeState}) = 'object') and (${table.afterState} - 'arrivedAt' - 'deletedAt') = '{}'::jsonb and (${table.beforeState} is null or (${table.beforeState} - 'arrivedAt' - 'deletedAt') = '{}'::jsonb)`,
    ),
  ],
);

export const compensatoryStaff = pgTable(
  "compensatory_staff",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dni: text("dni").notNull(),
    name: text("name").notNull(),
    email: text("email"),
    registrationNumber: text("registration_number"),
    employmentStatus: text("employment_status"),
    jobRole: text("job_role"),
    region: text("region"),
    contactPhone: text("contact_phone"),
    workplace: text("workplace"),
    operationalStatus: text("operational_status"),
    operationalRole: text("operational_role"),
    isActive: boolean("is_active").notNull().default(true),
    monthlyLimitMinutes: integer("monthly_limit_minutes").notNull().default(1440),
    version: integer("version").notNull().default(1),
    balanceMinutes: integer("balance_minutes").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    unique("compensatory_staff_dni_unique").on(table.dni),
    check("compensatory_staff_dni_canonical", sql`${table.dni} ~ '^[0-9]{7,8}$'`),
    check(
      "compensatory_staff_name_valid",
      sql`char_length(btrim(${table.name})) between 1 and 160`,
    ),
    check("compensatory_staff_monthly_limit_positive", sql`${table.monthlyLimitMinutes} > 0`),
    check("compensatory_staff_version_positive", sql`${table.version} > 0`),
  ],
);

// One optional login per agent. Kept apart so the shared staff row stays untouched.
export const staffAccountLink = pgTable("staff_account_link", {
  staffId: uuid("staff_id")
    .primaryKey()
    .references(() => compensatoryStaff.id, { onDelete: "restrict" }),
  userId: text("user_id")
    .notNull()
    .unique("staff_account_link_user_unique")
    .references(() => user.id, { onDelete: "restrict" }),
  linkedByUserId: text("linked_by_user_id")
    .notNull()
    .references(() => user.id, { onDelete: "restrict" }),
  linkedAt: timestamp("linked_at").notNull().defaultNow(),
});

export const staffAccountLinkAudit = pgTable(
  "staff_account_link_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    // No foreign key: the trail must survive deletion of the agent.
    staffId: uuid("staff_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    action: text("action").notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    check(
      "staff_account_link_audit_action_allowed",
      sql`${table.action} in ('linked', 'unlinked')`,
    ),
  ],
);

export const compensatoryRequest = pgTable(
  "compensatory_request",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientOperationId: uuid("client_operation_id").notNull(),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => compensatoryStaff.id, { onDelete: "restrict" }),
    createdByUserId: text("created_by_user_id").references(() => user.id, { onDelete: "restrict" }),
    submittedAt: text("submitted_at").notNull(),
    requesterName: text("requester_name").notNull(),
    requesterMobile: text("requester_mobile").notNull(),
    compensatoryDate: text("compensatory_date").notNull(),
    hours: text("hours").notNull(),
    requesterEmail: text("requester_email"),
    clientPayloadHash: text("client_payload_hash"),
    requesterEmailVerifiedAt: timestampColumn("requester_email_verified_at"),
    phase: text("phase").notNull().default("unclassified"),
    submissionSource: text("submission_source").notNull().default("admin"),
    version: integer("version").notNull().default(1),
    requestedDate: text("requested_date"),
    requestedMinutes: integer("requested_minutes"),
    classifiedAt: timestamp("classified_at"),
    classifiedByUserId: text("classified_by_user_id").references(() => user.id, {
      onDelete: "restrict",
    }),
    decisionAt: timestamp("decision_at"),
    decisionByUserId: text("decision_by_user_id").references(() => user.id, {
      onDelete: "restrict",
    }),
    decisionReason: text("decision_reason"),
    cancelledAt: timestamp("cancelled_at"),
    cancellationByUserId: text("cancellation_by_user_id").references(() => user.id, {
      onDelete: "restrict",
    }),
    cancellationReason: text("cancellation_reason"),
    consumedAt: timestamp("consumed_at"),
    consumptionLedgerId: uuid("consumption_ledger_id"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    unique("compensatory_request_operation_unique").on(
      table.createdByUserId,
      table.clientOperationId,
    ),
    uniqueIndex("compensatory_request_public_operation_unique")
      .on(table.clientOperationId)
      .where(sql`${table.submissionSource} = 'public'`),
    check(
      "compensatory_request_public_provenance_valid",
      sql`(${table.submissionSource} = 'admin' and ${table.createdByUserId} is not null) or (${table.submissionSource} = 'public' and ${table.createdByUserId} is null and ${table.requesterEmail} is not null)`,
    ),
    check(
      "compensatory_request_source_allowed",
      sql`${table.submissionSource} in ('admin','public')`,
    ),
    check(
      "compensatory_request_submitted_at_valid",
      sql`char_length(btrim(${table.submittedAt})) between 1 and 500`,
    ),
    check(
      "compensatory_request_requester_name_valid",
      sql`char_length(btrim(${table.requesterName})) between 1 and 300`,
    ),
    check(
      "compensatory_request_requester_mobile_valid",
      sql`char_length(btrim(${table.requesterMobile})) between 1 and 300`,
    ),
    check(
      "compensatory_request_date_valid",
      sql`char_length(btrim(${table.compensatoryDate})) between 1 and 300`,
    ),
    check(
      "compensatory_request_hours_valid",
      sql`char_length(btrim(${table.hours})) between 1 and 100`,
    ),
    check(
      "compensatory_request_phase_allowed",
      sql`${table.phase} in ('unclassified','pending','approved','rejected','cancelled','consumed')`,
    ),
    check("compensatory_request_version_positive", sql`${table.version} > 0`),
    check(
      "compensatory_request_classification_pair",
      sql`(${table.requestedDate} is null and ${table.requestedMinutes} is null and ${table.classifiedAt} is null and ${table.classifiedByUserId} is null) or (${table.requestedDate} ~ '^\\d{4}-\\d{2}-\\d{2}$' and ${table.requestedMinutes} > 0 and ${table.classifiedAt} is not null and ${table.classifiedByUserId} is not null) or (${table.submissionSource} = 'public' and ${table.requestedDate} ~ '^\\d{4}-\\d{2}-\\d{2}$' and ${table.requestedMinutes} > 0 and ${table.classifiedAt} is null and ${table.classifiedByUserId} is null)`,
    ),
    check(
      "compensatory_request_consumed_pair",
      sql`(${table.phase} = 'consumed') = (${table.consumedAt} is not null and ${table.consumptionLedgerId} is not null)`,
    ),
    index("compensatory_request_effective_due_idx")
      .on(table.requestedDate, table.createdAt)
      .where(sql`${table.phase} = 'approved'`),
  ],
);

export const compensatoryRequestAudit = pgTable(
  "compensatory_request_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => compensatoryRequest.id, { onDelete: "restrict" }),
    actorUserId: text("actor_user_id").references(() => user.id, { onDelete: "restrict" }),
    actorName: text("actor_name").notNull(),
    actorKind: text("actor_kind").notNull(),
    action: text("action").notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
    reason: text("reason").notNull(),
    versionBefore: integer("version_before").notNull(),
    versionAfter: integer("version_after").notNull(),
    detail: jsonb("detail").$type<{ [key: string]: CompensatoryJsonValue }>().notNull().default({}),
  },
  (table) => [
    check(
      "compensatory_request_audit_actor_kind",
      sql`(${table.actorKind} = 'admin' and ${table.actorUserId} is not null) or (${table.actorKind} = 'system' and ${table.actorUserId} is null)`,
    ),
    check(
      "compensatory_request_audit_action_allowed",
      sql`${table.action} in ('classified','approved','rejected','cancelled','consumed')`,
    ),
    check(
      "compensatory_request_audit_phase_transition",
      sql`${table.versionAfter} = ${table.versionBefore} + 1`,
    ),
    check(
      "compensatory_request_audit_reason_valid",
      sql`char_length(btrim(${table.reason})) between 1 and 1000`,
    ),
    unique("compensatory_request_audit_request_version_unique").on(
      table.requestId,
      table.versionAfter,
    ),
  ],
);

export const compensatoryDecisionNotification = pgTable(
  "compensatory_decision_notification",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => compensatoryRequest.id, { onDelete: "restrict" }),
    decisionVersion: integer("decision_version").notNull(),
    decision: text("decision").notNull(),
    recipientKind: text("recipient_kind").notNull(),
    recipient: text("recipient"),
    status: text("status").notNull(),
    reason: text("reason").notNull(),
    subject: text("subject").notNull(),
    text: text("text").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    reviewedByUserId: text("reviewed_by_user_id").references(() => user.id, {
      onDelete: "restrict",
    }),
    reviewedAt: timestamp("reviewed_at"),
    idempotencyKey: text("idempotency_key"),
    providerId: text("provider_id"),
    lastAttemptAt: timestamp("last_attempt_at"),
  },
  (table) => [
    check("compensatory_decision_notification_version_positive", sql`${table.decisionVersion} > 1`),
    check(
      "compensatory_decision_notification_decision_allowed",
      sql`${table.decision} in ('approved','rejected')`,
    ),
    check(
      "compensatory_decision_notification_recipient_kind_allowed",
      sql`${table.recipientKind} in ('requester','admin')`,
    ),
    check(
      "compensatory_decision_notification_status_allowed",
      sql`${table.status} in ('pending_review','pending_recipient','pending_configuration','sending','uncertain','failed','accepted','delivered')`,
    ),
    check(
      "compensatory_decision_notification_recipient_state_consistent",
      sql`(${table.recipient} is null and ${table.status} = 'pending_recipient') or (${table.recipient} is not null and ${table.status} <> 'pending_recipient')`,
    ),
    check(
      "compensatory_decision_notification_reason_valid",
      sql`char_length(btrim(${table.reason})) between 1 and 1000`,
    ),
    unique("compensatory_decision_notification_request_decision_recipient_unique").on(
      table.requestId,
      table.decisionVersion,
      table.recipientKind,
    ),
    index("compensatory_decision_notification_review_idx").on(table.status, table.createdAt),
  ],
);

export const compensatoryDecisionNotificationAttempt = pgTable(
  "compensatory_decision_notification_attempt",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    notificationId: uuid("notification_id")
      .notNull()
      .references(() => compensatoryDecisionNotification.id, { onDelete: "restrict" }),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    clientOperationId: uuid("client_operation_id").notNull(),
    payloadHash: text("payload_hash").notNull(),
    recipient: text("recipient").notNull(),
    status: text("status").notNull(),
    requestedAt: timestamp("requested_at").notNull().defaultNow(),
    completedAt: timestamp("completed_at"),
    providerId: text("provider_id"),
  },
  (table) => [
    unique("compensatory_decision_notification_attempt_actor_operation_unique").on(
      table.actorUserId,
      table.clientOperationId,
    ),
    check(
      "compensatory_decision_notification_attempt_hash_valid",
      sql`${table.payloadHash} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      "compensatory_decision_notification_attempt_status_allowed",
      sql`${table.status} in ('sending','pending_configuration','failed','uncertain','accepted','delivered')`,
    ),
    index("compensatory_decision_notification_attempt_notification_idx").on(
      table.notificationId,
      table.requestedAt,
    ),
  ],
);

export const compensatoryCoverage = pgTable(
  "compensatory_coverage",
  {
    requestId: uuid("request_id")
      .primaryKey()
      .references(() => compensatoryRequest.id, { onDelete: "restrict" }),
    version: integer("version").notNull().default(0),
    plannedStart: timestamp("planned_start"),
    plannedEnd: timestamp("planned_end"),
    status: text("status").notNull().default("pending"),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    check("compensatory_coverage_version_nonnegative", sql`${table.version} >= 0`),
    check(
      "compensatory_coverage_status_allowed",
      sql`${table.status} in ('pending','partial','confirmed')`,
    ),
    check(
      "compensatory_coverage_plan_pair",
      sql`(${table.plannedStart} is null and ${table.plannedEnd} is null and ${table.version} = 0) or (${table.plannedStart} is not null and ${table.plannedEnd} is not null and ${table.plannedEnd} > ${table.plannedStart})`,
    ),
  ],
);

export const compensatoryCoverageAssignment = pgTable(
  "compensatory_coverage_assignment",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => compensatoryCoverage.requestId, { onDelete: "cascade" }),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => compensatoryStaff.id, { onDelete: "restrict" }),
    staffName: text("staff_name").notNull(),
    start: timestamp("start").notNull(),
    end: timestamp("end").notNull(),
    confirmed: boolean("confirmed").notNull().default(false),
    verificationMethod: text("verification_method"),
  },
  (table) => [
    check("compensatory_coverage_assignment_interval", sql`${table.end} > ${table.start}`),
    check(
      "compensatory_coverage_assignment_verification",
      sql`not ${table.confirmed} or (${table.verificationMethod} is not null and char_length(btrim(${table.verificationMethod})) between 1 and 500)`,
    ),
    index("compensatory_coverage_assignment_staff_interval_idx").on(
      table.staffId,
      table.start,
      table.end,
    ),
    index("compensatory_coverage_assignment_request_interval_idx").on(
      table.requestId,
      table.start,
      table.end,
    ),
  ],
);

export const compensatoryCoverageAudit = pgTable(
  "compensatory_coverage_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => compensatoryCoverage.requestId, { onDelete: "restrict" }),
    version: integer("version").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    actorName: text("actor_name").notNull(),
    reason: text("reason").notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
    before: jsonb("before").$type<{ [key: string]: CompensatoryJsonValue }>().notNull(),
    after: jsonb("after").$type<{ [key: string]: CompensatoryJsonValue }>().notNull(),
  },
  (table) => [
    unique("compensatory_coverage_audit_request_version_unique").on(table.requestId, table.version),
    check("compensatory_coverage_audit_version_positive", sql`${table.version} > 0`),
    check(
      "compensatory_coverage_audit_reason_valid",
      sql`char_length(btrim(${table.reason})) between 1 and 1000`,
    ),
  ],
);

export const compensatoryCoverageOperation = pgTable(
  "compensatory_coverage_operation",
  {
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    requestId: uuid("request_id")
      .notNull()
      .references(() => compensatoryRequest.id, { onDelete: "restrict" }),
    requestOperationId: uuid("request_operation_id").notNull(),
    payloadHash: text("payload_hash").notNull(),
    resultVersion: integer("result_version").notNull(),
    result: jsonb("result").$type<{ [key: string]: CompensatoryJsonValue }>().notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      columns: [table.actorUserId, table.requestId, table.requestOperationId],
      name: "compensatory_coverage_operation_pk",
    }),
    check(
      "compensatory_coverage_operation_hash_valid",
      sql`${table.payloadHash} ~ '^[0-9a-f]{64}$'`,
    ),
  ],
);

export const compensatoryLedger = pgTable(
  "compensatory_ledger",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => compensatoryStaff.id, { onDelete: "restrict" }),
    kind: text("kind").notNull(),
    minutes: integer("minutes").notNull(),
    effectiveDate: text("effective_date").notNull(),
    reason: text("reason").notNull(),
    actorUserId: text("actor_user_id").references(() => user.id, { onDelete: "restrict" }),
    actorName: text("actor_name").notNull(),
    actorKind: text("actor_kind").notNull().default("admin"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    balanceBeforeMinutes: integer("balance_before_minutes").notNull(),
    balanceAfterMinutes: integer("balance_after_minutes").notNull(),
    reversesEntryId: uuid("reverses_entry_id").references(
      (): AnyPgColumn => compensatoryLedger.id,
      { onDelete: "restrict" },
    ),
    requestId: uuid("request_id").references(() => compensatoryRequest.id, {
      onDelete: "restrict",
    }),
    compensatoryPeriodId: uuid("compensatory_period_id").references(
      (): AnyPgColumn => compensatoryPeriod.id,
      { onDelete: "restrict" },
    ),
    periodEffect: text("period_effect"),
  },
  (table) => [
    check(
      "compensatory_ledger_kind_allowed",
      sql`${table.kind} in ('opening','credit','debit','reversal','request_consumption')`,
    ),
    check("compensatory_ledger_minutes_nonzero", sql`${table.minutes} <> 0`),
    check("compensatory_ledger_date_valid", sql`${table.effectiveDate} ~ '^\\d{4}-\\d{2}-\\d{2}$'`),
    check(
      "compensatory_ledger_reason_valid",
      sql`char_length(btrim(${table.reason})) between 1 and 1000`,
    ),
    check(
      "compensatory_ledger_balance_delta",
      sql`${table.balanceAfterMinutes} = ${table.balanceBeforeMinutes} + ${table.minutes}`,
    ),
    check(
      "compensatory_ledger_kind_sign",
      sql`(${table.kind} in ('opening','credit') and ${table.minutes} > 0 and ${table.reversesEntryId} is null and ${table.requestId} is null) or (${table.kind} = 'debit' and ${table.minutes} < 0 and ${table.reversesEntryId} is null and ${table.requestId} is null) or (${table.kind} = 'reversal' and ${table.reversesEntryId} is not null and ${table.requestId} is null) or (${table.kind} = 'request_consumption' and ${table.minutes} < 0 and ${table.requestId} is not null and ${table.reversesEntryId} is null)`,
    ),
    check(
      "compensatory_ledger_actor_kind",
      sql`(${table.actorKind} = 'admin' and ${table.actorUserId} is not null) or (${table.actorKind} = 'system' and ${table.actorUserId} is null)`,
    ),
    check(
      "compensatory_ledger_period_effect_shape",
      sql`(${table.compensatoryPeriodId} is null and ${table.periodEffect} is null) or (${table.compensatoryPeriodId} is not null and ${table.periodEffect} in ('record', 'reversal'))`,
    ),
    uniqueIndex("compensatory_ledger_reversal_once_unique")
      .on(table.reversesEntryId)
      .where(sql`${table.reversesEntryId} is not null`),
    uniqueIndex("compensatory_ledger_opening_once_unique")
      .on(table.staffId)
      .where(sql`${table.kind} = 'opening'`),
    uniqueIndex("compensatory_ledger_request_consumption_once_unique")
      .on(table.requestId)
      .where(sql`${table.requestId} is not null`),
    uniqueIndex("compensatory_ledger_period_effect_unique")
      .on(table.compensatoryPeriodId, table.periodEffect)
      .where(sql`${table.compensatoryPeriodId} is not null`),
  ],
);

export const compensatoryStaffAudit = pgTable(
  "compensatory_staff_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => compensatoryStaff.id, { onDelete: "restrict" }),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    actorName: text("actor_name").notNull(),
    operationId: uuid("operation_id").notNull(),
    action: text("action").notNull(),
    versionBefore: integer("version_before"),
    versionAfter: integer("version_after").notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
    reason: text("reason").notNull(),
    beforeState: jsonb("before_state").$type<StaffAuditState | null>(),
    afterState: jsonb("after_state").$type<StaffAuditState>().notNull(),
  },
  (table) => [
    unique("compensatory_staff_audit_operation_unique").on(table.actorUserId, table.operationId),
    unique("compensatory_staff_audit_version_unique").on(table.staffId, table.versionAfter),
    check("compensatory_staff_audit_action_allowed", sql`${table.action} in ('created','updated')`),
    check(
      "compensatory_staff_audit_version_transition",
      sql`(${table.versionBefore} is null and ${table.versionAfter} = 1) or (${table.versionBefore} > 0 and ${table.versionAfter} = ${table.versionBefore} + 1)`,
    ),
    check(
      "compensatory_staff_audit_states_objects",
      sql`jsonb_typeof(${table.afterState}) = 'object' and (${table.beforeState} is null or jsonb_typeof(${table.beforeState}) = 'object')`,
    ),
    check(
      "compensatory_staff_audit_reason_valid",
      sql`char_length(btrim(${table.reason})) between 1 and 1000`,
    ),
  ],
);

export const compensatoryStaffDeletionAudit = pgTable(
  "compensatory_staff_deletion_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    staffId: uuid("staff_id").notNull(),
    staffSnapshot: jsonb("staff_snapshot").$type<StaffRecord>().notNull(),
    priorAudits: jsonb("prior_audits").$type<StaffAuditRecord[]>().notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    actorName: text("actor_name").notNull(),
    operationId: uuid("operation_id").notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
    reason: text("reason").notNull(),
  },
  (table) => [
    unique("compensatory_staff_deletion_operation_unique").on(table.actorUserId, table.operationId),
    check(
      "compensatory_staff_deletion_snapshot_valid",
      sql`jsonb_typeof(${table.staffSnapshot}) = 'object' and jsonb_typeof(${table.priorAudits}) = 'array'`,
    ),
    check(
      "compensatory_staff_deletion_reason_valid",
      sql`char_length(btrim(${table.reason})) between 1 and 1000`,
    ),
  ],
);

export const compensatoryOperation = pgTable(
  "compensatory_operation",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    clientOperationId: uuid("client_operation_id").notNull(),
    action: text("action").notNull(),
    payloadHash: text("payload_hash").notNull(),
    resultId: uuid("result_id").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    unique("compensatory_operation_actor_key_unique").on(
      table.actorUserId,
      table.clientOperationId,
    ),
    check("compensatory_operation_hash_sha256", sql`${table.payloadHash} ~ '^[0-9a-f]{64}$'`),
  ],
);

export const compensatoryPeriod = pgTable(
  "compensatory_period",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => compensatoryStaff.id, { onDelete: "restrict" }),
    year: integer("year").notNull(),
    month: integer("month"),
    periodKey: text("period_key").notNull(),
    generatedMinutes: integer("generated_minutes"),
    externalTakenMinutes: integer("external_taken_minutes"),
    annualNetMinutes: integer("annual_net_minutes"),
    effectiveDate: text("effective_date").notNull(),
    reason: text("reason").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    actorName: text("actor_name").notNull(),
    operationId: uuid("operation_id").notNull(),
    revision: integer("revision").notNull().default(1),
    /** `daily_roster` periods come from the month closing and protect the rosters behind them. */
    origin: text("origin").notNull().default("manual"),
    status: text("status").notNull().default("active"),
    reversedAt: timestamp("reversed_at"),
    reversedByUserId: text("reversed_by_user_id").references(() => user.id, {
      onDelete: "restrict",
    }),
    reversedByName: text("reversed_by_name"),
    reversalOperationId: uuid("reversal_operation_id"),
    reversalReason: text("reversal_reason"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("compensatory_period_active_unique")
      .on(table.staffId, table.year, table.periodKey)
      .where(sql`${table.status} = 'active'`),
    unique("compensatory_period_revision_unique").on(
      table.staffId,
      table.year,
      table.periodKey,
      table.revision,
    ),
    unique("compensatory_period_operation_unique").on(table.actorUserId, table.operationId),
    unique("compensatory_period_reversal_operation_unique").on(
      table.reversedByUserId,
      table.reversalOperationId,
    ),
    check("compensatory_period_year_valid", sql`${table.year} between 2000 and 9999`),
    check(
      "compensatory_period_period_shape",
      sql`(${table.month} is null and ${table.year} in (2024, 2025) and ${table.periodKey} = 'annual' and ${table.generatedMinutes} is null and ${table.externalTakenMinutes} is null and ${table.annualNetMinutes} is not null and ${table.annualNetMinutes} >= 0) or (${table.month} between 1 and 12 and ${table.periodKey} = lpad(${table.month}::text, 2, '0') and ${table.generatedMinutes} is not null and ${table.generatedMinutes} >= 0 and ${table.externalTakenMinutes} is not null and ${table.externalTakenMinutes} >= 0 and ${table.annualNetMinutes} is null)`,
    ),
    check(
      "compensatory_period_reason_valid",
      sql`char_length(btrim(${table.reason})) between 1 and 1000`,
    ),
    check("compensatory_period_date_valid", sql`${table.effectiveDate} ~ '^\\d{4}-\\d{2}-\\d{2}$'`),
    check("compensatory_period_revision_positive", sql`${table.revision} > 0`),
    check(
      "compensatory_period_origin_allowed",
      sql`${table.origin} = 'manual' or (${table.origin} = 'daily_roster' and ${table.month} is not null)`,
    ),
    check("compensatory_period_status_allowed", sql`${table.status} in ('active', 'reversed')`),
    check(
      "compensatory_period_status_shape",
      sql`(${table.status} = 'active' and ${table.reversedAt} is null and ${table.reversedByUserId} is null and ${table.reversedByName} is null and ${table.reversalOperationId} is null and ${table.reversalReason} is null) or (${table.status} = 'reversed' and ${table.reversedAt} is not null and ${table.reversedByUserId} is not null and ${table.reversedByName} is not null and ${table.reversalOperationId} is not null and ${table.reversalReason} is not null)`,
    ),
  ],
);

export const efaMobileArrivalOperation = pgTable(
  "efa_mobile_arrival_operation",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    arrivalId: uuid("arrival_id").notNull(),
    guardId: uuid("guard_id").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    clientOperationId: uuid("client_operation_id").notNull(),
    action: text("action").notNull(),
    requestHash: text("request_hash").notNull(),
    appliedVersion: integer("applied_version").notNull(),
    changed: boolean("changed").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_mobile_arrival_operation_arrival_guard_fk",
      columns: [table.arrivalId, table.guardId],
      foreignColumns: [efaMobileArrival.id, efaMobileArrival.guardId],
    }).onDelete("restrict"),
    unique("efa_mobile_arrival_guard_operation_unique").on(table.guardId, table.clientOperationId),
    check(
      "efa_mobile_arrival_operation_action_allowed",
      sql`${table.action} in ('created', 'updated', 'deleted')`,
    ),
    check("efa_mobile_arrival_operation_version_positive", sql`${table.appliedVersion} > 0`),
    check(
      "efa_mobile_arrival_operation_request_hash_valid",
      sql`${table.requestHash} ~ '^[0-9a-f]{64}$'`,
    ),
  ],
);

export type EfaMobileHygieneState = {
  requestedAt: string;
  availableAt: string | null;
  notInformed: boolean;
  note: string | null;
  deletedAt: string | null;
};

// One hygiene-and-restocking period of a mobile (base) during a guard: it opens when the mobile
// asks by radio and closes when it is declared available again. A period that is still open when
// the guard closes is kept open-ended (availableAt null) and flagged notInformed.
export const efaMobileHygienePeriod = pgTable(
  "efa_mobile_hygiene_period",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    guardId: uuid("guard_id")
      .notNull()
      .references(() => efaGuard.id, { onDelete: "restrict" }),
    baseId: uuid("base_id")
      .notNull()
      .references(() => efaBase.id, { onDelete: "restrict" }),
    baseNameSnapshot: text("base_name_snapshot").notNull(),
    requestedAt: timestamp("requested_at").notNull(),
    availableAt: timestamp("available_at"),
    notInformed: boolean("not_informed").notNull().default(false),
    note: text("note"),
    deletedAt: timestamp("deleted_at"),
    clientCreationKey: uuid("client_creation_key").notNull(),
    version: integer("version").notNull().default(1),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    unique("efa_mobile_hygiene_period_id_guard_unique").on(table.id, table.guardId),
    unique("efa_mobile_hygiene_period_guard_creation_key_unique").on(
      table.guardId,
      table.clientCreationKey,
    ),
    uniqueIndex("efa_mobile_hygiene_period_one_open_per_mobile_unique")
      .on(table.guardId, table.baseId)
      .where(
        sql`${table.availableAt} is null and ${table.deletedAt} is null and ${table.notInformed} = false`,
      ),
    check("efa_mobile_hygiene_period_version_positive", sql`${table.version} > 0`),
    check(
      "efa_mobile_hygiene_period_base_name_snapshot_valid",
      sql`char_length(btrim(${table.baseNameSnapshot})) between 1 and 120`,
    ),
    check(
      "efa_mobile_hygiene_period_available_after_requested",
      sql`${table.availableAt} is null or ${table.availableAt} >= ${table.requestedAt}`,
    ),
    check(
      "efa_mobile_hygiene_period_not_informed_is_open",
      sql`${table.notInformed} = false or ${table.availableAt} is null`,
    ),
    check(
      "efa_mobile_hygiene_period_note_valid",
      sql`${table.note} is null or char_length(btrim(${table.note})) between 1 and 300`,
    ),
  ],
);

export const efaMobileHygienePeriodAudit = pgTable(
  "efa_mobile_hygiene_period_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    periodId: uuid("period_id").notNull(),
    guardId: uuid("guard_id").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    operationId: uuid("operation_id").notNull(),
    action: text("action").notNull(),
    versionBefore: integer("version_before"),
    versionAfter: integer("version_after").notNull(),
    beforeState: jsonb("before_state").$type<EfaMobileHygieneState | null>(),
    afterState: jsonb("after_state").$type<EfaMobileHygieneState>().notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_mobile_hygiene_period_audit_period_guard_fk",
      columns: [table.periodId, table.guardId],
      foreignColumns: [efaMobileHygienePeriod.id, efaMobileHygienePeriod.guardId],
    }).onDelete("restrict"),
    unique("efa_mobile_hygiene_period_audit_version_unique").on(table.periodId, table.versionAfter),
    check(
      "efa_mobile_hygiene_period_audit_action_allowed",
      sql`${table.action} in ('created', 'updated', 'available', 'deleted', 'not_informed')`,
    ),
    check(
      "efa_mobile_hygiene_period_audit_action_version_valid",
      sql`(${table.action} = 'created' and ${table.versionBefore} is null and ${table.versionAfter} = 1) or (${table.action} in ('updated', 'available', 'deleted', 'not_informed') and ${table.versionBefore} is not null and ${table.versionBefore} > 0 and ${table.versionAfter} = ${table.versionBefore} + 1)`,
    ),
    check(
      "efa_mobile_hygiene_period_audit_state_valid",
      sql`jsonb_typeof(${table.afterState}) = 'object' and (${table.beforeState} is null or jsonb_typeof(${table.beforeState}) = 'object') and (${table.afterState} - 'requestedAt' - 'availableAt' - 'notInformed' - 'note' - 'deletedAt') = '{}'::jsonb and (${table.beforeState} is null or (${table.beforeState} - 'requestedAt' - 'availableAt' - 'notInformed' - 'note' - 'deletedAt') = '{}'::jsonb)`,
    ),
  ],
);

export const efaMobileHygienePeriodOperation = pgTable(
  "efa_mobile_hygiene_period_operation",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    periodId: uuid("period_id").notNull(),
    guardId: uuid("guard_id").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    clientOperationId: uuid("client_operation_id").notNull(),
    action: text("action").notNull(),
    requestHash: text("request_hash").notNull(),
    appliedVersion: integer("applied_version").notNull(),
    changed: boolean("changed").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_mobile_hygiene_period_operation_period_guard_fk",
      columns: [table.periodId, table.guardId],
      foreignColumns: [efaMobileHygienePeriod.id, efaMobileHygienePeriod.guardId],
    }).onDelete("restrict"),
    unique("efa_mobile_hygiene_period_guard_operation_unique").on(
      table.guardId,
      table.clientOperationId,
    ),
    check(
      "efa_mobile_hygiene_period_operation_action_allowed",
      sql`${table.action} in ('created', 'updated', 'available', 'deleted')`,
    ),
    check("efa_mobile_hygiene_period_operation_version_positive", sql`${table.appliedVersion} > 0`),
    check(
      "efa_mobile_hygiene_period_operation_request_hash_valid",
      sql`${table.requestHash} ~ '^[0-9a-f]{64}$'`,
    ),
  ],
);

export const efaStaffingPeriod = pgTable(
  "efa_staffing_period",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    guardId: uuid("guard_id")
      .notNull()
      .references(() => efaGuard.id, { onDelete: "restrict" }),
    role: text("role").notNull(),
    enteredAt: timestamp("entered_at").notNull(),
    exitedAt: timestamp("exited_at"),
    exitCause: text("exit_cause"),
    exitDescription: text("exit_description"),
    clientCreationKey: uuid("client_creation_key").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    unique("efa_staffing_period_guard_creation_key_unique").on(
      table.guardId,
      table.clientCreationKey,
    ),
    check("efa_staffing_period_role_allowed", sql`${table.role} in ('nurse', 'driver', 'doctor')`),
    check("efa_staffing_period_version_positive", sql`${table.version} > 0`),
    check(
      "efa_staffing_period_exit_after_entry",
      sql`${table.exitedAt} is null or ${table.exitedAt} >= ${table.enteredAt}`,
    ),
    check(
      "efa_staffing_period_exit_cause_allowed",
      sql`${table.exitCause} is null or ${table.exitCause} in ('medical_request', 'coordination', 'temporary', 'other')`,
    ),
    check(
      "efa_staffing_period_other_description_required",
      sql`(${table.exitCause} = 'other' and char_length(btrim(coalesce(${table.exitDescription}, ''))) > 0) or (${table.exitCause} is distinct from 'other' and ${table.exitDescription} is null)`,
    ),
  ],
);

export const efaStaffingMovement = pgTable(
  "efa_staffing_movement",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    periodId: uuid("period_id")
      .notNull()
      .references(() => efaStaffingPeriod.id, { onDelete: "restrict" }),
    kind: text("kind").notNull(),
    departedAt: timestamp("departed_at").notNull(),
    arrivedAt: timestamp("arrived_at"),
    cause: text("cause"),
    description: text("description"),
    clientCreationKey: uuid("client_creation_key").notNull(),
    version: integer("version").notNull().default(1),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    completedByUserId: text("completed_by_user_id").references(() => user.id, {
      onDelete: "restrict",
    }),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    unique("efa_staffing_movement_period_creation_key_unique").on(
      table.periodId,
      table.clientCreationKey,
    ),
    uniqueIndex("efa_staffing_movement_one_open_per_period_unique")
      .on(table.periodId)
      .where(sql`${table.arrivedAt} is null`),
    check("efa_staffing_movement_kind_allowed", sql`${table.kind} in ('transfer', 'temporary')`),
    check("efa_staffing_movement_version_positive", sql`${table.version} > 0`),
    check(
      "efa_staffing_movement_arrival_after_departure",
      sql`${table.arrivedAt} is null or ${table.arrivedAt} >= ${table.departedAt}`,
    ),
    check(
      "efa_staffing_movement_cause_allowed",
      sql`${table.cause} is null or ${table.cause} in ('medical_request', 'coordination', 'temporary', 'other')`,
    ),
    check(
      "efa_staffing_movement_other_description_required",
      sql`(${table.cause} = 'other' and char_length(btrim(coalesce(${table.description}, ''))) > 0) or (${table.cause} is distinct from 'other' and ${table.description} is null)`,
    ),
  ],
);

export const efaStaffingAudit = pgTable(
  "efa_staffing_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    periodId: uuid("period_id")
      .notNull()
      .references(() => efaStaffingPeriod.id, { onDelete: "restrict" }),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    action: text("action").notNull(),
    versionBefore: integer("version_before"),
    versionAfter: integer("version_after").notNull(),
    beforeState: jsonb("before_state").$type<Record<string, unknown> | null>(),
    afterState: jsonb("after_state").$type<Record<string, unknown>>().notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    unique("efa_staffing_audit_period_version_unique").on(table.periodId, table.versionAfter),
    check(
      "efa_staffing_audit_action_allowed",
      sql`${table.action} in ('entered', 'exited', 'movement_started', 'movement_completed')`,
    ),
    check(
      "efa_staffing_audit_version_transition_valid",
      sql`(${table.versionBefore} is null and ${table.versionAfter} = 1) or (${table.versionBefore} is not null and ${table.versionBefore} > 0 and ${table.versionAfter} = ${table.versionBefore} + 1)`,
    ),
    check(
      "efa_staffing_audit_states_are_objects",
      sql`jsonb_typeof(${table.afterState}) = 'object' and (${table.beforeState} is null or jsonb_typeof(${table.beforeState}) = 'object')`,
    ),
  ],
);

export const efaStaffingPlan = pgTable(
  "efa_staffing_plan",
  {
    id: uuid("id").primaryKey(),
    targetKind: text("target_kind").notNull(),
    baseId: uuid("base_id")
      .notNull()
      .references(() => efaBase.id, { onDelete: "restrict" }),
    targetName: text("target_name").notNull(),
    targetKey: text("target_key").notNull(),
    effectiveFrom: text("effective_from").notNull(),
    cycleAnchor: text("cycle_anchor").notNull(),
    cycleLengthDays: integer("cycle_length_days").notNull(),
    slots: jsonb("slots")
      .$type<
        Array<{
          dayOffset: number;
          role: string;
          start: string;
          end: string;
          endDayOffset: number;
          label: string | null;
        }>
      >()
      .notNull(),
    version: integer("version").notNull(),
    clientOperationId: uuid("client_operation_id").notNull(),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    unique("efa_staffing_plan_target_effective_unique").on(table.targetKey, table.effectiveFrom),
    unique("efa_staffing_plan_target_operation_unique").on(
      table.targetKey,
      table.clientOperationId,
    ),
    check("efa_staffing_plan_target_kind_allowed", sql`${table.targetKind} = 'base'`),
    check(
      "efa_staffing_plan_target_identity_valid",
      sql`${table.targetKind} = 'base' and ${table.baseId} is not null`,
    ),
    check(
      "efa_staffing_plan_dates_valid",
      sql`${table.effectiveFrom} ~ '^\\d{4}-\\d{2}-\\d{2}$' and ${table.cycleAnchor} ~ '^\\d{4}-\\d{2}-\\d{2}$'`,
    ),
    check("efa_staffing_plan_cycle_length_valid", sql`${table.cycleLengthDays} between 1 and 366`),
    check("efa_staffing_plan_version_positive", sql`${table.version} > 0`),
    check("efa_staffing_plan_slots_array", sql`jsonb_typeof(${table.slots}) = 'array'`),
  ],
);

export const efaStaffingPlanException = pgTable(
  "efa_staffing_plan_exception",
  {
    id: uuid("id").primaryKey(),
    targetKind: text("target_kind").notNull(),
    baseId: uuid("base_id")
      .notNull()
      .references(() => efaBase.id, { onDelete: "restrict" }),
    targetName: text("target_name").notNull(),
    targetKey: text("target_key").notNull(),
    date: text("date").notNull(),
    slots: jsonb("slots")
      .$type<
        Array<{
          role: string;
          start: string;
          end: string;
          endDayOffset: number;
          label: string | null;
        }>
      >()
      .notNull(),
    version: integer("version").notNull(),
    clientOperationId: uuid("client_operation_id").notNull(),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    unique("efa_staffing_plan_exception_version_unique").on(
      table.targetKey,
      table.date,
      table.version,
    ),
    unique("efa_staffing_plan_exception_operation_unique").on(
      table.targetKey,
      table.clientOperationId,
    ),
    check("efa_staffing_plan_exception_target_kind_allowed", sql`${table.targetKind} = 'base'`),
    check(
      "efa_staffing_plan_exception_target_identity_valid",
      sql`${table.targetKind} = 'base' and ${table.baseId} is not null`,
    ),
    check("efa_staffing_plan_exception_date_valid", sql`${table.date} ~ '^\\d{4}-\\d{2}-\\d{2}$'`),
    check("efa_staffing_plan_exception_version_positive", sql`${table.version} > 0`),
    check("efa_staffing_plan_exception_slots_array", sql`jsonb_typeof(${table.slots}) = 'array'`),
  ],
);

export const efaStaffingPlanAudit = pgTable(
  "efa_staffing_plan_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => efaStaffingPlan.id, { onDelete: "restrict" }),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    version: integer("version").notNull(),
    state: jsonb("state").$type<Record<string, unknown>>().notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    unique("efa_staffing_plan_audit_plan_version_unique").on(table.planId, table.version),
    check("efa_staffing_plan_audit_version_positive", sql`${table.version} > 0`),
    check("efa_staffing_plan_audit_state_object", sql`jsonb_typeof(${table.state}) = 'object'`),
  ],
);

export const efaStaffingPlanExceptionAudit = pgTable(
  "efa_staffing_plan_exception_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    exceptionId: uuid("exception_id")
      .notNull()
      .references(() => efaStaffingPlanException.id, { onDelete: "restrict" }),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    version: integer("version").notNull(),
    state: jsonb("state").$type<Record<string, unknown>>().notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    unique("efa_staffing_plan_exception_audit_version_unique").on(table.exceptionId, table.version),
    check("efa_staffing_plan_exception_audit_version_positive", sql`${table.version} > 0`),
    check(
      "efa_staffing_plan_exception_audit_state_object",
      sql`jsonb_typeof(${table.state}) = 'object'`,
    ),
  ],
);

export const efaEpisode = pgTable(
  "efa_episode",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientCreationKey: uuid("client_creation_key").notNull(),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    originGuardId: uuid("origin_guard_id").notNull(),
    eventAt: timestamp("event_at").notNull(),
    motive: text("motive"),
    address: text("address"),
    interventionNumber: text("intervention_number"),
    state: text("state").notNull().default("draft"),
    closedAt: timestamp("closed_at"),
    cancelledAt: timestamp("cancelled_at"),
    cancelledFromState: text("cancelled_from_state"),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_episode_origin_owner_guard_fk",
      columns: [table.originGuardId, table.ownerUserId],
      foreignColumns: [efaGuard.id, efaGuard.ownerUserId],
    }).onDelete("restrict"),
    unique("efa_episode_owner_creation_key_unique").on(table.ownerUserId, table.clientCreationKey),
    unique("efa_episode_id_owner_unique").on(table.id, table.ownerUserId),
    unique("efa_episode_id_guard_owner_unique").on(
      table.id,
      table.originGuardId,
      table.ownerUserId,
    ),
    check("efa_episode_version_positive", sql`${table.version} > 0`),
    check("efa_episode_state_allowed", sql`${table.state} in ('draft', 'closed')`),
    check(
      "efa_episode_closure_state_valid",
      sql`(${table.state} = 'draft' and ${table.closedAt} is null) or (${table.state} = 'closed' and ${table.closedAt} is not null)`,
    ),
    check(
      "efa_episode_cancelled_from_state_valid",
      sql`(${table.cancelledAt} is null and ${table.cancelledFromState} is null) or (${table.cancelledAt} is not null and ${table.cancelledFromState} = ${table.state} and ${table.cancelledFromState} in ('draft', 'closed'))`,
    ),
    check(
      "efa_episode_optional_text_bounds",
      sql`(${table.motive} is null or char_length(${table.motive}) <= 2000) and (${table.address} is null or char_length(${table.address}) <= 1000) and (${table.interventionNumber} is null or char_length(${table.interventionNumber}) <= 100)`,
    ),
  ],
);

export const efaEpisodeAudit = pgTable(
  "efa_episode_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    episodeId: uuid("episode_id")
      .notNull()
      .references(() => efaEpisode.id, { onDelete: "restrict" }),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    operationId: uuid("operation_id").notNull(),
    action: text("action").notNull(),
    versionBefore: integer("version_before"),
    versionAfter: integer("version_after").notNull(),
    beforeState: jsonb("before_state").$type<Record<string, unknown> | null>(),
    afterState: jsonb("after_state").$type<Record<string, unknown>>().notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    unique("efa_episode_audit_episode_version_unique").on(table.episodeId, table.versionAfter),
    unique("efa_episode_audit_operation_unique").on(table.episodeId, table.operationId),
    unique("efa_episode_audit_id_episode_unique").on(table.id, table.episodeId),
    check(
      "efa_episode_audit_action_allowed",
      sql`${table.action} in ('created', 'updated', 'closed', 'cancelled', 'reactivated')`,
    ),
    check(
      "efa_episode_audit_version_transition_valid",
      sql`(${table.versionBefore} is null and ${table.versionAfter} = 1) or (${table.versionBefore} is not null and ${table.versionBefore} > 0 and ${table.versionAfter} = ${table.versionBefore} + 1)`,
    ),
    check(
      "efa_episode_audit_action_version_valid",
      sql`(${table.action} = 'created' and ${table.versionBefore} is null and ${table.versionAfter} = 1) or (${table.action} in ('updated', 'closed', 'cancelled', 'reactivated') and ${table.versionBefore} is not null and ${table.versionAfter} = ${table.versionBefore} + 1)`,
    ),
    check(
      "efa_episode_audit_state_is_object",
      sql`jsonb_typeof(${table.afterState}) = 'object' and (${table.beforeState} is null or jsonb_typeof(${table.beforeState}) = 'object')`,
    ),
    check(
      "efa_episode_audit_state_keys_allowlisted",
      sql`(${table.afterState} - 'eventAt' - 'motive' - 'address' - 'interventionNumber' - 'state' - 'closedAt' - 'cancelledAt' - 'cancelledFromState') = '{}'::jsonb and (${table.beforeState} is null or (${table.beforeState} - 'eventAt' - 'motive' - 'address' - 'interventionNumber' - 'state' - 'closedAt' - 'cancelledAt' - 'cancelledFromState') = '{}'::jsonb)`,
    ),
  ],
);

export const efaEpisodeNotice = pgTable(
  "efa_episode_notice",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    episodeId: uuid("episode_id").notNull(),
    auditId: uuid("audit_id").notNull(),
    recipientUserId: text("recipient_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    readAt: timestamp("read_at"),
  },
  (table) => [
    foreignKey({
      name: "efa_episode_notice_owner_fk",
      columns: [table.episodeId, table.recipientUserId],
      foreignColumns: [efaEpisode.id, efaEpisode.ownerUserId],
    }).onDelete("restrict"),
    foreignKey({
      name: "efa_episode_notice_audit_episode_fk",
      columns: [table.auditId, table.episodeId],
      foreignColumns: [efaEpisodeAudit.id, efaEpisodeAudit.episodeId],
    }).onDelete("restrict"),
    unique("efa_episode_notice_audit_recipient_unique").on(table.auditId, table.recipientUserId),
  ],
);

export const efaEpisodeOperation = pgTable(
  "efa_episode_operation",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    episodeId: uuid("episode_id")
      .notNull()
      .references(() => efaEpisode.id, { onDelete: "restrict" }),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    clientOperationId: uuid("client_operation_id").notNull(),
    action: text("action").notNull(),
    requestHash: text("request_hash").notNull(),
    appliedVersion: integer("applied_version").notNull(),
    changed: boolean("changed").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    unique("efa_episode_operation_episode_client_unique").on(
      table.episodeId,
      table.clientOperationId,
    ),
    check(
      "efa_episode_operation_action_allowed",
      sql`${table.action} in ('created', 'updated', 'closed', 'cancelled', 'reactivated')`,
    ),
    check(
      "efa_episode_operation_create_result_valid",
      sql`${table.action} <> 'created' or (${table.appliedVersion} = 1 and ${table.changed})`,
    ),
    check("efa_episode_operation_version_positive", sql`${table.appliedVersion} > 0`),
    check("efa_episode_operation_hash_sha256", sql`${table.requestHash} ~ '^[0-9a-f]{64}$'`),
  ],
);

export const efaCommunication = pgTable(
  "efa_communication",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    episodeId: uuid("episode_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    clientCreationKey: uuid("client_creation_key").notNull(),
    direction: text("direction").notNull(),
    startedAt: timestamp("started_at"),
    endedAt: timestamp("ended_at"),
    priority: text("priority"),
    state: text("state").notNull().default("draft"),
    version: integer("version").notNull().default(1),
    finalizedAt: timestamp("finalized_at"),
    cancelledAt: timestamp("cancelled_at"),
    cancelledFromState: text("cancelled_from_state"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_communication_episode_owner_fk",
      columns: [table.episodeId, table.ownerUserId],
      foreignColumns: [efaEpisode.id, efaEpisode.ownerUserId],
    }).onDelete("restrict"),
    unique("efa_communication_id_owner_unique").on(table.id, table.ownerUserId),
    unique("efa_communication_id_episode_owner_unique").on(
      table.id,
      table.episodeId,
      table.ownerUserId,
    ),
    unique("efa_communication_owner_creation_key_unique").on(
      table.ownerUserId,
      table.clientCreationKey,
    ),
    check(
      "efa_communication_direction_allowed",
      sql`${table.direction} in ('incoming', 'outgoing')`,
    ),
    check(
      "efa_communication_priority_allowed",
      sql`${table.priority} is null or ${table.priority} in ('red', 'yellow', 'green')`,
    ),
    check(
      "efa_communication_state_allowed",
      sql`(${table.state} = 'draft' and ${table.finalizedAt} is null and ${table.cancelledAt} is null and ${table.cancelledFromState} is null) or (${table.state} = 'finalized' and ${table.finalizedAt} is not null and ${table.priority} is not null and ${table.cancelledAt} is null and ${table.cancelledFromState} is null) or (${table.state} = 'cancelled' and ${table.cancelledAt} is not null and ${table.cancelledFromState} in ('draft', 'finalized') and ((${table.cancelledFromState} = 'draft' and ${table.finalizedAt} is null) or (${table.cancelledFromState} = 'finalized' and ${table.finalizedAt} is not null and ${table.priority} is not null)))`,
    ),
    check("efa_communication_version_positive", sql`${table.version} > 0`),
  ],
);

export const efaCommunicationAudit = pgTable(
  "efa_communication_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    communicationId: uuid("communication_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    operationId: uuid("operation_id").notNull(),
    action: text("action").notNull(),
    versionBefore: integer("version_before"),
    versionAfter: integer("version_after").notNull(),
    beforeState: jsonb("before_state").$type<Record<string, unknown> | null>(),
    afterState: jsonb("after_state").$type<Record<string, unknown>>().notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_communication_audit_communication_fk",
      columns: [table.communicationId, table.ownerUserId],
      foreignColumns: [efaCommunication.id, efaCommunication.ownerUserId],
    }).onDelete("restrict"),
    unique("efa_communication_audit_communication_version_unique").on(
      table.communicationId,
      table.versionAfter,
    ),
    unique("efa_communication_audit_communication_operation_unique").on(
      table.communicationId,
      table.operationId,
    ),
    unique("efa_communication_audit_id_communication_unique").on(table.id, table.communicationId),
    check(
      "efa_communication_audit_action_allowed",
      sql`${table.action} in ('created', 'updated', 'finalized', 'cancelled', 'reactivated')`,
    ),
    check(
      "efa_communication_audit_version_transition_valid",
      sql`(${table.versionBefore} is null and ${table.versionAfter} = 1) or (${table.versionBefore} is not null and ${table.versionBefore} > 0 and ${table.versionAfter} = ${table.versionBefore} + 1)`,
    ),
    check(
      "efa_communication_audit_action_version_valid",
      sql`(${table.action} = 'created' and ${table.versionBefore} is null and ${table.versionAfter} = 1) or (${table.action} in ('updated', 'finalized', 'cancelled', 'reactivated') and ${table.versionBefore} is not null and ${table.versionAfter} = ${table.versionBefore} + 1)`,
    ),
    check(
      "efa_communication_audit_state_is_object",
      sql`jsonb_typeof(${table.afterState}) = 'object' and (${table.beforeState} is null or jsonb_typeof(${table.beforeState}) = 'object')`,
    ),
    check(
      "efa_communication_audit_state_keys_allowlisted",
      sql`(${table.afterState} - 'direction' - 'startedAt' - 'endedAt' - 'priority' - 'state' - 'finalizedAt' - 'cancelledAt' - 'cancelledFromState') = '{}'::jsonb and (${table.beforeState} is null or (${table.beforeState} - 'direction' - 'startedAt' - 'endedAt' - 'priority' - 'state' - 'finalizedAt' - 'cancelledAt' - 'cancelledFromState') = '{}'::jsonb)`,
    ),
  ],
);

export const efaCommunicationOperation = pgTable(
  "efa_communication_operation",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    communicationId: uuid("communication_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    clientOperationId: uuid("client_operation_id").notNull(),
    action: text("action").notNull(),
    requestHash: text("request_hash").notNull(),
    appliedVersion: integer("applied_version").notNull(),
    changed: boolean("changed").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_communication_operation_communication_fk",
      columns: [table.communicationId, table.ownerUserId],
      foreignColumns: [efaCommunication.id, efaCommunication.ownerUserId],
    }).onDelete("restrict"),
    unique("efa_communication_operation_client_unique").on(
      table.communicationId,
      table.clientOperationId,
    ),
    check(
      "efa_communication_operation_action_allowed",
      sql`${table.action} in ('created', 'updated', 'finalized', 'cancelled', 'reactivated')`,
    ),
    check(
      "efa_communication_operation_create_result_valid",
      sql`${table.action} <> 'created' or (${table.appliedVersion} = 1 and ${table.changed})`,
    ),
    check("efa_communication_operation_version_positive", sql`${table.appliedVersion} > 0`),
    check("efa_communication_operation_hash_sha256", sql`${table.requestHash} ~ '^[0-9a-f]{64}$'`),
  ],
);

export const efaCommunicationNotice = pgTable(
  "efa_communication_notice",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    communicationId: uuid("communication_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    auditId: uuid("audit_id").notNull(),
    recipientUserId: text("recipient_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    readAt: timestamp("read_at"),
  },
  (table) => [
    foreignKey({
      name: "efa_communication_notice_owner_fk",
      columns: [table.communicationId, table.ownerUserId],
      foreignColumns: [efaCommunication.id, efaCommunication.ownerUserId],
    }).onDelete("restrict"),
    foreignKey({
      name: "efa_communication_notice_audit_fk",
      columns: [table.auditId, table.communicationId],
      foreignColumns: [efaCommunicationAudit.id, efaCommunicationAudit.communicationId],
    }).onDelete("restrict"),
    check(
      "efa_communication_notice_recipient_is_owner",
      sql`${table.recipientUserId} = ${table.ownerUserId}`,
    ),
    unique("efa_communication_notice_audit_recipient_unique").on(
      table.auditId,
      table.recipientUserId,
    ),
  ],
);

export const efaDispatch = pgTable(
  "efa_dispatch",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    episodeId: uuid("episode_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    baseId: uuid("base_id")
      .notNull()
      .references(() => efaBase.id, { onDelete: "restrict" }),
    institutionId: uuid("institution_id").references(() => efaInstitution.id, {
      onDelete: "restrict",
    }),
    communicationId: uuid("communication_id"),
    clientCreationKey: uuid("client_creation_key").notNull(),
    priority: text("priority"),
    t0At: timestamp("t0_at"),
    t0Status: text("t0_status").notNull().default("not_observed"),
    t1At: timestamp("t1_at"),
    t1Status: text("t1_status").notNull().default("not_observed"),
    t2At: timestamp("t2_at"),
    t2Status: text("t2_status").notNull().default("not_observed"),
    t3At: timestamp("t3_at"),
    t3Status: text("t3_status").notNull().default("not_observed"),
    t4At: timestamp("t4_at"),
    t4Status: text("t4_status").notNull().default("not_observed"),
    t5At: timestamp("t5_at"),
    t5Status: text("t5_status").notNull().default("not_observed"),
    t6At: timestamp("t6_at"),
    t6Status: text("t6_status").notNull().default("not_observed"),
    firstResponseRole: text("first_response_role"),
    firstResponseAt: timestamp("first_response_at"),
    note: text("note"),
    result: text("result"),
    resultClarification: text("result_clarification"),
    state: text("state").notNull().default("draft"),
    version: integer("version").notNull().default(1),
    finalizedAt: timestamp("finalized_at"),
    cancelledAt: timestamp("cancelled_at"),
    cancelledFromState: text("cancelled_from_state"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_dispatch_episode_owner_fk",
      columns: [table.episodeId, table.ownerUserId],
      foreignColumns: [efaEpisode.id, efaEpisode.ownerUserId],
    }).onDelete("restrict"),
    foreignKey({
      name: "efa_dispatch_communication_episode_owner_fk",
      columns: [table.communicationId, table.episodeId, table.ownerUserId],
      foreignColumns: [
        efaCommunication.id,
        efaCommunication.episodeId,
        efaCommunication.ownerUserId,
      ],
    }).onDelete("restrict"),
    unique("efa_dispatch_id_owner_unique").on(table.id, table.ownerUserId),
    unique("efa_dispatch_id_episode_owner_unique").on(table.id, table.episodeId, table.ownerUserId),
    unique("efa_dispatch_owner_creation_key_unique").on(table.ownerUserId, table.clientCreationKey),
    check(
      "efa_dispatch_priority_allowed",
      sql`${table.priority} is null or ${table.priority} in ('red','yellow','green')`,
    ),
    check(
      "efa_dispatch_result_allowed",
      sql`${table.result} is null or ${table.result} in ('transported','treated_at_home','refused','not_located','cancelled','death','not_informed')`,
    ),
    check(
      "efa_dispatch_state_allowed",
      sql`(${table.state} = 'draft' and ${table.finalizedAt} is null and ${table.cancelledAt} is null and ${table.cancelledFromState} is null) or (${table.state} = 'finalized' and ${table.finalizedAt} is not null and ${table.priority} is not null and ${table.result} is not null and ${table.cancelledAt} is null and ${table.cancelledFromState} is null) or (${table.state} = 'cancelled' and ${table.cancelledAt} is not null and ${table.cancelledFromState} in ('draft','finalized') and ((${table.cancelledFromState} = 'draft' and ${table.finalizedAt} is null) or (${table.cancelledFromState} = 'finalized' and ${table.finalizedAt} is not null and ${table.priority} is not null and ${table.result} is not null)))`,
    ),
    check("efa_dispatch_version_positive", sql`${table.version} > 0`),
    check(
      "efa_dispatch_time_observation_statuses_valid",
      sql`(${table.t0Status} in ('observed','not_observed','not_informed','not_applicable') and ((${table.t0Status} = 'observed') = (${table.t0At} is not null))) and (${table.t1Status} in ('observed','not_observed','not_informed','not_applicable') and ((${table.t1Status} = 'observed') = (${table.t1At} is not null))) and (${table.t2Status} in ('observed','not_observed','not_informed','not_applicable') and ((${table.t2Status} = 'observed') = (${table.t2At} is not null))) and (${table.t3Status} in ('observed','not_observed','not_informed','not_applicable') and ((${table.t3Status} = 'observed') = (${table.t3At} is not null))) and (${table.t4Status} in ('observed','not_observed','not_informed','not_applicable') and ((${table.t4Status} = 'observed') = (${table.t4At} is not null))) and (${table.t5Status} in ('observed','not_observed','not_informed','not_applicable') and ((${table.t5Status} = 'observed') = (${table.t5At} is not null))) and (${table.t6Status} in ('observed','not_observed','not_informed','not_applicable') and ((${table.t6Status} = 'observed') = (${table.t6At} is not null)))`,
    ),
  ],
);

export const efaDispatchAudit = pgTable(
  "efa_dispatch_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dispatchId: uuid("dispatch_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    operationId: uuid("operation_id").notNull(),
    action: text("action").notNull(),
    versionBefore: integer("version_before"),
    versionAfter: integer("version_after").notNull(),
    beforeState: jsonb("before_state").$type<Record<string, unknown> | null>(),
    afterState: jsonb("after_state").$type<Record<string, unknown>>().notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_dispatch_audit_dispatch_fk",
      columns: [table.dispatchId, table.ownerUserId],
      foreignColumns: [efaDispatch.id, efaDispatch.ownerUserId],
    }).onDelete("restrict"),
    unique("efa_dispatch_audit_dispatch_version_unique").on(table.dispatchId, table.versionAfter),
    unique("efa_dispatch_audit_dispatch_operation_unique").on(table.dispatchId, table.operationId),
    unique("efa_dispatch_audit_id_dispatch_unique").on(table.id, table.dispatchId),
    check(
      "efa_dispatch_audit_action_allowed",
      sql`${table.action} in ('created','updated','finalized','cancelled','reactivated')`,
    ),
    check(
      "efa_dispatch_audit_version_transition_valid",
      sql`(${table.versionBefore} is null and ${table.versionAfter} = 1) or (${table.versionBefore} > 0 and ${table.versionAfter} = ${table.versionBefore} + 1)`,
    ),
    check(
      "efa_dispatch_audit_state_object",
      sql`jsonb_typeof(${table.afterState}) = 'object' and (${table.beforeState} is null or jsonb_typeof(${table.beforeState}) = 'object')`,
    ),
  ],
);

export const efaDispatchOperation = pgTable(
  "efa_dispatch_operation",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dispatchId: uuid("dispatch_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    clientOperationId: uuid("client_operation_id").notNull(),
    action: text("action").notNull(),
    requestHash: text("request_hash").notNull(),
    appliedVersion: integer("applied_version").notNull(),
    changed: boolean("changed").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_dispatch_operation_dispatch_fk",
      columns: [table.dispatchId, table.ownerUserId],
      foreignColumns: [efaDispatch.id, efaDispatch.ownerUserId],
    }).onDelete("restrict"),
    unique("efa_dispatch_operation_client_unique").on(table.dispatchId, table.clientOperationId),
    check(
      "efa_dispatch_operation_action_allowed",
      sql`${table.action} in ('created','updated','finalized','cancelled','reactivated')`,
    ),
    check(
      "efa_dispatch_operation_create_result_valid",
      sql`${table.action} <> 'created' or (${table.appliedVersion} = 1 and ${table.changed})`,
    ),
    check("efa_dispatch_operation_hash_sha256", sql`${table.requestHash} ~ '^[0-9a-f]{64}$'`),
    check("efa_dispatch_operation_version_positive", sql`${table.appliedVersion} > 0`),
  ],
);

export const efaDispatchNotice = pgTable(
  "efa_dispatch_notice",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dispatchId: uuid("dispatch_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    auditId: uuid("audit_id").notNull(),
    recipientUserId: text("recipient_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    readAt: timestamp("read_at"),
  },
  (table) => [
    foreignKey({
      name: "efa_dispatch_notice_owner_fk",
      columns: [table.dispatchId, table.ownerUserId],
      foreignColumns: [efaDispatch.id, efaDispatch.ownerUserId],
    }).onDelete("restrict"),
    foreignKey({
      name: "efa_dispatch_notice_audit_fk",
      columns: [table.auditId, table.dispatchId],
      foreignColumns: [efaDispatchAudit.id, efaDispatchAudit.dispatchId],
    }).onDelete("restrict"),
    unique("efa_dispatch_notice_audit_recipient_unique").on(table.auditId, table.recipientUserId),
    check(
      "efa_dispatch_notice_recipient_is_owner",
      sql`${table.recipientUserId} = ${table.ownerUserId}`,
    ),
  ],
);

export const efaDispatchContactAttempt = pgTable(
  "efa_dispatch_contact_attempt",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dispatchId: uuid("dispatch_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    clientEventId: uuid("client_event_id").notNull(),
    occurredAt: timestamp("occurred_at").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_dispatch_contact_attempt_dispatch_fk",
      columns: [table.dispatchId, table.ownerUserId],
      foreignColumns: [efaDispatch.id, efaDispatch.ownerUserId],
    }).onDelete("restrict"),
    unique("efa_dispatch_contact_attempt_event_unique").on(table.dispatchId, table.clientEventId),
    check(
      "efa_dispatch_contact_attempt_note_length",
      sql`${table.note} is null or char_length(${table.note}) <= 1000`,
    ),
  ],
);

export const efaSupportRequest = pgTable(
  "efa_support_request",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUserId: text("owner_user_id").notNull(),
    episodeId: uuid("episode_id").notNull(),
    sourceDispatchId: uuid("source_dispatch_id").notNull(),
    responseDispatchId: uuid("response_dispatch_id"),
    clientCreationKey: uuid("client_creation_key").notNull(),
    requestedAt: timestamp("requested_at").notNull(),
    reason: text("reason").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_support_request_episode_owner_fk",
      columns: [table.episodeId, table.ownerUserId],
      foreignColumns: [efaEpisode.id, efaEpisode.ownerUserId],
    }).onDelete("restrict"),
    foreignKey({
      name: "efa_support_request_source_dispatch_fk",
      columns: [table.sourceDispatchId, table.episodeId, table.ownerUserId],
      foreignColumns: [efaDispatch.id, efaDispatch.episodeId, efaDispatch.ownerUserId],
    }).onDelete("restrict"),
    foreignKey({
      name: "efa_support_request_response_dispatch_fk",
      columns: [table.responseDispatchId, table.episodeId, table.ownerUserId],
      foreignColumns: [efaDispatch.id, efaDispatch.episodeId, efaDispatch.ownerUserId],
    }).onDelete("restrict"),
    unique("efa_support_request_id_owner_unique").on(table.id, table.ownerUserId),
    unique("efa_support_request_owner_creation_key_unique").on(
      table.ownerUserId,
      table.clientCreationKey,
    ),
    check(
      "efa_support_request_reason_length",
      sql`char_length(btrim(${table.reason})) between 1 and 1000`,
    ),
    check("efa_support_request_version_positive", sql`${table.version} > 0`),
  ],
);

export const efaSupportRequestAudit = pgTable(
  "efa_support_request_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    supportRequestId: uuid("support_request_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    operationId: uuid("operation_id").notNull(),
    action: text("action").notNull(),
    versionBefore: integer("version_before"),
    versionAfter: integer("version_after").notNull(),
    beforeState: jsonb("before_state").$type<Record<string, unknown> | null>(),
    afterState: jsonb("after_state").$type<Record<string, unknown>>().notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_support_request_audit_request_fk",
      columns: [table.supportRequestId, table.ownerUserId],
      foreignColumns: [efaSupportRequest.id, efaSupportRequest.ownerUserId],
    }).onDelete("restrict"),
    unique("efa_support_request_audit_version_unique").on(
      table.supportRequestId,
      table.versionAfter,
    ),
    unique("efa_support_request_audit_operation_unique").on(
      table.supportRequestId,
      table.operationId,
    ),
    unique("efa_support_request_audit_id_request_unique").on(table.id, table.supportRequestId),
    check(
      "efa_support_request_audit_action_allowed",
      sql`${table.action} in ('created','updated')`,
    ),
    check(
      "efa_support_request_audit_transition_valid",
      sql`(${table.versionBefore} is null and ${table.versionAfter} = 1) or (${table.versionBefore} > 0 and ${table.versionAfter} = ${table.versionBefore} + 1)`,
    ),
    check(
      "efa_support_request_audit_state_object",
      sql`jsonb_typeof(${table.afterState}) = 'object' and (${table.beforeState} is null or jsonb_typeof(${table.beforeState}) = 'object')`,
    ),
  ],
);

export const efaSupportRequestOperation = pgTable(
  "efa_support_request_operation",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    supportRequestId: uuid("support_request_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    clientOperationId: uuid("client_operation_id").notNull(),
    action: text("action").notNull(),
    requestHash: text("request_hash").notNull(),
    appliedVersion: integer("applied_version").notNull(),
    changed: boolean("changed").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_support_request_operation_request_fk",
      columns: [table.supportRequestId, table.ownerUserId],
      foreignColumns: [efaSupportRequest.id, efaSupportRequest.ownerUserId],
    }).onDelete("restrict"),
    unique("efa_support_request_operation_client_unique").on(
      table.supportRequestId,
      table.clientOperationId,
    ),
    check(
      "efa_support_request_operation_action_allowed",
      sql`${table.action} in ('created','updated')`,
    ),
    check(
      "efa_support_request_operation_create_result_valid",
      sql`${table.action} <> 'created' or (${table.appliedVersion} = 1 and ${table.changed})`,
    ),
    check(
      "efa_support_request_operation_hash_sha256",
      sql`${table.requestHash} ~ '^[0-9a-f]{64}$'`,
    ),
    check("efa_support_request_operation_version_positive", sql`${table.appliedVersion} > 0`),
  ],
);

export const efaSupportRequestNotice = pgTable(
  "efa_support_request_notice",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    supportRequestId: uuid("support_request_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    auditId: uuid("audit_id").notNull(),
    recipientUserId: text("recipient_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    readAt: timestamp("read_at"),
  },
  (table) => [
    foreignKey({
      name: "efa_support_request_notice_owner_fk",
      columns: [table.supportRequestId, table.ownerUserId],
      foreignColumns: [efaSupportRequest.id, efaSupportRequest.ownerUserId],
    }).onDelete("restrict"),
    foreignKey({
      name: "efa_support_request_notice_audit_fk",
      columns: [table.auditId, table.supportRequestId],
      foreignColumns: [efaSupportRequestAudit.id, efaSupportRequestAudit.supportRequestId],
    }).onDelete("restrict"),
    unique("efa_support_request_notice_audit_recipient_unique").on(
      table.auditId,
      table.recipientUserId,
    ),
    check(
      "efa_support_request_notice_recipient_is_owner",
      sql`${table.recipientUserId} = ${table.ownerUserId}`,
    ),
  ],
);

export const efaPoliceCoordination = pgTable(
  "efa_police_coordination",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    episodeId: uuid("episode_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    clientCreationKey: uuid("client_creation_key").notNull(),
    initiator: text("initiator").notNull(),
    initiatingDispatchId: uuid("initiating_dispatch_id"),
    placeType: text("place_type").notNull(),
    meetingReference: text("meeting_reference"),
    notes: text("notes"),
    state: text("state").notNull().default("draft"),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_police_coordination_episode_owner_fk",
      columns: [table.episodeId, table.ownerUserId],
      foreignColumns: [efaEpisode.id, efaEpisode.ownerUserId],
    }).onDelete("restrict"),
    foreignKey({
      name: "efa_police_coordination_initiating_dispatch_fk",
      columns: [table.initiatingDispatchId, table.episodeId, table.ownerUserId],
      foreignColumns: [efaDispatch.id, efaDispatch.episodeId, efaDispatch.ownerUserId],
    }).onDelete("restrict"),
    unique("efa_police_coordination_id_episode_owner_unique").on(
      table.id,
      table.episodeId,
      table.ownerUserId,
    ),
    unique("efa_police_coordination_id_owner_unique").on(table.id, table.ownerUserId),
    unique("efa_police_coordination_owner_creation_key_unique").on(
      table.ownerUserId,
      table.clientCreationKey,
    ),
    check(
      "efa_police_coordination_initiator_allowed",
      sql`${table.initiator} in ('central','ambulance')`,
    ),
    check(
      "efa_police_coordination_place_allowed",
      sql`${table.placeType} in ('incident','meeting_point')`,
    ),
    check("efa_police_coordination_state_allowed", sql`${table.state} in ('draft','finalized')`),
    check("efa_police_coordination_version_positive", sql`${table.version} > 0`),
    check(
      "efa_police_coordination_reference_lengths",
      sql`(${table.meetingReference} is null or char_length(${table.meetingReference}) <= 500) and (${table.notes} is null or char_length(${table.notes}) <= 2000)`,
    ),
  ],
);

export const efaPoliceCoordinationDispatch = pgTable(
  "efa_police_coordination_dispatch",
  {
    coordinationId: uuid("coordination_id").notNull(),
    episodeId: uuid("episode_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    dispatchId: uuid("dispatch_id").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.coordinationId, table.dispatchId] }),
    foreignKey({
      name: "efa_police_coordination_dispatch_coordination_fk",
      columns: [table.coordinationId, table.episodeId, table.ownerUserId],
      foreignColumns: [
        efaPoliceCoordination.id,
        efaPoliceCoordination.episodeId,
        efaPoliceCoordination.ownerUserId,
      ],
    }).onDelete("restrict"),
    foreignKey({
      name: "efa_police_coordination_dispatch_dispatch_fk",
      columns: [table.dispatchId, table.episodeId, table.ownerUserId],
      foreignColumns: [efaDispatch.id, efaDispatch.episodeId, efaDispatch.ownerUserId],
    }).onDelete("restrict"),
    unique("efa_police_coordination_dispatch_scope_unique").on(
      table.coordinationId,
      table.dispatchId,
      table.episodeId,
      table.ownerUserId,
    ),
  ],
);

export const efaPoliceCoordinationEvent = pgTable(
  "efa_police_coordination_event",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    coordinationId: uuid("coordination_id").notNull(),
    episodeId: uuid("episode_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    dispatchId: uuid("dispatch_id"),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    clientEventId: uuid("client_event_id").notNull(),
    kind: text("kind").notNull(),
    occurredAt: timestamp("occurred_at"),
    timeStatus: text("time_status").notNull().default("not_observed"),
    note: text("note"),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_police_coordination_event_coordination_fk",
      columns: [table.coordinationId, table.episodeId, table.ownerUserId],
      foreignColumns: [
        efaPoliceCoordination.id,
        efaPoliceCoordination.episodeId,
        efaPoliceCoordination.ownerUserId,
      ],
    }).onDelete("restrict"),
    foreignKey({
      name: "efa_police_coordination_event_linked_dispatch_fk",
      columns: [table.coordinationId, table.dispatchId, table.episodeId, table.ownerUserId],
      foreignColumns: [
        efaPoliceCoordinationDispatch.coordinationId,
        efaPoliceCoordinationDispatch.dispatchId,
        efaPoliceCoordinationDispatch.episodeId,
        efaPoliceCoordinationDispatch.ownerUserId,
      ],
    }).onDelete("restrict"),
    unique("efa_police_coordination_event_id_scope_unique").on(
      table.id,
      table.coordinationId,
      table.ownerUserId,
    ),
    unique("efa_police_coordination_event_client_unique").on(
      table.coordinationId,
      table.clientEventId,
    ),
    check(
      "efa_police_coordination_event_kind_allowed",
      sql`${table.kind} in ('request','response','reiteration','arrival_meeting_point','waiting','actual_meeting')`,
    ),
    check(
      "efa_police_coordination_event_dispatch_scope",
      sql`(${table.kind} in ('request','response','reiteration') and ${table.dispatchId} is null) or (${table.kind} in ('arrival_meeting_point','waiting','actual_meeting') and ${table.dispatchId} is not null)`,
    ),
    check(
      "efa_police_coordination_event_time_status_valid",
      sql`${table.timeStatus} in ('observed','not_observed','not_informed','not_applicable') and ((${table.timeStatus} = 'observed') = (${table.occurredAt} is not null))`,
    ),
    check("efa_police_coordination_event_version_positive", sql`${table.version} > 0`),
    check(
      "efa_police_coordination_event_note_length",
      sql`${table.note} is null or char_length(${table.note}) <= 2000`,
    ),
  ],
);

export const efaPoliceCoordinationAudit = pgTable(
  "efa_police_coordination_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    coordinationId: uuid("coordination_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    operationId: uuid("operation_id").notNull(),
    action: text("action").notNull(),
    versionBefore: integer("version_before"),
    versionAfter: integer("version_after").notNull(),
    beforeState: jsonb("before_state").$type<Record<string, unknown> | null>(),
    afterState: jsonb("after_state").$type<Record<string, unknown>>().notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_police_coordination_audit_fk",
      columns: [table.coordinationId, table.ownerUserId],
      foreignColumns: [efaPoliceCoordination.id, efaPoliceCoordination.ownerUserId],
    }).onDelete("restrict"),
    unique("efa_police_coordination_audit_version_unique").on(
      table.coordinationId,
      table.versionAfter,
    ),
    unique("efa_police_coordination_audit_operation_unique").on(
      table.coordinationId,
      table.operationId,
    ),
    unique("efa_police_coordination_audit_id_scope_unique").on(table.id, table.coordinationId),
    check(
      "efa_police_coordination_audit_action_allowed",
      sql`${table.action} in ('created','updated','event_created','event_updated','dispatches_set')`,
    ),
    check(
      "efa_police_coordination_audit_version_transition_valid",
      sql`(${table.versionBefore} is null and ${table.versionAfter} = 1) or (${table.versionBefore} > 0 and ${table.versionAfter} = ${table.versionBefore} + 1)`,
    ),
    check(
      "efa_police_coordination_audit_state_object",
      sql`jsonb_typeof(${table.afterState}) = 'object' and (${table.beforeState} is null or jsonb_typeof(${table.beforeState}) = 'object')`,
    ),
  ],
);

export const efaPoliceCoordinationOperation = pgTable(
  "efa_police_coordination_operation",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    coordinationId: uuid("coordination_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    clientOperationId: uuid("client_operation_id").notNull(),
    action: text("action").notNull(),
    requestHash: text("request_hash").notNull(),
    appliedVersion: integer("applied_version").notNull(),
    changed: boolean("changed").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_police_coordination_operation_fk",
      columns: [table.coordinationId, table.ownerUserId],
      foreignColumns: [efaPoliceCoordination.id, efaPoliceCoordination.ownerUserId],
    }).onDelete("restrict"),
    unique("efa_police_coordination_operation_client_unique").on(
      table.coordinationId,
      table.clientOperationId,
    ),
    check(
      "efa_police_coordination_operation_action_allowed",
      sql`${table.action} in ('created','updated','event_created','event_updated','dispatches_set')`,
    ),
    check(
      "efa_police_coordination_operation_hash_sha256",
      sql`${table.requestHash} ~ '^[0-9a-f]{64}$'`,
    ),
    check("efa_police_coordination_operation_version_positive", sql`${table.appliedVersion} > 0`),
  ],
);

export const efaPoliceCoordinationNotice = pgTable(
  "efa_police_coordination_notice",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    coordinationId: uuid("coordination_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    auditId: uuid("audit_id").notNull(),
    recipientUserId: text("recipient_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    readAt: timestamp("read_at"),
  },
  (table) => [
    foreignKey({
      name: "efa_police_coordination_notice_owner_fk",
      columns: [table.coordinationId, table.ownerUserId],
      foreignColumns: [efaPoliceCoordination.id, efaPoliceCoordination.ownerUserId],
    }).onDelete("restrict"),
    foreignKey({
      name: "efa_police_coordination_notice_audit_fk",
      columns: [table.auditId, table.coordinationId],
      foreignColumns: [efaPoliceCoordinationAudit.id, efaPoliceCoordinationAudit.coordinationId],
    }).onDelete("restrict"),
    unique("efa_police_coordination_notice_audit_recipient_unique").on(
      table.auditId,
      table.recipientUserId,
    ),
    check(
      "efa_police_coordination_notice_recipient_is_owner",
      sql`${table.recipientUserId} = ${table.ownerUserId}`,
    ),
  ],
);

export const efaObservationCatalog = pgTable(
  "efa_observation_catalog",
  {
    key: text("key").primaryKey(),
    label: text("label").notNull(),
    group: text("group").notNull(),
    competencyReference: text("competency_reference"),
    isActive: boolean("is_active").notNull().default(true),
  },
  (table) => [
    check(
      "efa_observation_catalog_group_allowed",
      sql`${table.group} in ('phone','radio','coordination','duty','record')`,
    ),
    check(
      "efa_observation_catalog_key_label_nonempty",
      sql`char_length(${table.key}) > 0 and char_length(${table.label}) > 0`,
    ),
  ],
);

export const efaObservation = pgTable(
  "efa_observation",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    guardId: uuid("guard_id").notNull(),
    episodeId: uuid("episode_id"),
    contextType: text("context_type").notNull(),
    communicationId: uuid("communication_id"),
    dispatchId: uuid("dispatch_id"),
    coordinationId: uuid("coordination_id"),
    policeEventId: uuid("police_event_id"),
    catalogItemKey: text("catalog_item_key"),
    catalogKeySnapshot: text("catalog_key_snapshot"),
    catalogLabelSnapshot: text("catalog_label_snapshot"),
    catalogGroupSnapshot: text("catalog_group_snapshot"),
    otherDescription: text("other_description"),
    classification: text("classification"),
    comment: text("comment"),
    observedAt: timestamp("observed_at"),
    clientCreationKey: uuid("client_creation_key").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
    recordKind: text("record_kind").notNull().default("conduct"),
    participationLevel: text("participation_level"),
  },
  (table) => [
    foreignKey({
      name: "efa_observation_guard_owner_fk",
      columns: [table.guardId, table.ownerUserId],
      foreignColumns: [efaGuard.id, efaGuard.ownerUserId],
    }).onDelete("restrict"),
    foreignKey({
      name: "efa_observation_episode_guard_owner_fk",
      columns: [table.episodeId, table.guardId, table.ownerUserId],
      foreignColumns: [efaEpisode.id, efaEpisode.originGuardId, efaEpisode.ownerUserId],
    }).onDelete("restrict"),
    foreignKey({
      name: "efa_observation_communication_scope_fk",
      columns: [table.communicationId, table.episodeId, table.ownerUserId],
      foreignColumns: [
        efaCommunication.id,
        efaCommunication.episodeId,
        efaCommunication.ownerUserId,
      ],
    }).onDelete("restrict"),
    foreignKey({
      name: "efa_observation_dispatch_scope_fk",
      columns: [table.dispatchId, table.episodeId, table.ownerUserId],
      foreignColumns: [efaDispatch.id, efaDispatch.episodeId, efaDispatch.ownerUserId],
    }).onDelete("restrict"),
    foreignKey({
      name: "efa_observation_coordination_scope_fk",
      columns: [table.coordinationId, table.episodeId, table.ownerUserId],
      foreignColumns: [
        efaPoliceCoordination.id,
        efaPoliceCoordination.episodeId,
        efaPoliceCoordination.ownerUserId,
      ],
    }).onDelete("restrict"),
    foreignKey({
      name: "efa_observation_police_event_scope_fk",
      columns: [table.policeEventId, table.coordinationId, table.ownerUserId],
      foreignColumns: [
        efaPoliceCoordinationEvent.id,
        efaPoliceCoordinationEvent.coordinationId,
        efaPoliceCoordinationEvent.ownerUserId,
      ],
    }).onDelete("restrict"),
    foreignKey({
      name: "efa_observation_catalog_item_fk",
      columns: [table.catalogItemKey],
      foreignColumns: [efaObservationCatalog.key],
    }).onDelete("restrict"),
    unique("efa_observation_id_owner_unique").on(table.id, table.ownerUserId),
    unique("efa_observation_owner_creation_key_unique").on(
      table.ownerUserId,
      table.clientCreationKey,
    ),
    check(
      "efa_observation_context_allowed",
      sql`${table.contextType} in ('guard','episode','communication','dispatch','coordination','police_event')`,
    ),
    check(
      "efa_observation_exactly_one_context",
      sql`(${table.contextType} = 'guard' and ${table.episodeId} is null and ${table.communicationId} is null and ${table.dispatchId} is null and ${table.coordinationId} is null and ${table.policeEventId} is null) or (${table.contextType} = 'episode' and ${table.episodeId} is not null and ${table.communicationId} is null and ${table.dispatchId} is null and ${table.coordinationId} is null and ${table.policeEventId} is null) or (${table.contextType} = 'communication' and ${table.episodeId} is not null and ${table.communicationId} is not null and ${table.dispatchId} is null and ${table.coordinationId} is null and ${table.policeEventId} is null) or (${table.contextType} = 'dispatch' and ${table.episodeId} is not null and ${table.communicationId} is null and ${table.dispatchId} is not null and ${table.coordinationId} is null and ${table.policeEventId} is null) or (${table.contextType} = 'coordination' and ${table.episodeId} is not null and ${table.communicationId} is null and ${table.dispatchId} is null and ${table.coordinationId} is not null and ${table.policeEventId} is null) or (${table.contextType} = 'police_event' and ${table.episodeId} is not null and ${table.communicationId} is null and ${table.dispatchId} is null and ${table.coordinationId} is not null and ${table.policeEventId} is not null)`,
    ),
    check(
      "efa_observation_classification_allowed",
      sql`(${table.recordKind} = 'conduct' and ${table.classification} is not null and ${table.classification} in ('adequate','needs_improvement')) or (${table.recordKind} = 'participation' and ${table.classification} is null)`,
    ),
    check(
      "efa_observation_other_description_required",
      sql`(${table.recordKind} = 'participation' and ${table.catalogItemKey} is null and ${table.catalogKeySnapshot} is null and ${table.otherDescription} is null) or (${table.recordKind} = 'conduct' and ((${table.catalogItemKey} is not null and ${table.otherDescription} is null) or (${table.catalogItemKey} is null and ${table.catalogKeySnapshot} = 'other' and ${table.otherDescription} is not null and char_length(trim(${table.otherDescription})) > 0)))`,
    ),
    check(
      "efa_observation_record_kind_allowed",
      sql`${table.recordKind} in ('conduct','participation')`,
    ),
    check(
      "efa_observation_participation_level_allowed",
      sql`(${table.recordKind} = 'conduct' and ${table.participationLevel} is null) or (${table.recordKind} = 'participation' and ${table.participationLevel} is not null and ${table.participationLevel} in ('observation_only','consultation','active_guidance','direct_leadership'))`,
    ),
    check(
      "efa_observation_record_shape_valid",
      sql`(${table.recordKind} = 'conduct' and ${table.catalogKeySnapshot} is not null and ${table.catalogLabelSnapshot} is not null and ${table.catalogGroupSnapshot} is not null and ${table.classification} is not null and ${table.participationLevel} is null) or (${table.recordKind} = 'participation' and ${table.participationLevel} is not null and ${table.catalogItemKey} is null and ${table.catalogKeySnapshot} is null and ${table.catalogLabelSnapshot} is null and ${table.catalogGroupSnapshot} is null and ${table.otherDescription} is null and ${table.classification} is null)`,
    ),
    check(
      "efa_observation_text_bounds",
      sql`((${table.recordKind} = 'conduct' and ${table.catalogKeySnapshot} is not null and ${table.catalogLabelSnapshot} is not null and ${table.catalogGroupSnapshot} is not null and char_length(${table.catalogKeySnapshot}) <= 100 and char_length(${table.catalogLabelSnapshot}) <= 200 and char_length(${table.catalogGroupSnapshot}) <= 30 and (${table.otherDescription} is null or char_length(${table.otherDescription}) <= 1000)) or (${table.recordKind} = 'participation' and ${table.catalogKeySnapshot} is null and ${table.catalogLabelSnapshot} is null and ${table.catalogGroupSnapshot} is null and ${table.otherDescription} is null)) and (${table.comment} is null or char_length(${table.comment}) <= 1000)`,
    ),
    check("efa_observation_version_positive", sql`${table.version} > 0`),
  ],
);

export const efaObservationAudit = pgTable(
  "efa_observation_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    observationId: uuid("observation_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    operationId: uuid("operation_id").notNull(),
    action: text("action").notNull(),
    versionBefore: integer("version_before"),
    versionAfter: integer("version_after").notNull(),
    beforeState: jsonb("before_state").$type<Record<string, unknown> | null>(),
    afterState: jsonb("after_state").$type<Record<string, unknown>>().notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_observation_audit_owner_fk",
      columns: [table.observationId, table.ownerUserId],
      foreignColumns: [efaObservation.id, efaObservation.ownerUserId],
    }).onDelete("restrict"),
    unique("efa_observation_audit_version_unique").on(table.observationId, table.versionAfter),
    unique("efa_observation_audit_operation_unique").on(table.observationId, table.operationId),
    unique("efa_observation_audit_id_scope_unique").on(table.id, table.observationId),
    check("efa_observation_audit_action_allowed", sql`${table.action} in ('created','updated')`),
    check(
      "efa_observation_audit_version_transition_valid",
      sql`(${table.versionBefore} is null and ${table.versionAfter} = 1) or (${table.versionBefore} > 0 and ${table.versionAfter} = ${table.versionBefore} + 1)`,
    ),
    check(
      "efa_observation_audit_state_objects",
      sql`jsonb_typeof(${table.afterState}) = 'object' and (${table.beforeState} is null or jsonb_typeof(${table.beforeState}) = 'object')`,
    ),
  ],
);

export const efaObservationOperation = pgTable(
  "efa_observation_operation",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    observationId: uuid("observation_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    clientOperationId: uuid("client_operation_id").notNull(),
    action: text("action").notNull(),
    requestHash: text("request_hash").notNull(),
    appliedVersion: integer("applied_version").notNull(),
    changed: boolean("changed").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "efa_observation_operation_owner_fk",
      columns: [table.observationId, table.ownerUserId],
      foreignColumns: [efaObservation.id, efaObservation.ownerUserId],
    }).onDelete("restrict"),
    unique("efa_observation_operation_client_unique").on(
      table.observationId,
      table.clientOperationId,
    ),
    check(
      "efa_observation_operation_action_allowed",
      sql`${table.action} in ('created','updated')`,
    ),
    check("efa_observation_operation_hash_sha256", sql`${table.requestHash} ~ '^[0-9a-f]{64}$'`),
    check("efa_observation_operation_version_positive", sql`${table.appliedVersion} > 0`),
  ],
);

export const efaObservationNotice = pgTable(
  "efa_observation_notice",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    observationId: uuid("observation_id").notNull(),
    ownerUserId: text("owner_user_id").notNull(),
    auditId: uuid("audit_id").notNull(),
    recipientUserId: text("recipient_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    readAt: timestamp("read_at"),
  },
  (table) => [
    foreignKey({
      name: "efa_observation_notice_owner_fk",
      columns: [table.observationId, table.ownerUserId],
      foreignColumns: [efaObservation.id, efaObservation.ownerUserId],
    }).onDelete("restrict"),
    foreignKey({
      name: "efa_observation_notice_audit_fk",
      columns: [table.auditId, table.observationId],
      foreignColumns: [efaObservationAudit.id, efaObservationAudit.observationId],
    }).onDelete("restrict"),
    unique("efa_observation_notice_audit_recipient_unique").on(
      table.auditId,
      table.recipientUserId,
    ),
    check(
      "efa_observation_notice_recipient_is_owner",
      sql`${table.recipientUserId} = ${table.ownerUserId}`,
    ),
  ],
);

// Daily roster: one row per guard date. The plan is loaded the evening before and confirmed once
// the guard ends. Times are minutes from the midnight of the roster date.
export const dailyRoster = pgTable(
  "daily_roster",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    date: text("date").notNull(),
    status: text("status").notNull().default("planned"),
    version: integer("version").notNull().default(1),
    plannedByUserId: text("planned_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    plannedAt: timestamp("planned_at").notNull().defaultNow(),
    confirmedByUserId: text("confirmed_by_user_id").references(() => user.id, {
      onDelete: "restrict",
    }),
    confirmedAt: timestamp("confirmed_at"),
  },
  (table) => [
    unique("daily_roster_date_unique").on(table.date),
    check("daily_roster_date_valid", sql`${table.date} ~ '^\\d{4}-\\d{2}-\\d{2}$'`),
    check("daily_roster_version_positive", sql`${table.version} > 0`),
    check(
      "daily_roster_confirmation_shape",
      sql`(${table.status} = 'planned' and ${table.confirmedByUserId} is null and ${table.confirmedAt} is null) or (${table.status} = 'confirmed' and ${table.confirmedByUserId} is not null and ${table.confirmedAt} is not null)`,
    ),
  ],
);

export const dailyRosterEntry = pgTable(
  "daily_roster_entry",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    rosterId: uuid("roster_id")
      .notNull()
      .references(() => dailyRoster.id, { onDelete: "restrict" }),
    stage: text("stage").notNull(),
    position: integer("position").notNull(),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => compensatoryStaff.id, { onDelete: "restrict" }),
    kind: text("kind").notNull(),
    unit: text("unit"),
    startMinute: integer("start_minute"),
    endMinute: integer("end_minute"),
    note: text("note"),
  },
  (table) => [
    unique("daily_roster_entry_position_unique").on(table.rosterId, table.stage, table.position),
    index("daily_roster_entry_staff_idx").on(table.staffId),
    check("daily_roster_entry_stage_allowed", sql`${table.stage} in ('planned', 'worked')`),
    check(
      "daily_roster_entry_shape",
      sql`(${table.kind} in ('guard', 'floating') and ${table.unit} is not null and ${table.startMinute} is not null and ${table.endMinute} is not null and ${table.startMinute} >= 0 and ${table.endMinute} > ${table.startMinute} and ${table.endMinute} <= 2880) or (${table.kind} in ('leave', 'compensatory') and ${table.startMinute} is null and ${table.endMinute} is null)`,
    ),
    check(
      "daily_roster_entry_text_length",
      sql`(${table.unit} is null or char_length(btrim(${table.unit})) between 1 and 40) and (${table.note} is null or char_length(btrim(${table.note})) between 1 and 300)`,
    ),
  ],
);

export const staffExtraActivity = pgTable(
  "staff_extra_activity",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => compensatoryStaff.id, { onDelete: "restrict" }),
    date: text("date").notNull(),
    kind: text("kind").notNull(),
    // Place of a trip or name of an event. No patient data.
    description: text("description"),
    // Hours typed for a trip, in minutes and final; null for events and old trips without hours.
    minutes: integer("minutes"),
    startMinute: integer("start_minute"),
    endMinute: integer("end_minute"),
    status: text("status").notNull().default("active"),
    version: integer("version").notNull().default(1),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("staff_extra_activity_date_idx").on(table.date),
    index("staff_extra_activity_staff_idx").on(table.staffId),
    check("staff_extra_activity_date_valid", sql`${table.date} ~ '^\\d{4}-\\d{2}-\\d{2}$'`),
    check("staff_extra_activity_status_allowed", sql`${table.status} in ('active', 'void')`),
    check(
      "staff_extra_activity_shape",
      sql`${table.kind} in ('trip', 'event') and ${table.description} is not null`,
    ),
    check(
      "staff_extra_activity_minutes_valid",
      sql`${table.minutes} is null or (${table.kind} = 'trip' and ${table.minutes} between 0 and 4320)`,
    ),
    check(
      "staff_extra_activity_description_length",
      sql`${table.description} is null or char_length(btrim(${table.description})) between 1 and 120`,
    ),
    check(
      "staff_extra_activity_times_valid",
      sql`(${table.startMinute} is null and ${table.endMinute} is null) or (${table.startMinute} is not null and ${table.startMinute} between 0 and 2879 and (${table.endMinute} is null or (${table.endMinute} > ${table.startMinute} and ${table.endMinute} <= 4320)))`,
    ),
    check("staff_extra_activity_version_positive", sql`${table.version} > 0`),
  ],
);

export const calendarHoliday = pgTable(
  "calendar_holiday",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    date: text("date").notNull(),
    name: text("name").notNull(),
    kind: text("kind").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    unique("calendar_holiday_date_unique").on(table.date),
    check("calendar_holiday_date_valid", sql`${table.date} ~ '^\\d{4}-\\d{2}-\\d{2}$'`),
    check("calendar_holiday_name_valid", sql`char_length(btrim(${table.name})) between 1 and 120`),
    check("calendar_holiday_kind_allowed", sql`${table.kind} in ('holiday', 'non_working')`),
  ],
);

export const dailyRosterAudit = pgTable(
  "daily_roster_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    entity: text("entity").notNull(),
    // No foreign key: the trail must survive the removal of a holiday.
    entityId: uuid("entity_id").notNull(),
    action: text("action").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    operationId: uuid("operation_id").notNull(),
    reason: text("reason"),
    beforeState: jsonb("before_state").$type<Record<string, unknown> | null>(),
    afterState: jsonb("after_state").$type<Record<string, unknown> | null>(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    index("daily_roster_audit_entity_idx").on(table.entity, table.entityId),
    check(
      "daily_roster_audit_entity_allowed",
      sql`${table.entity} in ('roster', 'activity', 'destination', 'holiday')`,
    ),
    check(
      "daily_roster_audit_action_allowed",
      sql`${table.action} in ('planned', 'confirmed', 'corrected', 'created', 'updated', 'voided', 'removed')`,
    ),
    check(
      "daily_roster_audit_correction_reason",
      sql`${table.action} not in ('corrected', 'voided') or (${table.reason} is not null and char_length(btrim(${table.reason})) between 1 and 500)`,
    ),
  ],
);

// Hours a reemplazante can cover, apart from the compensatory balance. Worked hours are never
// stored here: they are read from the confirmed rosters.
export const replacementHoursEntry = pgTable(
  "replacement_hours_entry",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientOperationId: uuid("client_operation_id").notNull(),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => compensatoryStaff.id, { onDelete: "restrict" }),
    kind: text("kind").notNull(),
    date: text("date").notNull(),
    detail: text("detail").notNull(),
    minutes: integer("minutes").notNull(),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdByName: text("created_by_name").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    voidedAt: timestamp("voided_at"),
    voidedByUserId: text("voided_by_user_id").references(() => user.id, { onDelete: "restrict" }),
    voidedByName: text("voided_by_name"),
    voidReason: text("void_reason"),
  },
  (table) => [
    unique("replacement_hours_entry_operation_unique").on(table.clientOperationId),
    index("replacement_hours_entry_staff_idx").on(table.staffId),
    check("replacement_hours_entry_date_valid", sql`${table.date} ~ '^\\d{4}-\\d{2}-\\d{2}$'`),
    check(
      "replacement_hours_entry_detail_valid",
      sql`char_length(btrim(${table.detail})) between 1 and 500`,
    ),
    check(
      "replacement_hours_entry_minutes_valid",
      sql`(${table.kind} = 'causal' and ${table.minutes} between 1 and 600000) or (${table.kind} = 'adjustment' and ${table.minutes} <> 0 and ${table.minutes} between -600000 and 600000)`,
    ),
    check(
      "replacement_hours_entry_void_shape",
      sql`(${table.voidedAt} is null and ${table.voidedByUserId} is null and ${table.voidedByName} is null and ${table.voidReason} is null) or (${table.voidedAt} is not null and ${table.voidedByUserId} is not null and ${table.voidedByName} is not null and ${table.voidReason} is not null and char_length(btrim(${table.voidReason})) between 1 and 500)`,
    ),
  ],
);

export const shiftChangeRequest = pgTable(
  "shift_change_request",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientOperationId: uuid("client_operation_id").notNull(),
    clientPayloadHash: text("client_payload_hash").notNull(),
    requesterStaffId: uuid("requester_staff_id")
      .notNull()
      .references(() => compensatoryStaff.id, { onDelete: "restrict" }),
    requesterName: text("requester_name").notNull(),
    requesterMobile: text("requester_mobile").notNull(),
    requesterEmail: text("requester_email").notNull(),
    counterpartStaffId: uuid("counterpart_staff_id")
      .notNull()
      .references(() => compensatoryStaff.id, { onDelete: "restrict" }),
    counterpartName: text("counterpart_name").notNull(),
    counterpartMobile: text("counterpart_mobile").notNull(),
    coverage: text("coverage").notNull(),
    guardDate: text("guard_date").notNull(),
    returnDate: text("return_date").notNull(),
    partialStart: text("partial_start"),
    partialEnd: text("partial_end"),
    note: text("note"),
    phase: text("phase").notNull().default("pending"),
    version: integer("version").notNull().default(1),
    decisionAt: timestamp("decision_at"),
    decisionByUserId: text("decision_by_user_id").references(() => user.id, {
      onDelete: "restrict",
    }),
    decisionReason: text("decision_reason"),
    cancelledAt: timestamp("cancelled_at"),
    cancellationByUserId: text("cancellation_by_user_id").references(() => user.id, {
      onDelete: "restrict",
    }),
    cancellationReason: text("cancellation_reason"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    unique("shift_change_request_operation_unique").on(table.clientOperationId),
    check("shift_change_request_hash_valid", sql`${table.clientPayloadHash} ~ '^[0-9a-f]{64}$'`),
    check(
      "shift_change_request_agents_differ",
      sql`${table.requesterStaffId} <> ${table.counterpartStaffId}`,
    ),
    check(
      "shift_change_request_dates_valid",
      sql`${table.guardDate} ~ '^\\d{4}-\\d{2}-\\d{2}$' and ${table.returnDate} ~ '^\\d{4}-\\d{2}-\\d{2}$'`,
    ),
    check(
      "shift_change_request_coverage_shape",
      sql`(${table.coverage} = 'complete' and ${table.partialStart} is null and ${table.partialEnd} is null) or (${table.coverage} = 'partial' and ${table.partialStart} is not null and ${table.partialEnd} is not null and ${table.partialStart} ~ '^([01]\\d|2[0-3]):[0-5]\\d$' and ${table.partialEnd} ~ '^([01]\\d|2[0-3]):[0-5]\\d$' and ${table.partialStart} <> ${table.partialEnd})`,
    ),
    check(
      "shift_change_request_note_valid",
      sql`${table.note} is null or char_length(btrim(${table.note})) between 1 and 1000`,
    ),
    check(
      "shift_change_request_phase_allowed",
      sql`${table.phase} in ('pending','approved','rejected','cancelled')`,
    ),
    check("shift_change_request_version_positive", sql`${table.version} > 0`),
    index("shift_change_request_phase_date_idx").on(table.phase, table.guardDate),
  ],
);

export const shiftChangeRequestAudit = pgTable(
  "shift_change_request_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => shiftChangeRequest.id, { onDelete: "restrict" }),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    actorName: text("actor_name").notNull(),
    action: text("action").notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
    reason: text("reason").notNull(),
    versionBefore: integer("version_before").notNull(),
    versionAfter: integer("version_after").notNull(),
  },
  (table) => [
    check(
      "shift_change_request_audit_action_allowed",
      sql`${table.action} in ('approved','rejected','cancelled')`,
    ),
    check(
      "shift_change_request_audit_transition",
      sql`${table.versionAfter} = ${table.versionBefore} + 1`,
    ),
    check(
      "shift_change_request_audit_reason_valid",
      sql`char_length(btrim(${table.reason})) between 1 and 1000`,
    ),
    unique("shift_change_request_audit_version_unique").on(table.requestId, table.versionAfter),
  ],
);

// Same columns as the compensatory pair, so one notification store serves both circuits.
export const shiftChangeNotification = pgTable(
  "shift_change_notification",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => shiftChangeRequest.id, { onDelete: "restrict" }),
    decisionVersion: integer("decision_version").notNull(),
    decision: text("decision").notNull(),
    recipientKind: text("recipient_kind").notNull(),
    recipient: text("recipient"),
    status: text("status").notNull(),
    reason: text("reason").notNull(),
    subject: text("subject").notNull(),
    text: text("text").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    reviewedByUserId: text("reviewed_by_user_id").references(() => user.id, {
      onDelete: "restrict",
    }),
    reviewedAt: timestamp("reviewed_at"),
    idempotencyKey: text("idempotency_key"),
    providerId: text("provider_id"),
    lastAttemptAt: timestamp("last_attempt_at"),
  },
  (table) => [
    check("shift_change_notification_version_positive", sql`${table.decisionVersion} > 1`),
    check(
      "shift_change_notification_decision_allowed",
      sql`${table.decision} in ('approved','rejected')`,
    ),
    check(
      "shift_change_notification_recipient_kind_allowed",
      sql`${table.recipientKind} in ('requester','counterpart','admin')`,
    ),
    check(
      "shift_change_notification_status_allowed",
      sql`${table.status} in ('pending_review','pending_recipient','pending_configuration','sending','uncertain','failed','accepted','delivered')`,
    ),
    check(
      "shift_change_notification_recipient_state_consistent",
      sql`(${table.recipient} is null and ${table.status} = 'pending_recipient') or (${table.recipient} is not null and ${table.status} <> 'pending_recipient')`,
    ),
    check(
      "shift_change_notification_reason_valid",
      sql`char_length(btrim(${table.reason})) between 1 and 1000`,
    ),
    unique("shift_change_notification_request_decision_recipient_unique").on(
      table.requestId,
      table.decisionVersion,
      table.recipientKind,
    ),
    index("shift_change_notification_review_idx").on(table.status, table.createdAt),
  ],
);

export const shiftChangeNotificationAttempt = pgTable(
  "shift_change_notification_attempt",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    notificationId: uuid("notification_id")
      .notNull()
      .references(() => shiftChangeNotification.id, { onDelete: "restrict" }),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    clientOperationId: uuid("client_operation_id").notNull(),
    payloadHash: text("payload_hash").notNull(),
    recipient: text("recipient").notNull(),
    status: text("status").notNull(),
    requestedAt: timestamp("requested_at").notNull().defaultNow(),
    completedAt: timestamp("completed_at"),
    providerId: text("provider_id"),
  },
  (table) => [
    unique("shift_change_notification_attempt_actor_operation_unique").on(
      table.actorUserId,
      table.clientOperationId,
    ),
    check(
      "shift_change_notification_attempt_hash_valid",
      sql`${table.payloadHash} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      "shift_change_notification_attempt_status_allowed",
      sql`${table.status} in ('sending','pending_configuration','failed','uncertain','accepted','delivered')`,
    ),
    index("shift_change_notification_attempt_notification_idx").on(
      table.notificationId,
      table.requestedAt,
    ),
  ],
);

export const newsCategory = pgTable(
  "news_category",
  {
    id: uuid("id").primaryKey(),
    name: text("name").notNull(),
    color: text("color").notNull(),
    archived: boolean("archived").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("news_category_name_unique").on(sql`lower(${table.name})`),
    check("news_category_name_valid", sql`char_length(btrim(${table.name})) between 1 and 30`),
    check(
      "news_category_color_valid",
      sql`${table.color} in ('teal', 'orange', 'blue', 'green', 'violet', 'gray')`,
    ),
  ],
);

export const newsPost = pgTable(
  "news_post",
  {
    id: uuid("id").primaryKey(),
    /** Readable address, set when the story is first published. */
    slug: text("slug"),
    version: integer("version").notNull().default(1),
    title: text("title").notNull(),
    subtitle: text("subtitle").notNull(),
    summary: text("summary").notNull(),
    body: text("body").notNull(),
    categoryId: uuid("category_id").references(() => newsCategory.id, { onDelete: "restrict" }),
    important: boolean("important").notNull().default(false),
    /** Object in the photo bucket; the file itself is never in the database. */
    photoId: uuid("photo_id"),
    /** The main story of the home; at most one, and only while published. */
    pinned: boolean("pinned").notNull().default(false),
    status: text("status").notNull(),
    publishedAt: timestamp("published_at"),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdByName: text("created_by_name").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedByUserId: text("updated_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    updatedByName: text("updated_by_name").notNull(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("news_post_published_idx").on(table.status, table.publishedAt),
    uniqueIndex("news_post_slug_unique").on(table.slug),
    uniqueIndex("news_post_one_pinned_unique")
      .on(table.pinned)
      .where(sql`${table.pinned}`),
    check("news_post_title_valid", sql`char_length(btrim(${table.title})) between 1 and 140`),
    check(
      "news_post_text_valid",
      sql`char_length(${table.subtitle}) <= 200 and char_length(${table.summary}) <= 300 and char_length(${table.body}) <= 20000`,
    ),
    check("news_post_status_valid", sql`${table.status} in ('draft', 'published', 'archived')`),
    check(
      "news_post_published_shape",
      sql`${table.status} <> 'published' or ${table.publishedAt} is not null`,
    ),
    check("news_post_pinned_shape", sql`not ${table.pinned} or ${table.status} = 'published'`),
  ],
);

// Absences informed to Human Resources. The catalog of articles lives in the code; only the
// motives added by coordination are stored.
export const hrMotive = pgTable(
  "hr_motive",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    article: text("article"),
    clause: text("clause"),
    /** Normalized name, article and clause, so the same motive is not added twice. */
    matchKey: text("match_key").notNull(),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    unique("hr_motive_match_unique").on(table.matchKey),
    check("hr_motive_name_valid", sql`char_length(btrim(${table.name})) between 1 and 120`),
    check(
      "hr_motive_reference_valid",
      sql`(${table.article} is null or char_length(btrim(${table.article})) between 1 and 10) and (${table.clause} is null or (${table.article} is not null and char_length(btrim(${table.clause})) between 1 and 5))`,
    ),
  ],
);

// One report per closed day, created by its first download. `snapshot` is the last downloaded
// content, frozen once sent; the Excel file itself is never stored.
export const hrReport = pgTable(
  "hr_report",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    date: text("date").notNull(),
    status: text("status").notNull().default("pending"),
    snapshot: jsonb("snapshot").$type<HrReportSnapshot>().notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    unique("hr_report_date_unique").on(table.date),
    check("hr_report_date_valid", sql`${table.date} ~ '^\\d{4}-\\d{2}-\\d{2}$'`),
    check("hr_report_status_allowed", sql`${table.status} in ('pending', 'sent')`),
    check("hr_report_snapshot_object", sql`jsonb_typeof(${table.snapshot}) = 'object'`),
  ],
);

export const hrReportEvent = pgTable(
  "hr_report_event",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reportId: uuid("report_id")
      .notNull()
      .references(() => hrReport.id, { onDelete: "restrict" }),
    action: text("action").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    actorName: text("actor_name").notNull(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    index("hr_report_event_report_idx").on(table.reportId, table.occurredAt),
    check(
      "hr_report_event_action_allowed",
      sql`${table.action} in ('downloaded', 'sent', 'reopened')`,
    ),
  ],
);

export const hrNovelty = pgTable(
  "hr_novelty",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clientOperationId: uuid("client_operation_id").notNull(),
    version: integer("version").notNull().default(1),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => compensatoryStaff.id, { onDelete: "restrict" }),
    // The motive is copied so the record keeps what was informed if the catalog changes.
    motiveKey: text("motive_key").notNull(),
    motiveName: text("motive_name").notNull(),
    article: text("article"),
    clause: text("clause"),
    startDate: text("start_date").notNull(),
    endDate: text("end_date"),
    note: text("note"),
    /** HR is not told before this day. */
    presentFrom: text("present_from"),
    /** False when it only belongs to the agent history. */
    inReport: boolean("in_report").notNull().default(true),
    /** Set only when the report that informs it is sent. */
    reportId: uuid("report_id").references(() => hrReport.id, { onDelete: "restrict" }),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdByName: text("created_by_name").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    voidedAt: timestamp("voided_at"),
    voidedByName: text("voided_by_name"),
    voidReason: text("void_reason"),
  },
  (table) => [
    unique("hr_novelty_operation_unique").on(table.clientOperationId),
    uniqueIndex("hr_novelty_same_absence_unique")
      .on(table.staffId, table.motiveKey, table.startDate)
      .where(sql`${table.voidedAt} is null`),
    index("hr_novelty_start_idx").on(table.startDate),
    index("hr_novelty_report_idx").on(table.reportId),
    check("hr_novelty_version_positive", sql`${table.version} > 0`),
    check(
      "hr_novelty_dates_valid",
      sql`${table.startDate} ~ '^\\d{4}-\\d{2}-\\d{2}$' and (${table.endDate} is null or (${table.endDate} ~ '^\\d{4}-\\d{2}-\\d{2}$' and ${table.endDate} > ${table.startDate}))`,
    ),
    check(
      "hr_novelty_present_from_valid",
      sql`${table.presentFrom} is null or ${table.presentFrom} ~ '^\\d{4}-\\d{2}-\\d{2}$'`,
    ),
    check(
      "hr_novelty_note_valid",
      sql`${table.note} is null or char_length(btrim(${table.note})) between 1 and 300`,
    ),
    check(
      "hr_novelty_void_shape",
      sql`(${table.voidedAt} is null and ${table.voidedByName} is null and ${table.voidReason} is null) or (${table.voidedAt} is not null and ${table.voidedByName} is not null and ${table.voidReason} is not null and char_length(btrim(${table.voidReason})) between 1 and 300)`,
    ),
  ],
);

export const hrNoveltyAudit = pgTable(
  "hr_novelty_audit",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    noveltyId: uuid("novelty_id")
      .notNull()
      .references(() => hrNovelty.id, { onDelete: "restrict" }),
    action: text("action").notNull(),
    actorUserId: text("actor_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    beforeState: jsonb("before_state").$type<Record<string, unknown> | null>(),
    afterState: jsonb("after_state").$type<Record<string, unknown> | null>(),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    index("hr_novelty_audit_novelty_idx").on(table.noveltyId),
    check(
      "hr_novelty_audit_action_allowed",
      sql`${table.action} in ('created', 'updated', 'voided')`,
    ),
  ],
);
