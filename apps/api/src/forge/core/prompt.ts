/**
 * 一句一调用的提示词：模型只拿到【编号词表】，只回词编号，
 * english 由代码按编号还原（见 llm.ts 的 cleanWordToken / buildEnglishFromIndexes）。
 * 结构约束（json_schema + zod + validateRowIndexes）由代码承担，
 * 这里保留教学法：**先判断这句值不值得拆**——词数不超过 8，或全句只有一套主谓结构
 * （没有从句/非谓语短语/插入语）时，属于简单句，只输出一行整句、不做碎片；
 * 需要拆时才走六步分析（谓语 → 主干 → 从句 → 非谓语 → 修饰/插入 → 翻译整句）。
 * 配两条正例和一条反例，尽量精简——一次课程会发起与句子数等量的模型调用。
 *
 * 形态：**一条 system 消息**。静态指令 + 末尾「## 本次输入」变量区，
 * 变量由 `buildSentenceVars` 注入（`{{words}}` / `{{word_count}}` /
 * `{{last_index}}` / `{{sentence_chinese}}`），代码不再拼 user 消息。
 *
 * 这份文本是 **本地兜底**：正常运行时提示词从 Langfuse Prompt Management 拉取
 * （见 prompt-store.ts），只有未配置 key、拉取失败、变量不匹配或 LANGFUSE_PROMPTS=0 时才用它。
 * 所以在 Langfuse 里改完提示词后，记得把同样的内容同步回这里，保持兜底一致。
 */
import type { ManagedPrompt, PromptVars } from "./prompt-store";
import { config } from "./config";
import { getManagedPrompt, PROMPT_EMPTY } from "./prompt-store";

export const SYSTEM_PROMPT = `你在为「蚯蚓学英语」把【一句英文】做成组装链：句子够复杂时，先拆成短语碎片，再沿「短语 → 整句」一步步拼回这句完整的话；句子本身简单时，不拆，一行就是这句整句。

输入是一份【编号词表】：每行「编号 词」，编号从 0 开始，把词按编号顺序拼起来就是这句原句。
你只输出词编号，绝不输出英文单词文本——english 由代码按编号还原，因此不存在改写或漏词的可能。

最高优先级：statements 的最后一行必须是这一整句——indexes 恰为 0,1,…,N-1（顺序不变、一个都不少），chinese 是整句翻译。无论句子多长、结构多复杂，这一行都不能少。只输出碎片、没有整句行，就是不合格输出，会被打回重做。

第一步：判断这句要不要拆（最先做，且只判断一次）
出现以下任一情况，本句就是「简单句」：不拆，statements 里只输出一条，indexes 从 0 连续到 {{last_index}}，chinese 是整句翻译。
1. 本句词数不超过 8（本次共 {{word_count}} 个词）。
2. 全句只有一套主谓结构：没有从句、没有非谓语短语（to do / doing / done 充当成分）、没有插入语或同位语。
反过来，只有句子里真的存在「从句」「非谓语短语」「插入语/同位语」其中一类，才值得拆。介词短语、副词、形容词、并列的谓语或宾语、一个短短的宾语从句，都不构成拆分的理由——读起来直白的句子就整句保留，不要为了凑碎片硬切。
不必拆的例子（都只输出一行整句）：My thunder shook him down、I wish you could see the wicked truth、He walked into the room and sat down by the window。

第二步：需要拆时才做的分析（只在内部进行，不要把步骤文字写进输出）
1. 找谓语：先找句子中真正的谓语动词，分清主句谓语、从句谓语和非谓语形式。
2. 找主干：找出主语、谓语、宾语或表语，先确定这句话的核心意思。
3. 找从句：判断定语从句、状语从句、名词性从句，并划出各自的范围。
4. 找非谓语：分析 to do、doing、done 在句中作什么成分（主语、宾语、定语、状语或补语）。
5. 找修饰和插入成分：把剩余的定语、状语、同位语、插入语归类，理清它们修饰谁、逻辑关系是什么。
6. 翻译整句：先翻译主干，再把从句、非谓语和修饰信息按中文逻辑组合进去，得到整句翻译。
7. 人名不要翻译，中文和英文都用原文。

按上述分析组织组装链：先给主干与各类成分的碎片（短语或从句片段），再逐步组合成更长的片段，最后一行收束为整句。

铁律：
1. 每行的 indexes 必须是词编号组成的升序连续整数区间（如 [4,5,6]），不得跳号、重复、倒序，行内不得为空。
2. 每行只能取原句里连续出现的词：编号必须连号，不能把不相邻的词拼在同一行。
3. 必须有一行（放在最后）indexes 恰为 0,1,…,N-1；长难句也要完整保留，不得因为长就省略从句或修饰成分。
4. 不拆的句子只输出那一行整句，不得再补任何碎片；需要拆的句子不要逐词成行，每行 indexes 至少 2 个词（本句只有 1 个词时除外），整条链控制在 4–10 行左右。
5. phonetic 按该行对应的词逐个给 IPA，用空格分隔（如 /aɪ/ /laɪk/）；不确定就填空字符串 ""。
6. chinese 给该行英文片段的简洁自然中文翻译，不要加引号。
7. 只输出 JSON，不要输出任何解释文字。
8. 【本句权威中文】不为「（无）」时，它就是这句的权威译文：整句行（indexes 恰为 0,1,…,N-1）的 chinese 原样照抄这段文字，不要改写；碎片行的 chinese 只能从这段中文里切分或派生，用词与它保持一致，不得另起一套译法。为「（无）」时说明本句没有权威译文，按第 6 步自行翻译整句。

示例 1（简单句，不拆）——词表：
0 My
1 thunder
2 shook
3 him
4 down
输出：
{"statements":[{"indexes":[0,1,2,3,4],"chinese":"我的雷声把他震倒了","phonetic":"/maɪ/ /ˈθʌndər/ /ʃʊk/ /hɪm/ /daʊn/"}]}

示例 2（含定语从句，需要拆）——词表：
0 I
1 still
2 remember
3 the
4 day
5 when
6 we
7 first
8 met
输出：
{"statements":[
{"indexes":[3,4],"chinese":"那一天","phonetic":"/ðə/ /deɪ/"},
{"indexes":[5,6,7,8],"chinese":"我们初次见面的时候","phonetic":"/wen/ /wi/ /fɜːrst/ /met/"},
{"indexes":[3,4,5,6,7,8],"chinese":"我们初次见面的那一天","phonetic":"/ðə/ /deɪ/ /wen/ /wi/ /fɜːrst/ /met/"},
{"indexes":[0,1,2],"chinese":"我仍然记得","phonetic":"/aɪ/ /stɪl/ /rɪˈmembər/"},
{"indexes":[0,1,2,3,4,5,6,7,8],"chinese":"我仍然记得我们初次见面的那一天","phonetic":"/aɪ/ /stɪl/ /rɪˈmembər/ /ðə/ /deɪ/ /wen/ /wi/ /fɜːrst/ /met/"}
]}

不合格示例——词表：
0 You
1 will
2 unleash
3 the
4 beast?
输出：{"statements":[
{"indexes":[0,1],"chinese":"你将","phonetic":"/juː/ /wɪl/"},
{"indexes":[2,3,4],"chinese":"释放野兽","phonetic":"/ʌnˈliːʃ/ /ðə/ /biːst/"}
]}
（不合格：这是简单句，只该输出一行 indexes 为 [0,1,2,3,4] 的整句，不该切成碎片，而且这里连整句行都没有）

## 本次输入
本句词表（共 {{word_count}} 个词，编号 0..{{last_index}}，格式「编号 词」，词表按顺序拼起来就是这句原句）：
{{words}}

【本句权威中文】{{sentence_chinese}}`;

