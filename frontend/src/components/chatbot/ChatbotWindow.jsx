import { useEffect, useRef, useState } from "react";
import { X, Send } from "lucide-react";

import namasteChef from "../../assets/chatbotImages/vantaRaj_Chatbot_Namaste_pose.png";

import {
  createChatConversation,
  getChatConversations,
  getChatMessages,
  sendChatMessage,
  saveChatAction,
  getProducts,
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  clearCart,
  getMyAddresses,
  createOrder,
} from "../../services/api";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function formatCurrency(value) {
  return `₹${Number(value || 0).toFixed(2)}`;
}

function parseQuantity(value) {
  const words = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
  };

  return Number(value) || words[String(value || "").toLowerCase()] || 1;
}

function detectCartCommand(message) {
  const text = message.trim();

  if (/^(show|view|display|check)\s+(my\s+)?(cart|basket)$/i.test(text) ||
      /^(what('?s| is) in|what do i have in)\s+(my\s+)?(cart|basket)/i.test(text)) {
    return { type: "view" };
  }

  if (/^(clear|empty|remove all items from)\s+(my\s+)?(cart|basket)[.!?]*$/i.test(text)) {
    return { type: "clear" };
  }

  let match = text.match(
    /^(?:please\s+)?(?:set|change|update)\s+(.+?)\s+(?:quantity|qty)\s+to\s+(\d+)[.!?]*$/i
  );

  if (match) {
    return {
      type: "set",
      productName: match[1].replace(/\s+in\s+(my\s+)?cart$/i, "").trim(),
      quantity: Number(match[2]),
    };
  }

  match = text.match(
    /^(?:please\s+)?(?:remove|delete)\s+(.+?)(?:\s+from\s+(?:my\s+)?(?:cart|basket))?[.!?]*$/i
  );

  if (match) {
    return {
      type: "remove",
      productName: match[1].trim(),
    };
  }

  // Recognize add requests separately from the optional checkout instruction.
  const checkoutAfter =
    /\band\s+(?:(?:then|after that)\s+)?(?:checkout|proceed\s+to\s+checkout|place\s+(?:my\s+)?order)\b/i.test(text);

  const addText = text
    .replace(/\s+and\s+(?:(?:then|after that)\s+)?(?:checkout|proceed\s+to\s+checkout|place\s+(?:my\s+)?order)\b.*$/i, "")
    .trim();

  match = addText.match(/^(?:please\s+)?(?:you\s+)?(?:add|put|include)\s*(.*?)\s*$/i);

  if (match) {
    const requestedText = match[1]
      .replace(/\s+(?:to|into)\s+(?:my\s+)?(?:cart|basket)[.!?]*$/i, "")
      .replace(/[.!?]+$/, "")
      .trim();

    const contextualReference =
      /^(?:it|that|this|that item|this item|the item|same item|same dish)$/i.test(requestedText);

    const requestedItems = requestedText
      ? requestedText
          .split(/\s*(?:,|\band\b)\s*/i)
          .map((part) => part.trim())
          .filter(Boolean)
          .map((part) => {
            const itemMatch = part.match(
              /^(?:(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+)?(.+)$/i
            );

            return {
              quantity: parseQuantity(itemMatch?.[1]),
              productName: itemMatch?.[2]?.trim() || "",
            };
          })
      : [];

    if (
      requestedItems.every((item) => item.productName) &&
      (requestedItems.length > 0 || checkoutAfter)
    ) {
      return {
        type: "add",
        items: requestedItems,
        quantity: requestedItems[0]?.quantity || 1,
        productName: requestedItems[0]?.productName || "",
        contextualReference,
        checkoutAfter,
      };
    }
  }

  return null;
}
function findBestMatch(items, searchName) {
  const search = normalizeText(searchName);

  if (!search) return { item: null, ambiguous: [] };

  const exact = items.filter(
    (item) => normalizeText(item.product_name) === search
  );

  if (exact.length === 1) {
    return { item: exact[0], ambiguous: [] };
  }

  if (exact.length > 1) {
    return { item: null, ambiguous: exact };
  }

  const partial = items.filter((item) => {
    const name = normalizeText(item.product_name);
    return name.includes(search) || search.includes(name);
  });

  if (partial.length === 1) {
    return { item: partial[0], ambiguous: [] };
  }

  return {
    item: null,
    ambiguous: partial,
  };
}

function formatCart(cart) {
  const items = cart.items || [];

  if (items.length === 0) {
    return "Your SAVARGURI cart is currently empty. Would you like me to help you choose something?";
  }

  const lines = items.map(
    (item) =>
      `- **${item.product_name}** × ${item.quantity} — ${formatCurrency(item.line_total)}`
  );

  return [
    "**Your SAVARGURI cart:**",
    "",
    ...lines,
    "",
    `**Total items:** ${cart.item_count}`,
    `**Subtotal:** ${formatCurrency(cart.subtotal)}`,
  ].join("\n");
}


const CHECKOUT_FIELDS = [
  { key: "customer_name", label: "your full name" },
  { key: "customer_email", label: "your email address" },
  { key: "customer_phone", label: "your phone number" },
  { key: "house_building", label: "house / building / flat number" },
  { key: "street", label: "street / road" },
  { key: "locality", label: "locality / area" },
  { key: "landmark", label: "landmark (type skip if none)", optional: true },
  { key: "city", label: "city" },
  { key: "state", label: "state" },
  { key: "postal_code", label: "postal code" },
  { key: "delivery_notes", label: "delivery instructions (type skip if none)", optional: true },
];

function buildCheckoutAddressLine(data) {
  return [
    data.house_building,
    data.street,
    data.locality,
    data.landmark ? `Near ${data.landmark}` : "",
  ].filter(Boolean).join(", ");
}

function checkoutAddressSummary(address) {
  return [
    address.house_building,
    address.street,
    address.locality,
    address.landmark ? `Near ${address.landmark}` : "",
    address.city,
    address.state,
    address.postal_code,
  ].filter(Boolean).join(", ");
}

function isCheckoutStart(message) {
  return /^(?:please\s+)?(?:place|submit)\s+(?:my\s+)?order[.!?]*$/i.test(message.trim()) ||
    /^(?:checkout|proceed to checkout|order now)[.!?]*$/i.test(message.trim()) ||
    /^(?:i want to|i'd like to)\s+place\s+(?:my\s+)?order[.!?]*$/i.test(message.trim());
}

export default function ChatbotWindow({ onClose, onCartUpdated, currentCustomer }) {
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [checkoutState, setCheckoutState] = useState(null);
  const checkoutSubmittingRef = useRef(false);
  const lastDiscussedProductRef = useRef(null);
  const [input, setInput] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");

  const messagesEndRef = useRef(null);

  useEffect(() => {
    async function loadConversation() {
      try {
        setIsLoading(true);
        setError("");

        const response = await getChatConversations();
        const conversations = response.conversations || [];

        if (conversations.length === 0) return;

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

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, isSending]);

  function addLocalMessages(userContent, assistantContent) {
    const timestamp = Date.now();

    setMessages((previous) => [
      ...previous,
      {
        id: `local-user-${timestamp}`,
        role: "user",
        content: userContent,
      },
      {
        id: `local-assistant-${timestamp}`,
        role: "assistant",
        content: assistantContent,
      },
    ]);
  }

  async function findMenuProduct(productName) {
    const response = await getProducts({
      search: productName,
      limit: 20,
    });

    const products = (response.products || []).filter(
      (product) => product.is_available
    );

    return findBestMatch(products, productName);
  }

  async function resolveLastDiscussedDish() {
    if (lastDiscussedProductRef.current) {
      return lastDiscussedProductRef.current;
    }

    // Search recent messages first. A single exact dish match is required.
    for (const message of [...messages].reverse()) {
      const content = String(message.content || "").trim();

      if (!content || content.length > 1200) continue;

      const result = await findMenuProduct(content);

      if (result.item) {
        lastDiscussedProductRef.current = result.item.product_name;
        return result.item.product_name;
      }
    }

    return null;
  }

  async function findCartProduct(productName) {
    const cart = await getCart();
    const result = findBestMatch(cart.items || [], productName);

    return { ...result, cart };
  }

  async function handleCartCommand(command, originalMessage) {
    try {
      if (command.type === "view") {
        const cart = await getCart();
        return formatCart(cart);
      }

      if (command.type === "clear") {
        const cart = await getCart();

        if (!cart.items?.length) {
          return "Your cart is already empty.";
        }

        await clearCart();
        await onCartUpdated?.();

        return "I've cleared your SAVARGURI cart. You can start adding dishes whenever you're ready.";
      }

      if (command.type === "add") {
        const requestedItems = command.items || [
          {
            quantity: command.quantity,
            productName: command.productName,
          },
        ];

        const validatedItems = [];

        // Validate all requested dishes before changing the cart.
        for (const requested of requestedItems) {
          if (
            !Number.isInteger(requested.quantity) ||
            requested.quantity < 1 ||
            requested.quantity > 50
          ) {
            return "Please choose a quantity between 1 and 50 for each dish.";
          }

          const result = await findMenuProduct(requested.productName);

          if (!result.item && result.ambiguous.length > 0) {
            return `I found multiple matching dishes for **${requested.productName}**:\n\n${result.ambiguous
              .map((item) => `- ${item.product_name}`)
              .join("\n")}\n\nPlease specify the exact dish name.`;
          }

          if (!result.item) {
            return `I couldn't find an available menu item matching **${requested.productName}**. No items were added. Please check the dish name or browse our menu.`;
          }

          validatedItems.push({
            product: result.item,
            quantity: requested.quantity,
          });
        }

        let response = null;

        for (const entry of validatedItems) {
          response = await addCartItem(
            entry.product.external_id,
            entry.quantity
          );
        }

        await onCartUpdated?.();

        if (validatedItems.length === 1) {
          lastDiscussedProductRef.current =
            validatedItems[0].product.product_name;

          const { product, quantity } = validatedItems[0];

          return `Done! I've added **${quantity} × ${product.product_name}** to your cart.\n\nItem price: ${formatCurrency(product.source_price)} each.\nCart subtotal: **${formatCurrency(response.subtotal)}**.`;
        }

        const summary = validatedItems
          .map(
            ({ product, quantity }) =>
              `- **${product.product_name}** × ${quantity}`
          )
          .join("\n");

        return `Done! I've added these dishes to your cart:\n\n${summary}\n\nCart subtotal: **${formatCurrency(response.subtotal)}**.`;
      }

      if (command.type === "remove" || command.type === "set") {
        const result = await findCartProduct(command.productName);

        if (!result.item && result.ambiguous.length > 0) {
          return `I found multiple matching cart items:\n\n${result.ambiguous
            .map((item) => `- ${item.product_name}`)
            .join("\n")}\n\nPlease specify the exact dish name.`;
        }

        if (!result.item) {
          return `I couldn't find **${command.productName}** in your cart. You can ask me to show your cart.`;
        }

        const item = result.item;

        if (command.type === "remove") {
          const response = await removeCartItem(item.external_id);
          await onCartUpdated?.();

          return `I've removed **${item.product_name}** from your cart.\n\nRemaining subtotal: **${formatCurrency(response.subtotal)}**.`;
        }

        if (
          !Number.isInteger(command.quantity) ||
          command.quantity < 1 ||
          command.quantity > 50
        ) {
          return "Please choose a quantity between 1 and 50.";
        }

        const response = await updateCartItem(
          item.external_id,
          command.quantity
        );

        await onCartUpdated?.();

        return `Updated! **${item.product_name}** quantity is now **${command.quantity}**.\n\nCart subtotal: **${formatCurrency(response.subtotal)}**.`;
      }

      return null;
    } catch (err) {
      throw new Error(
        err.message || "I couldn't complete that cart action."
      );
    }
  }


  function nextCheckoutFieldIndex(data, startIndex = 0) {
    for (let index = startIndex; index < CHECKOUT_FIELDS.length; index += 1) {
      const field = CHECKOUT_FIELDS[index];
      if (!String(data[field.key] || "").trim()) return index;
    }
    return -1;
  }

  function checkoutFieldPrompt(index) {
    const field = CHECKOUT_FIELDS[index];
    return `Please enter ${field.label}.`;
  }

  function checkoutReviewMessage(cart, addressData) {
    const itemLines = (cart.items || []).map(
      (item) => `- **${item.product_name}** × ${item.quantity} — ${formatCurrency(item.line_total)}`
    );

    const subtotal = Number(cart.subtotal || 0);

    return [
      "**Please review your SAVARGURI order:**",
      "",
      ...itemLines,
      "",
      `**Subtotal:** ${formatCurrency(subtotal)}`,
      "**Delivery fee:** ₹0.00",
      `**Total:** ${formatCurrency(subtotal)}`,
      "",
      "**Delivery details:**",
      `**Name:** ${addressData.customer_name}`,
      `**Email:** ${addressData.customer_email}`,
      `**Phone:** ${addressData.customer_phone}`,
      `**Address:** ${checkoutAddressSummary(addressData)}`,
      addressData.delivery_notes ? `**Delivery instructions:** ${addressData.delivery_notes}` : "",
      "",
      "To place this order, reply **CONFIRM**. To stop, reply **CANCEL**.",
    ].filter(Boolean).join("\n");
  }

  async function persistCheckoutExchange(userContent, assistantContent) {
    // Checkout messages can contain private contact and delivery details.
    // Keep them in the current UI session only; never save them to chat history.
    addLocalMessages(userContent, assistantContent);
  }

  async function showCheckoutReview(cart, addressData, savedAddressId = null) {
    const addressLine = buildCheckoutAddressLine(addressData);

    if (addressLine.length < 5) {
      setCheckoutState({
        stage: "collect_address",
        cart,
        addressData,
        fieldIndex: CHECKOUT_FIELDS.findIndex((field) =>
          ["house_building", "street", "locality"].includes(field.key)
        ),
      });
      return "I need a little more delivery address information. " +
        checkoutFieldPrompt(CHECKOUT_FIELDS.findIndex((field) =>
          ["house_building", "street", "locality"].includes(field.key)
        ));
    }

    const nextState = {
      stage: "review",
      cart,
      addressData,
      savedAddressId,
    };

    setCheckoutState(nextState);
    return checkoutReviewMessage(cart, addressData);
  }

  async function startCheckout() {
    const cart = await getCart();

    if (!cart.items?.length) {
      return "Your SAVARGURI cart is empty. Add some dishes before placing an order.";
    }

    const addressData = {
      customer_name: currentCustomer?.full_name || "",
      customer_email: currentCustomer?.email || "",
      customer_phone: currentCustomer?.phone || "",
      house_building: "",
      street: "",
      locality: "",
      landmark: "",
      city: "",
      state: "",
      postal_code: "",
      delivery_notes: "",
    };

    if (currentCustomer) {
      const response = await getMyAddresses();
      const addresses = response.addresses || [];

      if (addresses.length > 0) {
        setCheckoutState({
          stage: "choose_address",
          cart,
          addresses,
        });

        const choices = addresses.map((address, index) =>
          `${index + 1}. **${address.label || "Address"}** ? ${checkoutAddressSummary(address)}${address.is_default ? " (Default)" : ""}`
        );

        return [
          "Your current cart is ready. Choose a saved delivery address by replying with its number:",
          "",
          ...choices,
          "",
          "Or reply **NEW** to enter a different address. Reply **CANCEL** to stop.",
        ].join("\n");
      }
    }

    const firstIndex = nextCheckoutFieldIndex(addressData);

    setCheckoutState({
      stage: "collect_address",
      cart,
      addressData,
      fieldIndex: firstIndex,
    });

    return `Let's collect your delivery details. ${checkoutFieldPrompt(firstIndex)}`;
  }

  async function submitChatbotOrder(state) {
    if (checkoutSubmittingRef.current) {
      return "Your order submission is already in progress. Please wait.";
    }

    checkoutSubmittingRef.current = true;

    try {
      const latestCart = await getCart();

      if (!latestCart.items?.length) {
        setCheckoutState(null);
        return "Your cart is now empty, so I haven't placed an order.";
      }

      const previousItems = (state.cart.items || [])
        .map((item) => `${item.external_id}:${item.quantity}`)
        .sort()
        .join("|");

      const latestItems = (latestCart.items || [])
        .map((item) => `${item.external_id}:${item.quantity}`)
        .sort()
        .join("|");

      if (previousItems !== latestItems) {
        setCheckoutState({
          ...state,
          stage: "review",
          cart: latestCart,
        });

        return "Your cart changed since the previous review. Please check the updated order summary:\n\n" +
          checkoutReviewMessage(latestCart, state.addressData);
      }

      const addressLine = buildCheckoutAddressLine(state.addressData);

      const orderData = {
        customer_name: state.addressData.customer_name.trim(),
        customer_email: state.addressData.customer_email.trim(),
        customer_phone: state.addressData.customer_phone.trim(),
        address_line: addressLine,
        city: state.addressData.city.trim(),
        state: state.addressData.state.trim(),
        postal_code: state.addressData.postal_code.trim(),
        delivery_notes: state.addressData.delivery_notes.trim() || null,
        items: latestCart.items.map((item) => ({
          external_id: item.external_id,
          quantity: item.quantity,
        })),
      };

      if (state.savedAddressId) {
        orderData.saved_address_id = state.savedAddressId;
      }

      const response = await createOrder(orderData);
      const order = response.order || {};
      const orderNumber = order.order_number;

      if (!response.success || !orderNumber) {
        throw new Error("The order API did not return a confirmed order number.");
      }

      setCheckoutState(null);

      try {
        await clearCart();
      } catch {
        // The order is already confirmed. Do not report it as failed.
      }

      try {
        await onCartUpdated?.();
      } catch {
        // Cart refresh failure does not undo the confirmed order.
      }

      return `**Your SAVARGURI order has been placed successfully!**\n\n**Order number:** ${orderNumber}\n**Order total:** ${formatCurrency(order.total_amount ?? latestCart.subtotal)}\n\nThank you for ordering with SAVARGURI!`;
    } finally {
      checkoutSubmittingRef.current = false;
    }
  }

  async function handleCheckoutStep(content) {
    const message = content.trim();
    const lower = message.toLowerCase();

    if (/^(cancel|stop|nevermind|never mind)[.! ]*$/i.test(message)) {
      setCheckoutState(null);
      return "Your checkout has been cancelled. Your cart is unchanged.";
    }

    const state = checkoutState;

    if (state.stage === "choose_address") {
      if (/^(new|new address|different address)$/i.test(message)) {
        const addressData = {
          customer_name: currentCustomer?.full_name || "",
          customer_email: currentCustomer?.email || "",
          customer_phone: currentCustomer?.phone || "",
          house_building: "",
          street: "",
          locality: "",
          landmark: "",
          city: "",
          state: "",
          postal_code: "",
          delivery_notes: "",
        };

        const index = nextCheckoutFieldIndex(addressData);
        setCheckoutState({
          stage: "collect_address",
          cart: state.cart,
          addressData,
          fieldIndex: index,
        });

        return checkoutFieldPrompt(index);
      }

      const selectedIndex = Number(message) - 1;

      if (!Number.isInteger(selectedIndex) ||
          selectedIndex < 0 ||
          selectedIndex >= state.addresses.length) {
        return "Please reply with a valid saved-address number, **NEW**, or **CANCEL**.";
      }

      const address = state.addresses[selectedIndex];

      const addressData = {
        customer_name: address.recipient_name || currentCustomer?.full_name || "",
        customer_email: currentCustomer?.email || "",
        customer_phone: address.phone || currentCustomer?.phone || "",
        house_building: address.house_building || "",
        street: address.street || "",
        locality: address.locality || "",
        landmark: address.landmark || "",
        city: address.city || "",
        state: address.state || "",
        postal_code: address.postal_code || "",
        delivery_notes: address.delivery_notes || "",
      };

      const missing = nextCheckoutFieldIndex(addressData);

      if (missing !== -1) {
        setCheckoutState({
          stage: "collect_address",
          cart: state.cart,
          addressData,
          fieldIndex: missing,
          savedAddressId: null,
        });
        return `A few details are missing from that saved address. ${checkoutFieldPrompt(missing)}`;
      }

      return showCheckoutReview(state.cart, addressData, address.id);
    }

    if (state.stage === "collect_address") {
      const field = CHECKOUT_FIELDS[state.fieldIndex];

      if (!field) {
        return showCheckoutReview(state.cart, state.addressData, state.savedAddressId);
      }

      const value = message.trim();
      const skipped = /^(skip|none|no|n\/a)$/i.test(value);

      if (field.optional && skipped) {
        state.addressData[field.key] = "";
      } else if (!value) {
        return `Please enter ${field.label}.`;
      } else {
        if (field.key === "customer_email" &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
          return "That email address doesn't look valid. Please enter it again.";
        }

        if (field.key === "customer_phone" &&
            value.replace(/\D/g, "").length < 7) {
          return "Please enter a valid phone number with at least 7 digits.";
        }

        if (field.key === "postal_code" && value.length < 3) {
          return "Please enter a valid postal code.";
        }

        state.addressData[field.key] = value;
      }

      const nextIndex = nextCheckoutFieldIndex(
        state.addressData,
        state.fieldIndex + 1
      );

      if (nextIndex === -1) {
        return showCheckoutReview(
          state.cart,
          state.addressData,
          state.savedAddressId
        );
      }

      setCheckoutState({
        ...state,
        fieldIndex: nextIndex,
      });

      return checkoutFieldPrompt(nextIndex);
    }

    if (state.stage === "review") {
      if (/^(confirm|yes|yes confirm|place order|confirm order|proceed)[.! ]*$/i.test(message)) {
        return submitChatbotOrder(state);
      }

      if (/^(no|not now|don't place|do not place)[.! ]*$/i.test(message)) {
        setCheckoutState(null);
        return "No order was placed. Your cart is unchanged.";
      }

      return "Please reply **CONFIRM** to place this order, or **CANCEL** to stop. No order has been placed yet.";
    }

    return "Let's continue your checkout. You can reply **CANCEL** at any time.";
  }

  async function handleSendMessage(event) {
    event.preventDefault();

    const content = input.trim();

    if (!content || isSending || isLoading) return;

    setIsSending(true);
    setError("");
    setInput("");

    if (checkoutState || isCheckoutStart(content)) {
      try {
        const assistantReply = checkoutState
          ? await handleCheckoutStep(content)
          : await startCheckout();

        await persistCheckoutExchange(content, assistantReply);
      } catch (err) {
        setError(err.message || "Unable to continue checkout. Please try again.");
        setInput(content);
      } finally {
        setIsSending(false);
      }

      return;
    }

    let command = null;

    const setFollowUp = content.match(
      /^(?:please\s+)?(?:make|set|change|update)\s+(?:it|that)\s+(?:to\s+)?(\d+|one|two|three|four|five|six|seven|eight|nine|ten)[.!?]*$/i
    );

    const addMoreFollowUp = content.match(
      /^(?:please\s+)?(?:add\s+)?(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+more(?:\s+to\s+(?:it|that))?[.!?]*$/i
    );

    // Resolve contextual quantity requests against the real cart.
    if (setFollowUp || addMoreFollowUp) {
      try {
        const cart = await getCart();
        const cartItems = cart.items || [];

        if (cartItems.length === 0) {
          command = {
            type: "reply",
            reply: "Your cart is empty. Please tell me which dish you'd like to add.",
          };
        } else if (cartItems.length > 1) {
          command = {
            type: "reply",
            reply: "You have multiple dishes in your cart. Please specify which dish you'd like me to update.",
          };
        } else {
          const item = cartItems[0];

          if (setFollowUp) {
            command = {
              type: "set",
              productName: item.product_name,
              quantity: parseQuantity(setFollowUp[1]),
            };
          } else {
            const additionalQuantity = parseQuantity(addMoreFollowUp[1]);
            const newQuantity = item.quantity + additionalQuantity;

            if (newQuantity > 50) {
              command = {
                type: "reply",
                reply: "The maximum quantity for a dish is 50. Your requested increase would exceed that limit.",
              };
            } else {
              command = {
                type: "set",
                productName: item.product_name,
                quantity: newQuantity,
              };
            }
          }
        }
      } catch (err) {
        setError(err.message || "I couldn't check your cart. Please try again.");
        setInput(content);
        setIsSending(false);
        return;
      }
    } else {
      command = detectCartCommand(content);
    }

    if (command) {
      let assistantReply = "";

      try {
        if (command.type === "add" &&
            (command.contextualReference || command.items.length === 0)) {
          const rememberedDish = await resolveLastDiscussedDish();

          if (!rememberedDish) {
            command = {
              type: "reply",
              reply: "Which dish would you like me to add? Please tell me its name so I add the correct item.",
            };
          } else {
            command.items = [{
              quantity: command.quantity || 1,
              productName: rememberedDish,
            }];
          }
        }


        let activeConversationId = conversationId;

        if (!activeConversationId) {
          const conversationResponse = await createChatConversation(
            content.slice(0, 60)
          );

          activeConversationId =
            conversationResponse.conversation.id;

          setConversationId(activeConversationId);
        }

        // Execute the cart operation first.
        assistantReply =
          command.type === "reply"
            ? command.reply
            : await handleCartCommand(command, content);

        if (
          command.type === "add" &&
          command.checkoutAfter &&
          assistantReply.startsWith("Done!")
        ) {
          try {
            const checkoutReply = await startCheckout();
            assistantReply += `\n\n${checkoutReply}`;
          } catch (checkoutError) {
            assistantReply +=
              "\n\nYour dish was added successfully, but checkout could not start. Please type checkout to continue.";
          }
        }

        // Persist only after the cart handler returns its result.
        try {
          const response = await saveChatAction(
            activeConversationId,
            content,
            assistantReply
          );

          setMessages((previous) => [
            ...previous,
            response.chat_message,
            response.assistant_message,
          ]);
        } catch (saveError) {
          // The cart operation may already have succeeded.
          // Keep its confirmed result visible instead of reporting failure.
          addLocalMessages(content, assistantReply);

          setError(
            "Your cart was updated, but this conversation could not be saved to chat history. Please try again later."
          );
        }
      } catch (err) {
        setInput(content);
        setError(err.message || "Unable to update your cart.");
      } finally {
        setIsSending(false);
      }

      return;
    }

    const temporaryId = `temp-${Date.now()}`;

    setMessages((previous) => [
      ...previous,
      {
        id: temporaryId,
        role: "user",
        content,
      },
    ]);

    try {
      let activeConversationId = conversationId;

      if (!activeConversationId) {
        const conversationResponse = await createChatConversation(
          content.slice(0, 60)
        );

        activeConversationId =
          conversationResponse.conversation.id;

        setConversationId(activeConversationId);
      }

      const response = await sendChatMessage(
        activeConversationId,
        content
      );

      setMessages((previous) => [
        ...previous.filter(
          (message) => message.id !== temporaryId
        ),
        response.chat_message,
        response.assistant_message,
      ]);
    } catch (err) {
      setMessages((previous) =>
        previous.filter(
          (message) => message.id !== temporaryId
        )
      );

      setError(err.message || "Unable to send your message.");
      setInput(content);
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div className="chatbot-window">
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
