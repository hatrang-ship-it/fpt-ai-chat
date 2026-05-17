require("dotenv").config();

const express = require("express");
const cors = require("cors");
const { SYSTEM_PROMPT } = require("./prompt");

const app = express();

app.use(cors());
app.use(express.json({ limit: "2mb" }));

const { PORT = 8787 } = process.env;

const PUBLIC_CHAT_COMPLETIONS_ENDPOINT =
  "https://372e632c-e18f-4a97-8e3d-06b5600e554d.search.ai.cloudflare.com/chat/completions";

// Khóa cứng 1 model duy nhất
const FIXED_MODEL = "@cf/zai-org/glm-4.7-flash";

function normalizeHistory(history) {
  if (!Array.isArray(history)) return [];

  return history
    .filter(
      (msg) =>
        msg &&
        ["user", "assistant"].includes(msg.role) &&
        typeof msg.content === "string"
    )
    .slice(-6);
}

function extractAnswer(data) {
  return (
    data?.result?.choices?.[0]?.message?.content ||
    data?.choices?.[0]?.message?.content ||
    data?.result?.response ||
    data?.response ||
    data?.answer ||
    "Không lấy được câu trả lời."
  );
}

function extractError(data) {
  return (
    data?.errors?.[0]?.message ||
    data?.error?.message ||
    data?.error ||
    data?.message ||
    "Cloudflare trả lỗi."
  );
}

app.post("/api/chat", async (req, res) => {
  try {
    const { message, history = [], mode = "Nhập môn" } = req.body;

    if (!message || typeof message !== "string") {
      return res.status(400).json({ error: "Thiếu message." });
    }

    const messages = [
      {
        role: "system",
        content: `${SYSTEM_PROMPT}

User_Mode hiện tại là: "${mode}".
Hãy dùng đúng User_Mode này để trả lời.
Chỉ trả lời dựa trên Sources/tài liệu được truy xuất.
Không tự thêm số liệu ngoài phạm vi câu hỏi.
Nếu Sources không đủ dữ liệu hoặc số liệu bị méo, không được tự đoán.`
      },
      ...normalizeHistory(history),
      {
        role: "user",
        content: message
      }
    ];

    const body = {
      model: FIXED_MODEL,
      messages,
      stream: false,
      ai_search_options: {
        retrieval: {
          retrieval_type: "vector",
          max_num_results: 8,
          match_threshold: 0.4
        },
        reranking: {
          enabled: true,
          model: "@cf/baai/bge-reranker-base",
          match_threshold: 0.3
        }
      }
    };

    const response = await fetch(PUBLIC_CHAT_COMPLETIONS_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    });

    const data = await response.json();

    console.log("Cloudflare raw response:");
    console.log(JSON.stringify(data, null, 2));

    if (!response.ok) {
      return res.status(response.status).json({
        error: extractError(data),
        detail: data
      });
    }

    const answer = extractAnswer(data);

    res.json({
      answer,
      raw: data
    });
  } catch (error) {
    console.error("Backend error:", error);

    res.status(500).json({
      error: "Backend local bị lỗi.",
      detail: error.message
    });
  }
});

app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Backend đang chạy tại http://localhost:${PORT}`);
});