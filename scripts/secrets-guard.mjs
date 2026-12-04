#!/usr/bin/env node
/**
 * pre-commit 密钥拦截（由 .simple-git-hooks.js 调用）。
 *
 * 策略：fail-closed —— 只有「确认扫过、且扫干净」才放行。
 *   - 找到 gitleaks → 只扫「已暂存」的改动，命中即阻断。
 *   - 找不到 gitleaks → 阻断，并打印安装指引。
 *   - gitleaks 存在但跑不起来 / 非预期退出码 → 同样阻断。
 *
 * 为什么从 fail-open 改成 fail-closed：
 * fail-open 的「没装就放行」看起来不打扰开发，实际后果是「工具没装」和
 * 「检查通过」在终端里长得几乎一样。一旦 PATH 没刷新（典型场景：winget 装完
 * 但编辑器还是旧的环境快照），防线会静默消失，而没人会察觉。
 * 现在绕过必须显式执行 `git commit --no-verify`——把一个主动的、看得见的
 * 决定交还给提交者，而不是替他把风险藏起来。
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const CONFIG = ".gitleaks.toml";
const isWin = process.platform === "win32";
const paint = (s, code) => `\x1b[${code}m${s}\x1b[0m`;
const exe = isWin ? "gitleaks.exe" : "gitleaks";

/**
 * PATH 之外再探一遍常见安装位置。
 * 单独处理「装了但终端环境没刷新」这种最常见的情况：此时 PATH 里查不到，
 * 但二进制就在磁盘上，能直接找到就不该误拦。
 */
function candidatePaths() {
  const home = homedir();
  const list = isWin
    ? [
        join(process.env.LOCALAPPDATA ?? "", "Microsoft", "WinGet", "Links", exe),
        join(process.env.ProgramFiles ?? "", "WinGet", "Links", exe),
        join(process.env.ProgramData ?? "", "chocolatey", "bin", exe),
        join(home, "scoop", "shims", exe),
        join(home, ".local", "bin", exe),
      ]
    : [
        "/opt/homebrew/bin/gitleaks",
        "/usr/local/bin/gitleaks",
        "/usr/bin/gitleaks",
        join(home, ".local", "bin", "gitleaks"),
        join(home, "go", "bin", "gitleaks"),
      ];
  return list.filter((p) => p && existsSync(p));
}

function spawn(bin, args) {
  return spawnSync(bin, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
}

/**
 * 返回 { bin, version } 或 { bin: null, broken } —— broken 非空表示
 * 二进制存在但执行失败，用于给出比「未安装」更准确的提示。
 */
function resolveGitleaks() {
  let broken = null;
  for (const bin of ["gitleaks", ...candidatePaths()]) {
    const r = spawn(bin, ["version"]);
    if (!r.error && r.status === 0) {
      return { bin, version: (r.stdout || "").trim() };
    }
    // ENOENT = 这个位置根本没有；其它错误说明有文件但跑不起来
    if (r.error?.code !== "ENOENT" && !broken) {
      broken = { bin, detail: r.error?.message || r.stderr?.trim() || `退出码 ${r.status}` };
    }
  }
  return { bin: null, broken };
}

function printMissingGuide() {
  console.log(
    [
      "",
      paint("✖  未找到 gitleaks，提交已阻止。", "31"),
      "",
      "  提交前扫描是 fail-closed 的：工具缺失时不放行。",
      "  否则「没检查」会和「检查通过」长得一样，防线会静默消失。",
      "",
      "  安装（一次即可）：",
      "    Windows  winget install --id Gitleaks.Gitleaks -e",
      "             或 choco install gitleaks / scoop install gitleaks",
      "    macOS    brew install gitleaks",
      "    Linux    见 https://github.com/gitleaks/gitleaks#installing",
      "",
      "  装完请重开终端（环境变量需要刷新）。",
      "",
      "  确认要跳过本次检查：git commit --no-verify",
      "",
    ].join("\n"),
  );
}

function printBrokenGuide(broken) {
  console.log(
    [
      "",
      paint("✖  找到 gitleaks 但无法执行，提交已阻止。", "31"),
      "",
      `  路径：${broken.bin === "gitleaks" ? "gitleaks（PATH 中）" : broken.bin}`,
      `  原因：${broken.detail}`,
      "",
      "  本次检查未完成，不等于没有密钥。请先修复再提交。",
      "",
      "  确认要跳过本次检查：git commit --no-verify",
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

function printAbnormalGuide(status, stderr) {
  console.log(
    [
      "",
      paint(`✖  gitleaks 运行异常（退出码 ${status}），提交已阻止。`, "31"),
      "",
      "  这不是「发现密钥」，而是工具或配置出错，本次检查未完成。",
      "  排查：gitleaks dir . --config .gitleaks.toml",
      "",
    ].join("\n"),
  );
  if (stderr) console.log(`${stderr.trim()}\n`);
  console.log("  确认要跳过本次检查：git commit --no-verify\n");
}

const { bin, version, broken } = resolveGitleaks();

if (!bin) {
  if (broken) printBrokenGuide(broken);
  else printMissingGuide();
  process.exit(1);
}

// 8.19 起 `protect` 子命令更名为 `git`，老版本要回退
const parsed = (version || "").match(/^(\d+)\.(\d+)/);
const major = parsed ? Number(parsed[1]) : 8;
const minor = parsed ? Number(parsed[2]) : 30;
const useGitSubcommand = major > 8 || (major === 8 && minor >= 19);

const result = spawn(bin, [
  ...(useGitSubcommand ? ["git", "--staged"] : ["protect", "--staged"]),
  "--redact",
  "--verbose",
  "--config",
  CONFIG,
]);

// 退出码 0：扫过且干净——唯一放行的路径
if (result.status === 0) {
  console.log(paint("✔  暂存区未发现密钥。", "32"));
  process.exit(0);
}

// 退出码 1：gitleaks 的「发现泄露」
if (result.status === 1) {
  const detail = [result.stdout, result.stderr].filter(Boolean).join("\n").trim();
  if (detail) process.stdout.write(`${detail}\n`);
  printHitGuide();
  process.exit(1);
}

// 其它退出码：环境/配置异常。不知道有没有泄露，按 fail-closed 阻断。
printAbnormalGuide(result.status, result.stderr);
process.exit(1);
