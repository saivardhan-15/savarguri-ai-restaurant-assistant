
import { useEffect, useRef, useState } from "react";
import { X, Send } from "lucide-react";

import namasteChef from "../../assets/chatbotImages/vantaRaj_Chatbot_Namaste_pose.png";

import {
  createChatConversation,
  getChatConversations,
  getChatMessages,
  sendChatMessage,
} from "../../services/api";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export default function ChatbotWindow({ onClose }) {
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");

  const messagesEndRef = useRef(null);


  // ==========================================
  // LOAD THE MOST RECENT CONVERSATION
  // ==========================================

  useEffect(() => {
    async function loadConversation() {
      try {
        setIsLoading(true);
        setError("");

        const response = await getChatConversations();

        const conversations = response.conversations || [];

        if (conversations.length === 0) {
          return;
        }

        // Find the most recently updated conversation.
        const latestConversation = [...conversations].sort(
          (a, b) =>
            new Date(b.updated_at) - new Date(a.updated_at)
        )[0];

        setConversationId(latestConversation.id);

        const messageResponse = await getChatMessages(
          latestConversation.id
        );

        setMessages(messageResponse.messages || []);
      } catch (err) {
        setError(err.message || "Unable to load chat history.");
      } finally {
        setIsLoading(false);
      }
    }

    loadConversation();
  }, []);

  // ==========================================
  // AUTO SCROLL TO LATEST MESSAGE
  // ==========================================

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, isSending]);

  // ==========================================
  // SEND MESSAGE
  // ==========================================

  async function handleSendMessage(event) {
    event.preventDefault();

    const content = input.trim();

    if (!content || isSending || isLoading) {
      return;
    }

    try {
      setIsSending(true);
      setError("");
      setInput("");

      let activeConversationId = conversationId;

      // Create a conversation when this is the first message.
      if (!activeConversationId) {
        const conversationResponse =
          await createChatConversation(
            content.slice(0, 60)
          );

        activeConversationId =
          conversationResponse.conversation.id;

        setConversationId(activeConversationId);
      }

      // Save the customer message.
      const response = await sendChatMessage(
        activeConversationId,
        content
      );

      setMessages((previousMessages) => [
        ...previousMessages,
        response.chat_message,
        response.assistant_message,
      ]);
    } catch (err) {
      setError(err.message || "Unable to send your message.");
      setInput(content);
    } finally {
      setIsSending(false);
    }
  }

  // ==========================================
  // CHATBOT UI
  // ==========================================

  return (
    <div className="chatbot-window">

      {/* HEADER */}
      <div className="chatbot-header">
        <div className="chatbot-header-info">
          <img
            src={namasteChef}
            alt="SAVARGURI chef"
            className="chatbot-header-image"
          />

          <div>
            <h3>SAVARGURI Assistant</h3>

            <span className="chatbot-status">
              <span className="status-dot"></span>
              Here to help
            </span>
          </div>
        </div>

        <button
          className="chatbot-close"
          onClick={onClose}
          aria-label="Close chatbot"
        >
          <X size={20} />
        </button>
      </div>

      {/* CHAT BODY */}
      <div className="chatbot-body">

        {isLoading ? (
          <div className="chatbot-loading">
            Loading your conversations...
          </div>
        ) : messages.length === 0 ? (
          <div className="chatbot-welcome">
            <h3>Namaste! Welcome to SAVARGURI.</h3>

            <p>
              I'm your dining companion.
              How may I help you today?
            </p>

            <span className="chatbot-coming-soon">
              YOUR DINING ASSISTANT
            </span>
          </div>
        ) : (
          <div className="chatbot-messages">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`chatbot-message ${
                  message.role === "user"
                    ? "user-message"
                    : "assistant-message"
                }`}
              >
                <div className="chatbot-message-bubble markdown-content">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {message.content}
                  </ReactMarkdown>
                </div>
              </div>
            ))}

            <div ref={messagesEndRef} />
          </div>
        )}

        {error && (
          <div className="chatbot-error" role="alert">
            {error}
          </div>
        )}

        {isSending && (
          <div className="chatbot-saving">
            Thinking...
          </div>
        )}
      </div>

      {/* MESSAGE INPUT */}
      <form
        className="chatbot-input-area"
        onSubmit={handleSendMessage}
      >
        <input
          type="text"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Ask us anything..."
          disabled={isLoading || isSending}
          aria-label="Chat message"
        />

        <button
          type="submit"
          disabled={!input.trim() || isLoading || isSending}
          aria-label="Send message"
        >
          <Send size={19} />
        </button>
      </form>

    </div>
  );
}
