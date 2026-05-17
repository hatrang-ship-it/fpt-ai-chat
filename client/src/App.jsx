import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./App.css";

const API_URL = "http://localhost:8787/api/chat";

const MODELS = [
  "@cf/zai-org/glm-4.7-flash",
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
];

const MODES = ["Tóm tắt", "Nhập môn", "Chuyên gia"];

function createNewChat() {
  return {
    id: crypto.randomUUID(),
    title: "Cuộc trò chuyện mới",
    messages: []
  };
}

function loadChats() {
  try {
    const saved = localStorage.getItem("fpt-ai-chats");
    const parsed = saved ? JSON.parse(saved) : null;

    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }

    return [createNewChat()];
  } catch {
    return [createNewChat()];
  }
}

export default function App() {
  const [chats, setChats] = useState(loadChats);
  const [activeChatId, setActiveChatId] = useState(() => {
    const initialChats = loadChats();
    return initialChats[0]?.id;
  });

  const [input, setInput] = useState("");
  const [mode, setMode] = useState("Nhập môn");
  const [model, setModel] = useState("@cf/zai-org/glm-4.7-flash");
  const [loading, setLoading] = useState(false);

  const activeChat = chats.find((chat) => chat.id === activeChatId) || chats[0];

  useEffect(() => {
    localStorage.setItem("fpt-ai-chats", JSON.stringify(chats));

    if (!activeChatId && chats.length > 0) {
      setActiveChatId(chats[0].id);
    }
  }, [chats, activeChatId]);

  function updateActiveChat(newMessages, newTitle) {
    setChats((prev) =>
      prev.map((chat) =>
        chat.id === activeChatId
          ? {
              ...chat,
              title: newTitle || chat.title,
              messages: newMessages
            }
          : chat
      )
    );
  }

  function handleNewChat() {
    const newChat = createNewChat();
    setChats((prev) => [newChat, ...prev]);
    setActiveChatId(newChat.id);
    setInput("");
  }

  function handleDeleteChat(chatId) {
    const confirmDelete = window.confirm(
      "Bạn có chắc muốn xoá cuộc trò chuyện này không?"
    );

    if (!confirmDelete) return;

    setChats((prev) => {
      const remainingChats = prev.filter((chat) => chat.id !== chatId);

      if (remainingChats.length === 0) {
        const newChat = createNewChat();
        setActiveChatId(newChat.id);
        return [newChat];
      }

      if (chatId === activeChatId) {
        setActiveChatId(remainingChats[0].id);
      }

      return remainingChats;
    });
  }

  function handleClearAllChats() {
    const confirmClear = window.confirm(
      "Bạn có chắc muốn xoá toàn bộ lịch sử chat không?"
    );

    if (!confirmClear) return;

    const newChat = createNewChat();
    setChats([newChat]);
    setActiveChatId(newChat.id);
    setInput("");
  }

  async function handleSend() {
    if (!input.trim() || loading || !activeChat) return;

    const userMessage = {
      role: "user",
      content: input.trim()
    };

    const oldMessages = activeChat.messages;
    const newMessages = [...oldMessages, userMessage];

    updateActiveChat(
      newMessages,
      activeChat.title === "Cuộc trò chuyện mới"
        ? input.trim().slice(0, 35)
        : activeChat.title
    );

    setInput("");
    setLoading(true);

    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: userMessage.content,
          history: oldMessages,
          mode,
          model
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.detail?.errors?.[0]?.message || data.error);
      }

      const assistantMessage = {
        role: "assistant",
        content: data.answer
      };

      updateActiveChat([...newMessages, assistantMessage]);
    } catch (error) {
      updateActiveChat([
        ...newMessages,
        {
          role: "assistant",
          content: "Lỗi: " + error.message
        }
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <button className="new-chat" onClick={handleNewChat}>
          + Cuộc trò chuyện mới
        </button>

        <div className="sidebar-header">
          <h3>Lịch sử chat</h3>

          {chats.length > 1 && (
            <button className="clear-all-btn" onClick={handleClearAllChats}>
              Xoá tất cả
            </button>
          )}
        </div>

        <div className="chat-list">
          {chats.map((chat) => (
            <div
              key={chat.id}
              className={`chat-row ${chat.id === activeChatId ? "active" : ""}`}
            >
              <button
                className="chat-item"
                onClick={() => setActiveChatId(chat.id)}
                title={chat.title}
              >
                {chat.title}
              </button>

              <button
                className="delete-chat-btn"
                onClick={() => handleDeleteChat(chat.id)}
                title="Xoá cuộc trò chuyện"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      </aside>

      <main className="main">
        <header className="header">
          <div>
            <h2>AI Search</h2>
            <p>Giao diện web local dùng Cloudflare AI Search</p>
          </div>

          <div className="controls">
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              {MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <select value={model} onChange={(e) => setModel(e.target.value)}>
              {MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </header>

        <section className="messages">
          {activeChat?.messages.length === 0 && (
            <div className="empty">
              <h1>Xin chào Trang!</h1>
              <p>Hỏi thử: Tóm tắt kết quả kinh doanh FPT năm 2025</p>
            </div>
          )}

          {activeChat?.messages.map((msg, index) => (
            <div key={index} className={`message ${msg.role}`}>
              <div className="bubble markdown-body">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {msg.content}
                </ReactMarkdown>
              </div>
            </div>
          ))}

          {loading && (
            <div className="message assistant">
              <div className="bubble markdown-body">
                <p>Đang phân tích...</p>
              </div>
            </div>
          )}
        </section>

        <section className="input-area">
          <textarea
            placeholder="Nhập câu hỏi..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
          />

          <button onClick={handleSend} disabled={loading}>
            Gửi
          </button>
        </section>
      </main>
    </div>
  );
}