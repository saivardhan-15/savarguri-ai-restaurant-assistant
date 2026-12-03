
import { useState } from "react";
import { ArrowLeft, ShoppingBag } from "lucide-react";

export default function Checkout({
  cartItems,
  onBack,
  onPlaceOrder,
  isSubmitting,
  error,
}) {
  const [formData, setFormData] = useState({
    customer_name: "",
    customer_email: "",
    customer_phone: "",
    address_line: "",
    city: "",
    state: "",
    postal_code: "",
    delivery_notes: "",
  });

  const subtotal = cartItems.reduce(
    (total, item) =>
      total + Number(item.source_price) * item.quantity,
    0
  );

  const deliveryFee = 0;
  const total = subtotal + deliveryFee;

  function handleChange(event) {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    onPlaceOrder(formData);
  }

  return (
    <main className="checkout-page">
      <button className="checkout-back-button" onClick={onBack}>
        <ArrowLeft size={18} />
        Back to Cart
      </button>

      <div className="checkout-heading">
        <p className="eyebrow">COMPLETE YOUR SELECTION</p>
        <h1>Checkout</h1>
        <p>Just a few details before your order is placed.</p>
      </div>

      <div className="checkout-layout">
        <form className="checkout-form" onSubmit={handleSubmit}>
          <h2>Delivery Information</h2>

          <label>
            Full Name
            <input
              name="customer_name"
              value={formData.customer_name}
              onChange={handleChange}
              placeholder="Enter your full name"
              minLength={2}
              maxLength={100}
              required
            />
          </label>

          <label>
            Email Address
            <input
              type="email"
              name="customer_email"
              value={formData.customer_email}
              onChange={handleChange}
              placeholder="you@example.com"
              required
            />
          </label>

          <label>
            Phone Number
            <input
              type="tel"
              name="customer_phone"
              value={formData.customer_phone}
              onChange={handleChange}
              placeholder="Enter your phone number"
              minLength={7}
              maxLength={20}
              required
            />
          </label>

          <label>
            Address
            <textarea
              name="address_line"
              value={formData.address_line}
              onChange={handleChange}
              placeholder="House number, street and area"
              minLength={5}
              maxLength={250}
              required
            />
          </label>

          <div className="checkout-form-row">
            <label>
              City
              <input
                name="city"
                value={formData.city}
                onChange={handleChange}
                placeholder="City"
                required
              />
            </label>

            <label>
              State
              <input
                name="state"
                value={formData.state}
                onChange={handleChange}
                placeholder="State"
                required
              />
            </label>
          </div>

          <label>
            Postal Code
            <input
              name="postal_code"
              value={formData.postal_code}
              onChange={handleChange}
              placeholder="Postal code"
              minLength={3}
              maxLength={12}
              required
            />
          </label>

          <label>
            Delivery Notes (Optional)
            <textarea
              name="delivery_notes"
              value={formData.delivery_notes}
              onChange={handleChange}
              placeholder="Any special delivery instructions?"
              maxLength={500}
            />
          </label>

          {error && (
            <p className="checkout-error">{error}</p>
          )}

          <button
            type="submit"
            className="checkout-place-order"
            disabled={isSubmitting || cartItems.length === 0}
          >
            {isSubmitting ? "Placing Your Order..." : "Place Order"}
          </button>

          <p className="checkout-payment-note">
            This portfolio project currently uses simulated payment.
            No real payment will be collected.
          </p>
        </form>

        <aside className="checkout-summary">
          <h2>
            <ShoppingBag size={20} />
            Your Order
          </h2>

          {cartItems.map((item) => (
            <div className="checkout-summary-item" key={item.external_id}>
              <div>
                <strong>{item.product_name}</strong>
                <span>Quantity: {item.quantity}</span>
              </div>

              <strong>
                {(Number(item.source_price) * item.quantity).toFixed(2)}
              </strong>
            </div>
          ))}

          <div className="checkout-total-row">
            <span>Subtotal</span>
            <strong>{subtotal.toFixed(2)}</strong>
          </div>

          <div className="checkout-total-row">
            <span>Delivery</span>
            <strong>
              {deliveryFee === 0 ? "Free" : deliveryFee.toFixed(2)}
            </strong>
          </div>

          <div className="checkout-grand-total">
            <span>Total</span>
            <strong>{total.toFixed(2)}</strong>
          </div>
        </aside>
      </div>
    </main>
  );
}
