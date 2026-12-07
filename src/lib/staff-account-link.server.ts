import { and, eq, sql } from "drizzle-orm";
import { getDatabase } from "../db/index.server";
import {
  accountAccess,
  accountRoleGrant,
  compensatoryStaff,
  staffAccountLink,
  staffAccountLinkAudit,
} from "../db/schema";

export type StaffAccountLink = { staffId: string; userId: string };
type LinkAudit = StaffAccountLink & { action: "linked" | "unlinked"; actorUserId: string };

export type StaffAccountLinkTransaction = {
  isAdministrator(userId: string): Promise<boolean>;
  /** Serializes link changes so the one-to-one checks cannot race. */
  lock(): Promise<void>;
  staffExists(staffId: string): Promise<boolean>;
  accountExists(userId: string): Promise<boolean>;
  listLinks(): Promise<StaffAccountLink[]>;
  insertLink(link: StaffAccountLink & { linkedByUserId: string }): Promise<void>;
  deleteLink(staffId: string): Promise<void>;
  appendAudit(entry: LinkAudit): Promise<void>;
};

export type StaffAccountLinkStore = {
  transaction<T>(work: (tx: StaffAccountLinkTransaction) => Promise<T>): Promise<T>;
};

export function createStaffAccountLinkService(store: StaffAccountLinkStore) {
  function run<T>(actorUserId: string, work: (tx: StaffAccountLinkTransaction) => Promise<T>) {
    return store.transaction(async (tx) => {
      if (!(await tx.isAdministrator(actorUserId)))
        throw new Error("Se requiere administración vigente");
      return work(tx);
    });
  }

  return {
    list(actorUserId: string) {
      return run(actorUserId, (tx) => tx.listLinks());
    },
    link(actorUserId: string, { staffId, userId }: StaffAccountLink) {
      return run(actorUserId, async (tx) => {
        await tx.lock();
        if (!(await tx.staffExists(staffId))) throw new Error("No se encontró el agente");
        if (!(await tx.accountExists(userId))) throw new Error("No se encontró la cuenta");
        const links = await tx.listLinks();
        const current = links.find((link) => link.staffId === staffId);
        if (current?.userId === userId) return;
        if (current) throw new Error("El agente ya tiene una cuenta vinculada");
        if (links.some((link) => link.userId === userId))
          throw new Error("La cuenta ya está vinculada a otro agente");
        await tx.insertLink({ staffId, userId, linkedByUserId: actorUserId });
        await tx.appendAudit({ staffId, userId, action: "linked", actorUserId });
      });
    },
    unlink(actorUserId: string, { staffId, userId }: StaffAccountLink) {
      return run(actorUserId, async (tx) => {
        await tx.lock();
        const current = (await tx.listLinks()).find((link) => link.staffId === staffId);
        if (current?.userId !== userId)
          throw new Error("El vínculo cambió; actualiza la página antes de continuar");
        await tx.deleteLink(staffId);
        await tx.appendAudit({ staffId, userId, action: "unlinked", actorUserId });
      });
    },
  };
}

const drizzleStore: StaffAccountLinkStore = {
  transaction(work) {
    return getDatabase().transaction(async (db) =>
      work({
        async isAdministrator(userId) {
          const rows = await db
            .select({ userId: accountAccess.userId })
            .from(accountAccess)
            .innerJoin(accountRoleGrant, eq(accountRoleGrant.userId, accountAccess.userId))
            .where(
              and(
                eq(accountAccess.userId, userId),
                eq(accountAccess.isActive, true),
                eq(accountRoleGrant.role, "admin"),
              ),
            );
          return rows.length > 0;
        },
        async lock() {
          await db.execute(sql`select pg_advisory_xact_lock(71420262)`);
        },
        async staffExists(staffId) {
          const rows = await db
            .select({ id: compensatoryStaff.id })
            .from(compensatoryStaff)
            .where(eq(compensatoryStaff.id, staffId));
          return rows.length > 0;
        },
        // Only provisioned accounts have access rows; technical users are excluded.
        async accountExists(userId) {
          const rows = await db
            .select({ userId: accountAccess.userId })
            .from(accountAccess)
            .where(eq(accountAccess.userId, userId));
          return rows.length > 0;
        },
        listLinks: () =>
          db
            .select({ staffId: staffAccountLink.staffId, userId: staffAccountLink.userId })
            .from(staffAccountLink),
        async insertLink(link) {
          await db.insert(staffAccountLink).values(link);
        },
        async deleteLink(staffId) {
          await db.delete(staffAccountLink).where(eq(staffAccountLink.staffId, staffId));
        },
        async appendAudit(entry) {
          await db.insert(staffAccountLinkAudit).values(entry);
        },
      }),
    );
  },
};

export const staffAccountLinks = createStaffAccountLinkService(drizzleStore);
