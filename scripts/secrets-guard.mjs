#!/usr/bin/env node
/**
 * pre-commit 密钥拦截（由 .simple-git-hooks.js 调用）。
 *
 * 策略：
 *   - 装了 gitleaks → 只扫「已暂存」的改动，命中就阻断提交。
 *   - 没装 gitleaks → 打印安装指引后放行，不阻塞开发。CI 会兜底。
 *
 * 为什么默认放行而不是阻塞：如果钩子因为"工具没装"而失败，
 * 所有人都会去用 --no-verify，防线等于没有。宁可少一层，也不要空转。
 */
import { spawnSync } from "node:child_process";

const CONFIG = ".gitleaks.toml";
const isWin = process.platform === "win32";
const paint = (s, code) => `\x1b[${code}m${s}\x1b[0m`;

function run(args) {
  return spawnSync("gitleaks", args, {
    shell: isWin,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function printInstallGuide() {
  console.log(
    [
      "",
      paint("⚠  未检测到 gitleaks，已跳过提交前密钥扫描。", "33"),
      "",
      "  安装后即自动生效（一次即可）：",
      "    Windows  scoop install gitleaks   （或 choco install gitleaks）",
      "    macOS    brew install gitleaks",
      "    Linux    见 https://github.com/gitleaks/gitleaks#installing",
      "",
      "  远端 CI（.github/workflows/secrets.yml）仍会检查，泄露不会因此逃过。",
      "",
    ].join("\n"),
  );
}

function printHitGuide() {
  console.log(
    [
      "",
      paint("✖  检测到疑似密钥，提交已阻止。", "31"),
      "",
      "  分别处理：",
      "    1. 是真密钥 → 从代码中删除，改为从环境变量读取。",
      "       已经提交过的，必须去控制台「轮换」该密钥——历史里仍可读到旧值。",
      "    2. 是误报   → 在 .gitleaks.toml 的 [[allowlists]] 里精确放行，",
      "       并在 description 写清理由，别用宽泛正则。",
      "",
      "  紧急绕过（CI 仍会拦）：git commit --no-verify",
      "",
    ].join("\n"),
  );
}

const version = run(["version"]);
if (version.error || version.status !== 0) {
  printInstallGuide();
  process.exit(0);
}

// 8.19 起 `protect` 子命令更名为 `git`，老版本要回退
const parsed = (version.stdout || "").trim().match(/^(\d+)\.(\d+)/);
const major = parsed ? Number(parsed[1]) : 8;
const minor = parsed ? Number(parsed[2]) : 30;
const useGitSubcommand = major > 8 || (major === 8 && minor >= 19);

const args = [
  ...(useGitSubcommand ? ["git", "--staged"] : ["protect", "--staged"]),
  "--redact",
  "--verbose",
  "--config",
  CONFIG,
];

const result = run(args);

if (result.status === 0) {
  console.log(paint("✔  暂存区未发现密钥。", "32"));
  process.exit(0);
}

if (result.status === 1) {
  const detail = [result.stdout, result.stderr].filter(Boolean).join("\n").trim();
  if (detail) process.stdout.write(`${detail}\n`);
  printHitGuide();
  process.exit(1);
}

// 其它非零退出码：多半是配置写错或环境异常，提示但不阻断
console.log(paint(`⚠  gitleaks 运行异常（退出码 ${result.status}），已跳过本次检查。`, "33"));
if (result.stderr) console.log(result.stderr.trim());
process.exit(0);
