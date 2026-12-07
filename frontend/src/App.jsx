
import { useEffect, useRef, useState } from "react";
import { Search, SlidersHorizontal, Check } from "lucide-react";

import Navbar from "./components/Navbar";
import Hero from "./components/Hero";
import CategoryList from "./components/CategoryList";
import ProductCard from "./components/ProductCard";
import CartDrawer from "./components/CartDrawer";
import Checkout from "./components/Checkout";
import OrderConfirmation from "./components/OrderConfirmation";
import AuthModal from "./components/AuthModal";
import AddressManager from "./components/AddressManager";
import MyOrders from "./components/MyOrders";
import Chatbot from "./components/chatbot/Chatbot";

import {
  getCategories,
  getProducts,
  createOrder,
  getAccessToken,
  getCurrentCustomer,
  logoutCustomer,
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  clearCart,
} from "./services/api";

import "./App.css";

const PAGE_SIZE = 12;

function getRows(response, possibleKeys) {
  if (Array.isArray(response)) return response;

  for (const key of possibleKeys) {
    if (Array.isArray(response?.[key])) return response[key];
  }

  return [];
}

function App() {
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);

  const [selectedCategory, setSelectedCategory] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("name");

  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  // Shopping cart state
  const [cartItems, setCartItems] = useState([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState("");

  // Checkout state
  const [showCheckout, setShowCheckout] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [orderConfirmation, setOrderConfirmation] = useState(null);

  const orderSubmissionLock = useRef(false);

  // Authentication state
  const [currentCustomer, setCurrentCustomer] = useState(null);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [showAddressManager, setShowAddressManager] = useState(false);
  const [showMyOrders, setShowMyOrders] = useState(false);

  const cartCount = cartItems.reduce(
    (total, item) => total + item.quantity,
    0
  );

  // Load the server-side cart for the current guest or customer.
  useEffect(() => {
    let cancelled = false;

    async function loadCart() {
      try {
        const response = await getCart();

        if (!cancelled) {
          setCartItems(response.items || []);
        }
      } catch (err) {
        console.error("Cart loading error:", err);
      }
    }

    loadCart();

    return () => {
      cancelled = true;
    };
  }, [currentCustomer]);

  // Restore customer session when the application starts
  useEffect(() => {
    let cancelled = false;

    async function restoreCustomerSession() {
      const token = getAccessToken();

      if (!token) return;

      try {
        const response = await getCurrentCustomer();

        if (!cancelled) {
          setCurrentCustomer(response.customer);
        }
      } catch (err) {
        console.error("Session restoration error:", err);
        logoutCustomer();

        if (!cancelled) {
          setCurrentCustomer(null);
        }
      }
    }

    restoreCustomerSession();

    return () => {
      cancelled = true;
    };
  }, []);

  // Handle successful login or registration
  function handleAuthenticated(customer) {
    setCurrentCustomer(customer);
    setIsAuthOpen(false);
  }

  // Handle customer logout
  function handleLogout() {
    logoutCustomer();
    setCurrentCustomer(null);
    setShowAddressManager(false);
    setShowMyOrders(false);
  }

  // Shared Navbar properties
  const navbarProps = {
    cartCount,
    onCartClick: () => setIsCartOpen(true),
    customer: currentCustomer,
    onAccountClick: () => setIsAuthOpen(true),
    onLogout: handleLogout,
    onAddressesClick: () => {
      setShowMyOrders(false);
      setShowCheckout(false);
      setShowAddressManager(true);
    },
    onOrdersClick: () => {
      setShowAddressManager(false);
      setShowCheckout(false);
      setShowMyOrders(true);
    },
  };

  // Fetch categories
  useEffect(() => {
    async function loadCategories() {
      try {
        const response = await getCategories();

        setCategories(
          getRows(response, ["categories", "items", "data"])
        );
      } catch (err) {
        console.error("Category loading error:", err);
      }
    }

    loadCategories();
  }, []);

  // Fetch products when filters change
  useEffect(() => {
    let cancelled = false;

    async function loadProducts() {
      setLoading(true);
      setError("");
      setProducts([]);

      try {
        const response = await getProducts({
          category: selectedCategory,
          search,
          sortBy,
          order: sortBy === "rating" ? "desc" : "asc",
          limit: PAGE_SIZE,
          offset: 0,
        });

        if (cancelled) return;

        const rows = getRows(response, [
          "products",
          "items",
          "results",
          "data",
        ]);

        setProducts(rows);

        setTotal(
          response?.total ??
          response?.total_count ??
          response?.count ??
          rows.length
        );
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Unable to load food products.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadProducts();

    return () => {
      cancelled = true;
    };
  }, [selectedCategory, search, sortBy]);

  // Refresh the shared PostgreSQL cart after chatbot actions.
  async function handleChatbotCartUpdated() {
    const response = await getCart();
    setCartItems(response.items || []);
  }

  // Add item to the PostgreSQL cart.
  async function handleAddToCart(product) {
    try {
      const response = await addCartItem(product.external_id, 1);
      setCartItems(response.items || []);

      setToastMessage(`${product.product_name} added to your cart`);

      setTimeout(() => {
        setToastMessage("");
      }, 3000);
    } catch (err) {
      setToastMessage(err.message || "Unable to add item to cart.");
    }
  }

  // Increase or decrease an item's server-side quantity.
  async function handleUpdateQuantity(productId, change) {
    const item = cartItems.find(
      (cartItem) => cartItem.external_id === productId
    );

    if (!item) return;

    const nextQuantity = item.quantity + change;

    try {
      const response = nextQuantity <= 0
        ? await removeCartItem(productId)
        : await updateCartItem(productId, nextQuantity);

      setCartItems(response.items || []);
    } catch (err) {
      setToastMessage(err.message || "Unable to update cart.");
    }
  }

  // Remove one item from the server-side cart.
  async function handleRemoveItem(productId) {
    try {
      const response = await removeCartItem(productId);
      setCartItems(response.items || []);
    } catch (err) {
      setToastMessage(err.message || "Unable to remove item.");
    }
  }

  async function handleClearCart() {
    try {
      const response = await clearCart();
      setCartItems(response.items || []);
    } catch (err) {
      setToastMessage(err.message || "Unable to clear cart.");
    }
  }

  // Open checkout page
  function handleCheckout() {
    setIsCartOpen(false);
    setCheckoutError("");
    setShowCheckout(true);
  }

  // Return from checkout to cart
  function handleBackToCart() {
    setShowCheckout(false);
    setIsCartOpen(true);
  }

 // Submit order to FastAPI
async function handlePlaceOrder(formData) {
  if (orderSubmissionLock.current) return;

  orderSubmissionLock.current = true;
  setIsSubmitting(true);
  setCheckoutError("");

  try {
    const orderData = {
      ...formData,
      items: cartItems.map((item) => ({
        external_id: item.external_id,
        quantity: item.quantity,
      })),
    };

    const response = await createOrder(orderData);

    setOrderConfirmation(response);

    try {
      await clearCart();
    } catch (clearError) {
      console.error("Order placed, but cart clearing failed:", clearError);
    }

    setCartItems([]);
    setShowCheckout(false);
    setIsCartOpen(false);
    setToastMessage("");
  } catch (err) {
    setCheckoutError(
      err.message || "Something went wrong while placing your order."
    );
  } finally {
    orderSubmissionLock.current = false;
    setIsSubmitting(false);
  }
}

  // Search submission
  function handleSearch(event) {
    event.preventDefault();
    setSearch(searchInput.trim());
  }

  // Load more products
  async function handleLoadMore() {
    setLoadingMore(true);

    try {
      const response = await getProducts({
        category: selectedCategory,
        search,
        sortBy,
        order: "asc",
        limit: PAGE_SIZE,
        offset: products.length,
      });

      const rows = getRows(response, [
        "products",
        "items",
        "results",
        "data",
      ]);

      setProducts((previous) => [...previous, ...rows]);

      if (response?.total != null) {
        setTotal(response.total);
      } else if (response?.total_count != null) {
        setTotal(response.total_count);
      }
    } catch (err) {
      setError(err.message || "Unable to load more products.");
    } finally {
      setLoadingMore(false);
    }
  }

  // Authentication modal
  const authModal = isAuthOpen ? (
    <AuthModal
      onClose={() => setIsAuthOpen(false)}
      onAuthenticated={handleAuthenticated}
    />
  ) : null;

  // Show order confirmation
  if (orderConfirmation) {
    return (
      <>
        <Navbar {...navbarProps} />

        <OrderConfirmation
          order={orderConfirmation.order}
          onContinueShopping={() => {
            setOrderConfirmation(null);
            setShowCheckout(false);
            setIsCartOpen(false);
          }}
        />

        <footer className="footer">
          <span>SAVARGURI</span>
          <p>BY GURIJALA SAI VARDHAN</p>
          <small>Â© 2026 SAVARGURI. ALL RIGHTS RESERVED.</small>
        </footer>

        {authModal}
      </>
    );
  }

  // Show the saved-address management page
  if (showAddressManager && currentCustomer) {
    return (
      <>
        <Navbar {...navbarProps} />
        <AddressManager onBack={() => setShowAddressManager(false)} />
        {authModal}
      </>
    );
  }

  // Show the signed-in customer's order history.
  if (showMyOrders && currentCustomer) {
    return (
      <>
        <Navbar {...navbarProps} />
        <MyOrders onBack={() => setShowMyOrders(false)} />
        {authModal}
      </>
    );
  }

  // Show checkout page
  if (showCheckout) {
    return (
      <>
        <Navbar {...navbarProps} />

        <Checkout
          cartItems={cartItems}
          currentCustomer={currentCustomer}
          onBack={handleBackToCart}
          onPlaceOrder={handlePlaceOrder}
          isSubmitting={isSubmitting}
          error={checkoutError}
        />

        {authModal}
      </>
    );
  }

  const hasMore = products.length < total;

  return (
    <>
      <Navbar {...navbarProps} />

      <main>
        <Hero />

        <section className="intro-section" id="about">
          <p className="eyebrow">THE SAVARGURI EXPERIENCE</p>

          <h2>
            A passion for food.
            <br />
            <span>A taste for excellence.</span>
          </h2>

          <p>
            Explore a carefully curated collection of dishes,
            where every selection brings something special to the table.
          </p>
        </section>

        <section className="menu-section" id="menu">
          <div className="menu-heading">
            <div>
              <p className="eyebrow">DISCOVER OUR COLLECTION</p>
              <h2>Explore Our Menu</h2>
              <p className="menu-subtitle">
                Discover dishes selected for every craving.
              </p>
            </div>

            <span className="menu-count">{total} DISHES</span>
          </div>

          <CategoryList
            categories={categories}
            selectedCategory={selectedCategory}
            onSelect={setSelectedCategory}
          />

          <div className="menu-toolbar">
            <form className="search-form" onSubmit={handleSearch}>
              <Search size={18} />

              <input
                type="search"
                placeholder="Search your favourite dishes..."
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />

              <button type="submit">Search</button>
            </form>

            <div className="sort-control">
              <SlidersHorizontal size={16} />

              <select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
                aria-label="Sort products"
              >
                <option value="name">Name</option>
                <option value="price">Price</option>
                <option value="rating">Rating</option>
              </select>
            </div>
          </div>

          {error && <div className="error-message">{error}</div>}

          {loading ? (
            <div className="loading-message">
              Discovering delicious dishes...
            </div>
          ) : products.length === 0 ? (
            <div className="empty-message">
              <h3>No dishes found</h3>
              <p>Try another search or choose a different category.</p>
            </div>
          ) : (
            <>
              <div className="product-grid">
                {products.map((product) => (
                  <ProductCard
                    key={product.external_id}
                    product={product}
                    onAddToCart={handleAddToCart}
                  />
                ))}
              </div>

              {hasMore && (
                <div className="load-more-wrapper">
                  <button
                    className="load-more-button"
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                  >
                    {loadingMore ? "Loading..." : "Load More Dishes"}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </main>

      <footer className="footer" id="contact">
        <span>SAVARGURI</span>
        <p>BY GURIJALA SAI VARDHAN</p>
        <small>Â© 2026 SAVARGURI. ALL RIGHTS RESERVED.</small>
      </footer>

      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cartItems={cartItems}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
        onCheckout={handleCheckout}
      />

      {toastMessage && (
        <div className="cart-toast">
          <div className="toast-check">
            <Check size={18} />
          </div>

          <div className="toast-content">
            <strong>Added to your cart</strong>
            <span>{toastMessage}</span>
          </div>

          <button
            className="toast-view-button"
            onClick={() => {
              setToastMessage("");
              setIsCartOpen(true);
            }}
          >
            View Cart
          </button>

          <button
            className="toast-close"
            onClick={() => setToastMessage("")}
            aria-label="Dismiss notification"
          >
            Ã—
          </button>
        </div>
      )}

      {authModal}
      <Chatbot onCartUpdated={handleChatbotCartUpdated} currentCustomer={currentCustomer} />
    </>
  );
}

export default App;




