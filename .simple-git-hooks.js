module.exports = {
  "pre-commit": "pnpm exec lint-staged && node ./scripts/secrets-guard.mjs",
  "commit-msg": "pnpm exec tsx ./scripts/verify-commit.ts",
};
