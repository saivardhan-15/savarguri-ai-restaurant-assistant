
import { useState } from "react";

import ChatbotButton from "./ChatbotButton";
import ChatbotWindow from "./ChatbotWindow";

export default function Chatbot() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      {isOpen && (
        <ChatbotWindow
          onClose={() => setIsOpen(false)}
        />
      )}

      <ChatbotButton
        onClick={() => setIsOpen((previous) => !previous)}
      />
    </>
  );
}
