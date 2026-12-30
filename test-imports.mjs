import { parseConversations, historyFiles } from "./src/history.js";
import { zipSync, strToU8 } from "fflate";
import assert from "node:assert/strict";
function check(data, expected, phrase, name) {
  const parsed = parseConversations(
    typeof data === "string" ? data : JSON.stringify(data),
    "Auto-detect",
    name,
  );
  assert.equal(parsed[0].provider, expected);
  assert.ok(parsed[0].text.includes(phrase));
  assert.ok(!parsed[0].text.includes("do not import"));
  console.log("PASS", expected);
}
const gpt = [
  {
    title: "Plans",
    current_node: "b",
    mapping: {
      a: {
        message: {
          author: { role: "user" },
          content: { parts: ["Travel idea"] },
        },
      },
      b: {
        parent: "a",
        message: {
          author: { role: "assistant" },
          content: { parts: ["Hanoi"] },
        },
      },
      c: {
        parent: "a",
        message: {
          author: { role: "assistant" },
          content: { parts: ["do not import"] },
        },
      },
    },
  },
];
check(gpt, "ChatGPT", "Hanoi");
check(
  [
    {
      name: "Notes",
      chat_messages: [
        { sender: "human", text: "Hello" },
        {
          sender: "assistant",
          content: [
            { type: "text", text: "Garden" },
            { type: "thinking", text: "do not import" },
          ],
        },
      ],
    },
  ],
  "Claude",
  "Garden",
);
check(
  [
    {
      header: "Gemini Apps",
      title: "Asked about tides",
      subtitles: [{ name: "Tide tables" }],
    },
  ],
  "Gemini",
  "Tide tables",
);
check(
  "[12/02/2025, 1:20:00 PM] Ava: Library\n[13/02/2025, 3:20:00 PM] Ben: Cafe",
  "WhatsApp",
  "Library",
);
check("12/02/2025, 14:22 - Ana: Dinner", "WhatsApp", "Dinner");
check(
  "# Decision\nWe chose the blue theme",
  "Antigravity",
  "blue",
  "Antigravity",
);
check(
  [
    {
      type: "response_item",
      payload: {
        role: "user",
        content: [{ type: "input_text", text: "Propose" }],
      },
    },
    {
      type: "response_item",
      payload: {
        role: "assistant",
        content: [{ type: "output_text", text: "Plan" }],
      },
    },
  ]
    .map((x) => JSON.stringify(x))
    .join("\n"),
  "Codex",
  "Plan",
);
for (const name of [
  "Grok",
  "Copilot",
  "Mistral",
  "DeepSeek",
  "Perplexity",
  "Meta AI",
])
  check(
    {
      messages: [
        { role: "user", content: "Water" },
        { role: "assistant", content: "River" },
      ],
    },
    name,
    "River",
    name,
  );
const f = new File(
  [
    zipSync({
      "conversations.json": strToU8(JSON.stringify(gpt)),
      "_chat.txt": strToU8("12/12/24, 11:24 - Ana: Home"),
      "profile.json": strToU8("private!"),
      "image.jpg": new Uint8Array(20),
    }),
  ],
  "conversations.zip",
);
assert.deepEqual(
  (await historyFiles(f, "Auto-detect")).map((x) => x.brainSource.provider),
  ["ChatGPT", "WhatsApp"],
);
console.log("PASS ZIP skips profile and media");
assert.throws(() => parseConversations("[{bad-json}"));
console.log("PASS malformed JSON rejected");
