<template>
  <div class="flex w-full flex-col">
    <h2 class="mb-4 text-center text-3xl dark:border-gray-600">课程包列表</h2>
    <template v-if="isLoading">
      <Loading></Loading>
    </template>
    <template v-else>
      <div
        v-if="coursePackStore.coursePacks.length > 0"
        role="tablist"
        class="tabs-boxed tabs mb-4 self-center"
      >
        <button
          v-for="tab in categoryTabs"
          :key="tab.value"
          type="button"
          role="tab"
          class="tab"
          :class="{ 'tab-active': activeCategory === tab.value }"
          @click="activeCategory = tab.value"
        >
          {{ tab.label }}
          <span class="ml-1 text-xs opacity-60">{{ tab.count }}</span>
        </button>
      </div>

      <div class="h-[79vh] overflow-y-auto overflow-x-hidden scrollbar-hide">
        <div
          v-if="filteredCoursePacks.length > 0"
          class="grid auto-rows-fr grid-cols-1 gap-4 px-4 sm:grid-cols-2 sm:px-0 md:grid-cols-3 lg:grid-cols-4"
        >
          <template
            v-for="coursePack in filteredCoursePacks"
            :key="coursePack.id"
          >
            <CoursePackCard
              :coursePack="{
                id: coursePack.id,
                title: coursePack.title,
                description: coursePack.description,
                category: coursePack.category,
              }"
              @cardClick="handleGoToCoursePack"
            ></CoursePackCard>
          </template>
        </div>
        <p
          v-else
          class="mt-16 text-center text-sm opacity-70"
        >
          {{ emptyHint }}
        </p>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";

import type { CourseCategory, CoursePack } from "~/types";
import CoursePackCard from "~/components/courses/CoursePackCard.vue";
import { useNavigation } from "~/composables/useNavigation";
import { useCoursePackStore } from "~/store/coursePack";

type CategoryFilter = "all" | CourseCategory;

const coursePackStore = useCoursePackStore();
const { gotoCourseList } = useNavigation();
const isLoading = ref(false);

const activeCategory = ref<CategoryFilter>("all");

const filteredCoursePacks = computed(() => {
  if (activeCategory.value === "all") return coursePackStore.coursePacks;
  if (activeCategory.value === "music") {
    return coursePackStore.coursePacks.filter((pack) => pack.category === "music");
  }
  return coursePackStore.coursePacks.filter((pack) => pack.category !== "music");
});

const categoryTabs = computed(() => {
  const musicCount = coursePackStore.coursePacks.filter((pack) => pack.category === "music").length;
  const total = coursePackStore.coursePacks.length;
  return [
    { value: "all" as CategoryFilter, label: "全部", count: total },
    { value: "non-music" as CategoryFilter, label: "非音乐", count: total - musicCount },
    { value: "music" as CategoryFilter, label: "音乐", count: musicCount },
  ];
});

const emptyHint = computed(() => {
  if (coursePackStore.coursePacks.length === 0)
    return "还没有课程包，先去「导入视频」或「管理课程」创建吧~";
  if (activeCategory.value === "music") return "还没有音乐类的课程包";
  if (activeCategory.value === "non-music") return "还没有非音乐类的课程包";
  return "暂无课程包";
});

setup();

async function setup() {
  // 课程包分类/内容可能在「管理课程」「导入视频」里变更：已有缓存时静默刷新一次
  if (coursePackStore.coursePacks.length === 0) {
    isLoading.value = true;
    try {
      await coursePackStore.setupCoursePacks();
    } finally {
      isLoading.value = false;
    }
    return;
  }

  void coursePackStore.setupCoursePacks().catch(() => {
    // 静默刷新失败时沿用缓存，不打断浏览
  });
}

function handleGoToCoursePack(coursePack: CoursePack) {
  gotoCourseList(coursePack.id);
}
</script>

<style></style>
