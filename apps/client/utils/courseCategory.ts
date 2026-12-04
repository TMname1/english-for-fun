import type { CourseCategory } from "~/types";

/** 分类的可选项（顺序即界面展示顺序），默认第一项为非音乐 */
export const COURSE_CATEGORY_OPTIONS: Array<{ value: CourseCategory; label: string }> = [
  { value: "non-music", label: "非音乐" },
  { value: "music", label: "音乐" },
];

export const DEFAULT_COURSE_CATEGORY: CourseCategory = "non-music";

/** 分类值 → 中文标签；未知/缺失一律按非音乐展示（兼容加列前的旧数据） */
export function courseCategoryLabel(category?: CourseCategory | string | null): string {
  return category === "music" ? "音乐" : "非音乐";
}

/** 校验任意值是否合法分类，供 JSON 导入等外部输入使用 */
export function isCourseCategory(value: unknown): value is CourseCategory {
  return value === "non-music" || value === "music";
}
