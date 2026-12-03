import { Logger } from "@nestjs/common";
import { NestApplication, NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";

import { AppModule } from "./app/app.module";
import { appGlobalMiddleware } from "./app/useGlobal";

const logger = new Logger("Bootstrap");

/** 正则型来源：localhost 与带随机 hash 的 Pages 预览域名，无法用固定字符串列举。 */
const ORIGIN_PATTERNS: RegExp[] = [
  /^http:\/\/localhost(:\d+)?$/,
  /^http:\/\/earthworm\.cuixueshe\.com(:81)?$/,
  /^https:\/\/([\w-]+?\.)?english-for-fun-d7h\.pages\.dev$/,
];

/**
 * 自有生产前端域名，写死兜底：即使 CORS_ORIGINS 漏配，线上也不会全站登录失败。
 * 必须精确列举，禁止子域通配符 —— bananablog.cc 下还有别的项目，
 * 通配会让无关子域在 credentials:true 下带 Cookie 调用本 API。
 */
const BUILTIN_ORIGINS: string[] = [
  "https://englishforfun.bananablog.cc",
  // 迁移过渡期保留；根域名解绑且观察稳定后删除本行
  "https://bananablog.cc",
];

/** 解析逗号分隔的额外来源；带路径/查询/非 http(s) 的项告警并忽略。 */
function parseExtraOrigins(raw: string | undefined): string[] {
  if (!raw?.trim()) return [];
  const origins: string[] = [];
  for (const item of raw.split(",")) {
    const value = item.trim();
    if (!value) continue;
    try {
      const url = new URL(value);
      if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("protocol");
      if (url.pathname !== "/" || url.search || url.hash) throw new Error("not-an-origin");
      origins.push(url.origin);
    } catch {
      logger.warn(`忽略非法的 CORS_ORIGINS 项：${value}（应形如 https://a.example.com，不带路径）`);
    }
  }
  return origins;
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // 默认 json body 上限 100kb；课程包导入携带逐词时间戳，长视频产物可达数百 KB。
  // useBodyParser 在运行时的 NestApplication 上存在，但当前版本 INestApplication 接口未声明，故按具体类断言。
  (app as NestApplication).useBodyParser("json", { limit: "10mb" });

  // 此处 ConfigModule 已加载 .env；容器内则由 compose env_file 直接注入 process.env。
  const extraOrigins = parseExtraOrigins(process.env.CORS_ORIGINS);
  const allowedOrigins: (string | RegExp)[] = [
    ...BUILTIN_ORIGINS,
    ...extraOrigins,
    ...ORIGIN_PATTERNS,
  ];
  app.enableCors({ origin: allowedOrigins, credentials: true });
  // 浏览器拦截 CORS 时前端没有任何错误信息，启动日志是唯一低成本的排查入口。
  logger.log(
    `CORS 放行来源：${[...BUILTIN_ORIGINS, ...extraOrigins].join(", ")} + ${ORIGIN_PATTERNS.length} 条正则`,
  );

  appGlobalMiddleware(app);
  const config = new DocumentBuilder()
    .setTitle("EarthWorm Swagger")
    .setDescription("The EarthWorm API description")
    .setVersion("v1.0")
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup("/swagger", app, document);
  await app.listen(process.env.PORT || 3001);
}

bootstrap().catch((error: unknown) => {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
