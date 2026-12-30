import { and, asc, desc, eq, like, ne, or, sql } from "drizzle-orm";
import { getDatabase } from "../db/index.server";
import { accountAccess, accountRoleGrant, newsCategory, newsPost, user } from "../db/schema";
import type {
  AdminNewsPost,
  NewsArticle,
  NewsCategory,
  NewsCategoryColor,
  NewsStatus,
} from "./news";
import { createNewsService, type NewsStore } from "./news.server";

const readerColumns = {
  id: newsPost.id,
  slug: newsPost.slug,
  title: newsPost.title,
  subtitle: newsPost.subtitle,
  summary: newsPost.summary,
  important: newsPost.important,
  photoId: newsPost.photoId,
  publishedAt: newsPost.publishedAt,
  categoryName: newsCategory.name,
  categoryColor: newsCategory.color,
};
const adminColumns = {
  id: newsPost.id,
  slug: newsPost.slug,
  version: newsPost.version,
  title: newsPost.title,
  subtitle: newsPost.subtitle,
  summary: newsPost.summary,
  body: newsPost.body,
  categoryId: newsPost.categoryId,
  photoId: newsPost.photoId,
  important: newsPost.important,
  pinned: newsPost.pinned,
  status: newsPost.status,
  publishedAt: newsPost.publishedAt,
  updatedAt: newsPost.updatedAt,
  updatedByName: newsPost.updatedByName,
};

function toReader<
  T extends { categoryName: string | null; categoryColor: string | null; publishedAt: Date | null },
>({ categoryName, categoryColor, publishedAt, ...row }: T) {
  return {
    ...row,
    // The table does not allow a published story without its date.
    publishedAt: publishedAt!,
    category: categoryName
      ? { name: categoryName, color: categoryColor as NewsCategoryColor }
      : null,
  };
}

export function createNewsStore(database?: ReturnType<typeof getDatabase>): NewsStore {
  return {
    transaction(work) {
      return (database ?? getDatabase()).transaction(async (db) => {
        const published = eq(newsPost.status, "published");
        return work({
          async findAdministrator(userId) {
            const rows = await db
              .select({ name: user.name })
              .from(accountAccess)
              .innerJoin(accountRoleGrant, eq(accountRoleGrant.userId, accountAccess.userId))
              .innerJoin(user, eq(user.id, accountAccess.userId))
              .where(
                and(
                  eq(accountAccess.userId, userId),
                  eq(accountAccess.isActive, true),
                  eq(accountRoleGrant.role, "admin"),
                ),
              )
              .limit(1);
            return rows[0] ?? null;
          },
          async listPublished({ limit, offset }) {
            const rows = await db
              .select(readerColumns)
              .from(newsPost)
              .leftJoin(newsCategory, eq(newsCategory.id, newsPost.categoryId))
              .where(published)
              .orderBy(desc(newsPost.publishedAt), desc(newsPost.id))
              .limit(limit)
              .offset(offset);
            return rows.map(toReader);
          },
          async findPinned() {
            const rows = await db
              .select(readerColumns)
              .from(newsPost)
              .leftJoin(newsCategory, eq(newsCategory.id, newsPost.categoryId))
              .where(and(published, eq(newsPost.pinned, true)))
              .limit(1);
            return rows[0] ? toReader(rows[0]) : null;
          },
          async findPublished(key) {
            const rows = await db
              .select({ ...readerColumns, body: newsPost.body })
              .from(newsPost)
              .leftJoin(newsCategory, eq(newsCategory.id, newsPost.categoryId))
              .where(
                and(published, "id" in key ? eq(newsPost.id, key.id) : eq(newsPost.slug, key.slug)),
              )
              .limit(1);
            return rows[0] ? (toReader(rows[0]) as NewsArticle) : null;
          },
          async findSlugs(base) {
            // One publication at a time, so two equal titles cannot take the same link.
            await db.execute(sql`select pg_advisory_xact_lock(hashtext('news_post_slug'))`);
            const rows = await db
              .select({ slug: newsPost.slug })
              .from(newsPost)
              .where(or(eq(newsPost.slug, base), like(newsPost.slug, `${base}-%`)));
            return rows.map((row) => row.slug!);
          },
          async listPosts() {
            const rows = await db
              .select(adminColumns)
              .from(newsPost)
              .orderBy(desc(newsPost.updatedAt), desc(newsPost.id));
            return rows as AdminNewsPost[];
          },
          async findPost(id) {
            const rows = await db
              .select(adminColumns)
              .from(newsPost)
              .where(eq(newsPost.id, id))
              .limit(1);
            return (rows[0] as AdminNewsPost | undefined) ?? null;
          },
          async listCategories() {
            const rows = await db
              .select({
                id: newsCategory.id,
                name: newsCategory.name,
                color: newsCategory.color,
                archived: newsCategory.archived,
              })
              .from(newsCategory)
              .orderBy(asc(newsCategory.name));
            return rows as NewsCategory[];
          },
          async findPhotoStatuses(photoId) {
            const rows = await db
              .select({ status: newsPost.status })
              .from(newsPost)
              .where(eq(newsPost.photoId, photoId));
            return rows.map((row) => row.status as NewsStatus);
          },
          async unpinOthers(id) {
            // One at a time, so two administrators fixing stories at once do not collide.
            await db.execute(sql`select pg_advisory_xact_lock(hashtext('news_post_pinned'))`);
            // The version moves too, so an open editor cannot fix the old story again by accident.
            await db
              .update(newsPost)
              .set({ pinned: false, version: sql`${newsPost.version} + 1` })
              .where(and(eq(newsPost.pinned, true), ne(newsPost.id, id)));
          },
          async insertPost(id, post, by) {
            const rows = await db
              .insert(newsPost)
              .values({
                id,
                ...post,
                createdByUserId: by.userId,
                createdByName: by.name,
                updatedByUserId: by.userId,
                updatedByName: by.name,
              })
              .onConflictDoNothing({ target: newsPost.id })
              .returning({ id: newsPost.id });
            return rows.length > 0;
          },
          async updatePost(id, version, post, by) {
            const rows = await db
              .update(newsPost)
              .set({
                ...post,
                version: version + 1,
                updatedByUserId: by.userId,
                updatedByName: by.name,
                updatedAt: sql`now()`,
              })
              .where(and(eq(newsPost.id, id), eq(newsPost.version, version)))
              .returning({ id: newsPost.id });
            return rows.length > 0;
          },
          async upsertCategory({ id, ...category }) {
            await db
              .insert(newsCategory)
              .values({ id, ...category })
              .onConflictDoUpdate({ target: newsCategory.id, set: category });
          },
        });
      });
    },
  };
}

export const news = createNewsService(createNewsStore());
