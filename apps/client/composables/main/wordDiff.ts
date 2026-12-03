export type DiffSegmentType = "same" | "missing" | "extra";

export interface DiffSegment {
  type: DiffSegmentType;
  /**
   * same：用户打对了的字母
   * missing：正确单词里有、但用户少打的字母（绿色）
   * extra：用户多打出来的字母（红色删除线）
   */
  text: string;
}

function pushSegment(segments: DiffSegment[], type: DiffSegmentType, char: string) {
  const last = segments[segments.length - 1];
  if (last && last.type === type) {
    last.text += char;
    return;
  }
  segments.push({ type, text: char });
}

/**
 * 以正确单词为骨架，逐字母对比用户输入，生成「纠正后的样子」。
 *
 * 对齐方式是最长公共子序列（LCS），所以字母顺序错位时会自然拆成
 * 「错误位置多打的字母划掉 + 正确位置少打的字母补上」，
 * 拼起来读就是正确的单词。
 *
 * 大小写不敏感（比较时统一转小写），展示时保留各自原本的字符。
 */
export function buildWordDiff(target: string, input: string): DiffSegment[] {
  const n = target.length;
  const m = input.length;

  if (n === 0) {
    return m === 0 ? [] : [{ type: "extra", text: input }];
  }
  if (m === 0) {
    return [{ type: "missing", text: target }];
  }

  const lowerTarget = target.toLocaleLowerCase();
  const lowerInput = input.toLocaleLowerCase();

  // dp[i][j] = target[i:] 与 input[j:] 的最长公共子序列长度
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));

  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] =
        lowerTarget[i] === lowerInput[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const segments: DiffSegment[] = [];
  let i = 0;
  let j = 0;

  while (i < n && j < m) {
    if (lowerTarget[i] === lowerInput[j]) {
      pushSegment(segments, "same", target[i]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      // 正确单词里这个位置的字母用户没打出来
      pushSegment(segments, "missing", target[i]);
      i++;
    } else {
      // 用户在这个位置多打了字母
      pushSegment(segments, "extra", input[j]);
      j++;
    }
  }

  while (i < n) pushSegment(segments, "missing", target[i++]);
  while (j < m) pushSegment(segments, "extra", input[j++]);

  return segments;
}
