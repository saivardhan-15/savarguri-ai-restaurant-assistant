
import chefAssistant from "../../assets/chatbotImages/vantaRaj_Chatbot_AskAnything_pose_C.png";

export default function ChatbotButton({ onClick }) {
  return (
    <div className="chatbot-launcher-wrap">
      <span className="chatbot-hint">
        Ask our Chef!
      </span>

      <button
        className="chatbot-launcher"
        onClick={onClick}
        aria-label="Chat with our SAVARGURI chef"
        title="Chat with our Chef"
      >
        <img
          src={chefAssistant}
          alt="SAVARGURI chef assistant"
          className="chatbot-launcher-image"
        />
      </button>
    </div>
  );
}
