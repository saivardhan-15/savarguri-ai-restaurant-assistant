
const API_BASE_URL = "http://127.0.0.1:8000/api";

const TOKEN_KEY = "savarguri_access_token";
const GUEST_SESSION_KEY = "savarguri_guest_session";

// ==========================================
// AUTHENTICATION TOKEN
// ==========================================

export function getAccessToken() {
  return localStorage.getItem(TOKEN_KEY);
}

function saveAccessToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function logoutCustomer() {
  localStorage.removeItem(TOKEN_KEY);
}

function getAuthHeaders() {
  const token = getAccessToken();

  return token
    ? { Authorization: `Bearer ${token}` }
    : {};
}

// ==========================================
// API RESPONSE HANDLER
// ==========================================

async function parseResponse(response) {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.detail ||
      data.message ||
      "Something went wrong. Please try again."
    );
  }

  return data;
}

// ==========================================
// CUSTOMER AUTHENTICATION
// ==========================================

export async function registerCustomer(customerData) {
  const response = await fetch(`${API_BASE_URL}/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(customerData),
  });

  const data = await parseResponse(response);

  if (data.access_token) {
    saveAccessToken(data.access_token);
  }

  return data;
}

export async function loginCustomer(loginData) {
  const response = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(loginData),
  });

  const data = await parseResponse(response);

  if (!data.access_token) {
    throw new Error("Authentication token was not returned.");
  }

  saveAccessToken(data.access_token);

  return data;
}

export async function getCurrentCustomer() {
  const response = await fetch(`${API_BASE_URL}/customers/me`, {
    headers: {
      ...getAuthHeaders(),
    },
  });

  return parseResponse(response);
}

export async function getMyOrders() {
  const response = await fetch(`${API_BASE_URL}/orders/my`, {
    headers: {
      ...getAuthHeaders(),
    },
  });

  return parseResponse(response);
}

// ==========================================
// CATEGORIES
// ==========================================

export async function getCategories() {
  const response = await fetch(`${API_BASE_URL}/categories`);

  return parseResponse(response);
}

// ==========================================
// PRODUCTS
// ==========================================

export async function getProducts({
  category = "",
  search = "",
  limit = 20,
  offset = 0,
  sortBy = "name",
  order = "asc",
} = {}) {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
    sort_by: sortBy,
    order,
  });

  if (category) params.set("category", category);
  if (search) params.set("search", search);

  const response = await fetch(
    `${API_BASE_URL}/products?${params.toString()}`
  );

  return parseResponse(response);
}

export async function getProductById(id) {
  const response = await fetch(
    `${API_BASE_URL}/products/${encodeURIComponent(id)}`
  );

  return parseResponse(response);
}

// ==========================================
// ORDERS
// ==========================================

export async function createOrder(orderData) {
  const response = await fetch(`${API_BASE_URL}/orders`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
    },
    body: JSON.stringify(orderData),
  });

  return parseResponse(response);
}

export async function getOrderByNumber(orderNumber) {
  const response = await fetch(
    `${API_BASE_URL}/orders/${encodeURIComponent(orderNumber)}`,
    {
      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  return parseResponse(response);
}

// ==========================================
// GUEST CHAT SESSION
// ==========================================

// Create a guest session when no customer is logged in.
// The raw guest token stays in this browser session.

async function getGuestSessionToken() {
  let guestToken = sessionStorage.getItem(GUEST_SESSION_KEY);

  if (guestToken) {
    return guestToken;
  }

  const response = await fetch(
    `${API_BASE_URL}/chat/guest/session`,
    {
      method: "POST",
    }
  );

  const data = await parseResponse(response);

  if (!data.guest_session_token) {
    throw new Error("Guest session token was not returned.");
  }

  guestToken = data.guest_session_token;

  sessionStorage.setItem(GUEST_SESSION_KEY, guestToken);

  return guestToken;
}

// ==========================================
// CHAT REQUEST HEADERS
// ==========================================

// Registered customers use JWT authentication.
// Guests use their guest session token.

async function getChatHeaders(includeJson = false) {
  const headers = {
    ...getAuthHeaders(),
  };

  if (includeJson) {
    headers["Content-Type"] = "application/json";
  }

  if (!getAccessToken()) {
    const guestToken = await getGuestSessionToken();

    headers["X-Guest-Session"] = guestToken;
  }

  return headers;
}

// ==========================================
// CHAT CONVERSATIONS
// ==========================================

// Create a new conversation.

export async function createChatConversation(
  title = "New Conversation"
) {
  const response = await fetch(
    `${API_BASE_URL}/chat/conversations`,
    {
      method: "POST",
      headers: await getChatHeaders(true),
      body: JSON.stringify({ title }),
    }
  );

  return parseResponse(response);
}

// Get conversation history.

export async function getChatConversations() {
  const response = await fetch(
    `${API_BASE_URL}/chat/conversations`,
    {
      headers: await getChatHeaders(),
    }
  );

  return parseResponse(response);
}

// ==========================================
// CHAT MESSAGES
// ==========================================

// Get messages belonging to a conversation.

export async function getChatMessages(conversationId) {
  const response = await fetch(
    `${API_BASE_URL}/chat/conversations/${conversationId}/messages`,
    {
      headers: await getChatHeaders(),
    }
  );

  return parseResponse(response);
}

// Save a new user message.

export async function sendChatMessage(
  conversationId,
  content
) {
  const response = await fetch(
    `${API_BASE_URL}/chat/conversations/${conversationId}/messages`,
    {
      method: "POST",
      headers: await getChatHeaders(true),
      body: JSON.stringify({ content }),
    }
  );

  return parseResponse(response);
}

// ==========================================
// DELETE CHAT CONVERSATION
// ==========================================

export async function deleteChatConversation(conversationId) {
  const response = await fetch(
    `${API_BASE_URL}/chat/conversations/${conversationId}`,
    {
      method: "DELETE",
      headers: await getChatHeaders(),
    }
  );

  return parseResponse(response);
}
