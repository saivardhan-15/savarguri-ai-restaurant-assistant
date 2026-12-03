
import {
  CheckCircle2,
  Copy,
  MapPin,
  PackageCheck,
  CreditCard,
  ArrowRight,
} from "lucide-react";

export default function OrderConfirmation({
  order,
  onContinueShopping,
}) {
  if (!order) return null;

  const orderNumber = order.order_number;

  async function handleCopyOrderNumber() {
    try {
      await navigator.clipboard.writeText(orderNumber);
      alert("Order number copied successfully!");
    } catch {
      alert(`Your order number is: ${orderNumber}`);
    }
  }

  function formatDate(dateString) {
    if (!dateString) return "Not available";

    return new Date(dateString).toLocaleString("en-IN", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  return (
    <main className="order-confirmation-page">
      <div className="order-confirmation-container">

        {/* Success Header */}
        <section className="confirmation-success">
          <div className="confirmation-success-icon">
            <CheckCircle2 size={52} />
          </div>

          <p className="eyebrow">SAVARGURI</p>

          <h1>Thank You for Your Order!</h1>

          <p>
            Your order has been successfully placed.
            We appreciate your selection.
          </p>
        </section>

        {/* Order Number */}
        <section className="confirmation-order-card">
          <div>
            <span>YOUR ORDER NUMBER</span>
            <h2>{orderNumber}</h2>
          </div>

          <button
            className="copy-order-button"
            onClick={handleCopyOrderNumber}
            type="button"
          >
            <Copy size={16} />
            Copy
          </button>
        </section>

        {/* Customer and Delivery Details */}
        <section className="confirmation-details-grid">

          <div className="confirmation-detail-card">
            <h3>
              <MapPin size={19} />
              Delivery Information
            </h3>

            <strong>{order.customer_name}</strong>

            <p>{order.customer_email}</p>
            <p>{order.customer_phone}</p>

            <p>{order.address_line}</p>
            <p>
              {order.city}, {order.state} - {order.postal_code}
            </p>

            {order.delivery_notes && (
              <p>Note: {order.delivery_notes}</p>
            )}
          </div>

          <div className="confirmation-detail-card">
            <h3>
              <PackageCheck size={19} />
              Order Information
            </h3>

            <p>
              <span>Order Status</span>
              <strong className="confirmation-status">
                {order.order_status}
              </strong>
            </p>

            <p>
              <span>Order Date</span>
              <strong>{formatDate(order.created_at)}</strong>
            </p>

            <p>
              <span>Payment Method</span>
              <strong>{order.payment_method}</strong>
            </p>

            <p>
              <span>Payment Status</span>
              <strong className="confirmation-payment-status">
                {order.payment_status}
              </strong>
            </p>
          </div>

        </section>

        {/* Ordered Products */}
        <section className="confirmation-items-card">
          <h3>Your Ordered Items</h3>

          {order.items?.map((item) => (
            <div
              className="confirmation-item"
              key={item.external_id}
            >
              <img
                src={item.image_url}
                alt={item.product_name}
              />

              <div className="confirmation-item-info">
                <strong>{item.product_name}</strong>
                <span>Quantity: {item.quantity}</span>
                <span>Unit price: {Number(item.unit_price).toFixed(2)}</span>
              </div>

              <strong className="confirmation-item-price">
                {Number(item.line_total).toFixed(2)}
              </strong>
            </div>
          ))}
        </section>

        {/* Price Summary */}
        <section className="confirmation-total-card">
          <h3>Payment Summary</h3>

          <div>
            <span>Subtotal</span>
            <strong>{Number(order.subtotal).toFixed(2)}</strong>
          </div>

          <div>
            <span>Delivery Fee</span>
            <strong>
              {Number(order.delivery_fee) === 0
                ? "Free"
                : Number(order.delivery_fee).toFixed(2)}
            </strong>
          </div>

          <div className="confirmation-grand-total">
            <span>Total Amount</span>
            <strong>{Number(order.total_amount).toFixed(2)}</strong>
          </div>
        </section>

        {/* Continue Shopping */}
        <button
          className="confirmation-continue-button"
          onClick={onContinueShopping}
        >
          Continue Exploring
          <ArrowRight size={18} />
        </button>

        <p className="confirmation-footer-note">
          Thank you for choosing SAVARGURI.
          <br />
          An Elevated Dining Experience.
        </p>

      </div>
    </main>
  );
}
