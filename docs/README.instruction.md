# 本地开发环境账号密码速查

以下均为 `docker-compose.yml` 中的本地默认值，仅限开发环境，生产环境不要使用（生产数据库和 OSS 凭证走各自的 `.env` 配置）。
所有端口都只在 `127.0.0.1` 上暴露（`db` / `testdb` / `minio` 除外，见各自说明），不要直接暴露到公网。

## 端口总表

| 服务               | 宿主端口 | 说明                          |
| ------------------ | -------- | ----------------------------- |
| PostgreSQL（开发） | 5433     | `db`                          |
| PostgreSQL（测试） | 5480     | `testdb`，需 `--profile test` |
| MinIO S3 API       | 9000     | dev 对象存储                  |
| MinIO Console      | 9001     | dev 对象存储面板              |

## PostgreSQL

| 服务             | 主机端口 | 用户名   | 密码     | 数据库         |
| ---------------- | -------- | -------- | -------- | -------------- |
| db（开发库）     | 5433     | postgres | password | earthworm      |
| testdb（测试库） | 5480     | test     | password | earthworm_test |

连接示例：

```bash
# 开发库
psql -h localhost -p 5433 -U postgres -d earthworm

# 或直接起 psql 交互终端
docker compose exec db psql -U postgres -d earthworm
```

```text
postgresql://postgres:password@localhost:5433/earthworm
postgresql://test:password@localhost:5480/earthworm_test
```

## MinIO（dev 对象存储）

| 项目                | 值                                       |
| ------------------- | ---------------------------------------- |
| 管理面板（Console） | http://localhost:9001                    |
| S3 API 端点         | http://localhost:9000                    |
| 账号                | `MINIO_ROOT_USER`，默认 `minioadmin`     |
| 密码                | `MINIO_ROOT_PASSWORD`，默认 `minioadmin` |

账号密码可在根目录 `.env` 中通过 `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` 覆盖；改动后需重建 minio 容器生效。

面板里常用操作：浏览 `earthworm` 桶（私有，匿名访问已关闭）、查 `tts/` 前缀的 30 天过期规则、创建 service account。

## Langfuse（追踪 / 提示词托管）

**本地自托管栈已下线。** 早先 `docker-compose.yml` 里那一整套（`langfuse-web` / `worker` / `clickhouse` /
`redis` / 独立的 PG + MinIO，端口 3002 / 3030 / 8124 / 6380 / 5454 / 9095-9096）连同本地镜像一起删掉了，
根目录 compose 现在只有 `db` / `testdb` / `minio` / `minio-init`，`pnpm docker:start` 不会再起追踪栈。
所以 `localhost:3002` 打不开是正常的，别去排查容器。

本地需要看 trace 时，直接连云端，把下面两项填进 `apps/api/.env`：

| 变量                                          | 说明                                                              |
| --------------------------------------------- | ----------------------------------------------------------------- |
| `LANGFUSE_BASE_URL`                           | 默认 `https://cloud.langfuse.com`（自托管过的话记得改回来）       |
| `LANGFUSE_PUBLIC_KEY` / `LANGFUSE_SECRET_KEY` | 去 Langfuse 项目设置里取真实 key；**任一留空 = 整条追踪自动禁用** |

`LANGFUSE_*` 是 fail-open 的：没配就不上报，不影响流水线跑任务。提示词托管走同一套变量，
变量名与硬性条件见 `docs/env/README.env.dev.md` 的 3.5 节。

线上不部署 Langfuse（ECS 2 核 2G 跑不动，官方单机建议 4C16G），`apps/api` 直接出站写 `cloud.langfuse.com`，
只在 `apps/api/deploy/.env.prod` 填 `LANGFUSE_*`，详见 `README.env.prod.md`。
