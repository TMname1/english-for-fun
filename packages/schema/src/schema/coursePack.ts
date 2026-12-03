import { createId } from "@paralleldrive/cuid2";
import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * 课程包分类：只是标签，不影响学习/转写/播放流程。
 * - non-music：普通对话、演讲、课程等
 * - music：音乐 / MV（视频内容也可能是 MV）
 */
export const COURSE_CATEGORIES = ["non-music", "music"] as const;
export type CourseCategory = (typeof COURSE_CATEGORIES)[number];
export const DEFAULT_COURSE_CATEGORY: CourseCategory = "non-music";

export const coursePack = pgTable("course_packs", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => createId()),
  order: integer("order").notNull(),
  title: text("title").notNull(),
  description: text("description").default(""),
  cover: text("cover"),
  /** 课程分类：non-music（非音乐，默认）/ music（音乐），仅作展示与筛选 */
  category: text("category", { enum: COURSE_CATEGORIES })
    .notNull()
    .default(DEFAULT_COURSE_CATEGORY),
  /** 课程配套视频链接（原 courses.video 列，随删除分课程功能迁移至此） */
  video: text("video").default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").$onUpdateFn(() => new Date()),
});
