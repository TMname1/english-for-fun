import { describe, expect, it } from "vitest";

import { buildWordDiff } from "../wordDiff";

/** 用 {+x+} 表示绿色补上的字母、{-x-} 表示红色划掉的字母，方便肉眼校验 */
function render(diff: ReturnType<typeof buildWordDiff>) {
  return diff
    .map((segment) => {
      if (segment.type === "missing") return `{+${segment.text}+}`;
      if (segment.type === "extra") return `{-${segment.text}-}`;
      return segment.text;
    })
    .join("");
}

describe("buildWordDiff", () => {
  it("完全打对时不产生任何标记", () => {
    expect(buildWordDiff("apple", "apple")).toEqual([{ type: "same", text: "apple" }]);
    expect(render(buildWordDiff("apple", "apple"))).toBe("apple");
  });

  it("多打字母时标成 extra（红色划掉）", () => {
    expect(render(buildWordDiff("cat", "catt"))).toBe("cat{-t-}");
    expect(render(buildWordDiff("hello", "helloo"))).toBe("hello{-o-}");
  });

  it("少打字母时标成 missing（绿色补上）", () => {
    expect(render(buildWordDiff("cat", "ct"))).toBe("c{+a+}t");
    expect(render(buildWordDiff("different", "diferent"))).toBe("dif{+f+}erent");
  });

  it("字母顺序打错时把字母放回正确顺序，空位用绿色字母填充", () => {
    // receive -> recieve：i / e 打反
    expect(render(buildWordDiff("receive", "recieve"))).toBe("rec{+e+}i{-e-}ve");
    expect(render(buildWordDiff("like", "liek"))).toBe("li{+k+}e{-k-}");
    expect(render(buildWordDiff("because", "becuase"))).toBe("bec{+a+}u{-a-}se");
    expect(render(buildWordDiff("language", "langauge"))).toBe("lang{+u+}a{-u-}ge");
  });

  it("去掉划掉的字母、保留绿色字母后，读起来就是正确单词", () => {
    const cases: [string, string][] = [
      ["receive", "recieve"],
      ["like", "liek"],
      ["because", "becuase"],
      ["language", "langauge"],
      ["different", "diferent"],
      ["cat", "catt"],
      ["cat", "ct"],
      ["apple", ""],
      ["", "abc"],
    ];

    for (const [target, input] of cases) {
      const corrected = buildWordDiff(target, input)
        .filter((segment) => segment.type !== "extra")
        .map((segment) => segment.text)
        .join("");

      expect(corrected.toLocaleLowerCase()).toBe(target.toLocaleLowerCase());
    }
  });

  it("比较时忽略大小写，展示时保留正确单词原本的字符", () => {
    expect(buildWordDiff("Apple", "apple")).toEqual([{ type: "same", text: "Apple" }]);
    expect(render(buildWordDiff("Apple", "Aple"))).toBe("Ap{+p+}le");
  });

  it("空输入时整个单词都是少打的", () => {
    expect(buildWordDiff("word", "")).toEqual([{ type: "missing", text: "word" }]);
  });
});