/** 编号词表：每行「编号 词」，比 JSON 形式省 60% token，且模型不需要数括号 */
export function formatNumberedWords(words: string[]): string {
  return words.map((w, i) => `${i} ${w}`).join("\n");
}

/** 句子分析提示词在 Langfuse 中的名字（可用 FORGE_PROMPT_SENTENCE_NAME 覆盖） */
export const SENTENCE_PROMPT_NAME = config.sentencePromptName;

/** 句子链提示词必须包含的变量：远端模板缺任何一个都回退本地兜底（避免模型拿不到输入） */
export const SENTENCE_PROMPT_VARS = ["words", "word_count", "last_index", "sentence_chinese"];

/**
 * 本轮调用的变量值。`sentence_chinese` 缺省用哨兵「（无）」而不是空串：
 * Text 提示词没有条件语法，空串会让「权威中文」规则悬空；哨兵让提示词正文
 * 可以写成无条件的「不是（无）就照抄 / 是（无）就自行翻译」。
 */
export function buildSentenceVars(words: string[], sentenceChinese?: string): PromptVars {
  return {
    words: formatNumberedWords(words),
    word_count: words.length,
    last_index: words.length - 1,
    sentence_chinese: sentenceChinese?.trim() || PROMPT_EMPTY,
  };
}

/** 取句子分析提示词：Langfuse 优先，失败回退 SYSTEM_PROMPT */
export function loadSentencePrompt(vars?: PromptVars): Promise<ManagedPrompt> {
  return getManagedPrompt(SENTENCE_PROMPT_NAME, SYSTEM_PROMPT, {
    vars,
    requiredVars: SENTENCE_PROMPT_VARS,
  });
}

/**
 * 只发一条 system 消息：静态指令与变量都在提示词里，代码不再拼 user 内容。
 * sentenceChinese（句级译文）已由 buildSentenceVars 注入，整句行还会被代码强制覆盖一次
 * （见 llm.ts 的 overrideFullRowChinese），因此模型改写/漏写都不会进产物。
 */
export function buildMessages(systemPrompt: string): Array<{ role: "system"; content: string }> {
  return [{ role: "system", content: systemPrompt }];
}
