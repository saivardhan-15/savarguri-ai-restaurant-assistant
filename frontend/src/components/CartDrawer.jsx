
import { Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";

export default function CartDrawer({
  isOpen,
  onClose,
  cartItems,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onCheckout,
}) {
  const subtotal = cartItems.reduce(
    (total, item) =>
      total + Number(item.source_price) * item.quantity,
    0
  );

  const totalItems = cartItems.reduce(
    (total, item) => total + item.quantity,
    0
  );

  if (!isOpen) return null;

  return (
    <div className="cart-overlay" onClick={onClose}>
      <aside
        className="cart-drawer"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="cart-header">
          <div>
            <p className="eyebrow">YOUR SELECTION</p>
            <h2>Your Cart ({totalItems})</h2>
          </div>

          <button
            className="cart-close-button"
            onClick={onClose}
            aria-label="Close cart"
          >
            <X size={23} />
          </button>
        </div>

        {cartItems.length === 0 ? (
          <div className="empty-cart">
            <ShoppingBag size={48} />
            <h3>Your cart is empty</h3>
            <p>Discover something delicious from our menu.</p>
            <button onClick={onClose} className="continue-shopping">
              Explore Menu
            </button>
          </div>
        ) : (
          <>
            <div className="cart-items">
              {cartItems.map((item) => (
                <div className="cart-item" key={item.external_id}>
                  <img
                    src={item.image_url}
                    alt={item.product_name}
                  />

                  <div className="cart-item-info">
                    <h3>{item.product_name}</h3>

                    <p>
                      {Number(item.source_price).toFixed(2)}
                    </p>

                    <div className="quantity-controls">
                      <button
                        onClick={() =>
                          onUpdateQuantity(item.external_id, -1)
                        }
                        aria-label="Decrease quantity"
                      >
                        <Minus size={13} />
                      </button>

                      <span>{item.quantity}</span>

                      <button
                        onClick={() =>
                          onUpdateQuantity(item.external_id, 1)
                        }
                        aria-label="Increase quantity"
                      >
                        <Plus size={13} />
                      </button>
                    </div>
                  </div>

                  <button
                    className="remove-item"
                    onClick={() => onRemoveItem(item.external_id)}
                    aria-label="Remove item"
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              ))}
            </div>

            <div className="cart-summary">
              <div className="subtotal-row">
                <span>Subtotal</span>
                <strong>{subtotal.toFixed(2)}</strong>
              </div>

              <p className="cart-note">
                Delivery charges and taxes will be calculated at checkout.
              </p>

              <button
                className="checkout-button"
                onClick={onCheckout}
              >
                Proceed to Checkout
              </button>

              <button
                className="continue-shopping"
                onClick={onClearCart}
              >
                Clear Cart
              </button>

              <button
                className="continue-shopping"
                onClick={onClose}
              >
                Continue Shopping
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
