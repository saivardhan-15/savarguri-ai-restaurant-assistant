
import { useState } from "react";
import ChatbotButton from "./ChatbotButton";
import ChatbotWindow from "./ChatbotWindow";

export default function Chatbot({ onCartUpdated, currentCustomer }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      {isOpen && (
        <ChatbotWindow
          onClose={() => setIsOpen(false)}
          onCartUpdated={onCartUpdated}
          currentCustomer={currentCustomer}
        />
      )}

      <ChatbotButton
        onClick={() => setIsOpen((previous) => !previous)}
      />
    </>
  );
}
