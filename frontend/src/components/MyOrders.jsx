import { useEffect, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  MapPin,
  Package,
  PackageCheck,
  RefreshCw,
} from "lucide-react";

import { getMyOrders, getOrderByNumber } from "../services/api";
import "./MyOrders.css";

function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function formatDate(value) {
  if (!value) return "Date unavailable";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function readableStatus(value) {
  if (!value) return "Unknown";
  return String(value)
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function MyOrders({ onBack }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedOrderNumber, setSelectedOrderNumber] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  async function loadOrders() {
    setLoading(true);
    setError("");

    try {
      const response = await getMyOrders();
      setOrders(Array.isArray(response.orders) ? response.orders : []);
    } catch (err) {
      setError(err.message || "Unable to load your orders. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOrders();
  }, []);

  async function toggleOrder(orderNumber) {
    if (selectedOrderNumber === orderNumber) {
      setSelectedOrderNumber(null);
      setSelectedOrder(null);
      setDetailError("");
      return;
    }

    setSelectedOrderNumber(orderNumber);
    setSelectedOrder(null);
    setDetailError("");
    setDetailLoading(true);

    try {
      const response = await getOrderByNumber(orderNumber);
      setSelectedOrder(response.order || response);
    } catch (err) {
      setDetailError(err.message || "Unable to load order details.");
    } finally {
      setDetailLoading(false);
    }
  }

  return (
    <main className="my-orders-page">
      <div className="my-orders-container">
        <button className="my-orders-back" onClick={onBack} type="button">
          <ArrowLeft size={17} />
          Back to shopping
        </button>

        <header className="my-orders-header">
          <p className="my-orders-eyebrow">SAVARGURI ACCOUNT</p>
          <h1>My Orders</h1>
          <p>View your order history and delivery details.</p>
        </header>

        {!loading && !error && (
          <div className="my-orders-count">
            <PackageCheck size={18} />
            {orders.length} {orders.length === 1 ? "order" : "orders"} found
          </div>
        )}

        {loading && (
          <div className="my-orders-message">
            <RefreshCw className="my-orders-spinner" size={24} />
            <p>Loading your orders...</p>
          </div>
        )}

        {!loading && error && (
          <div className="my-orders-message my-orders-error">
            <p>{error}</p>
            <button type="button" onClick={loadOrders}>Try again</button>
          </div>
        )}

        {!loading && !error && orders.length === 0 && (
          <section className="my-orders-empty">
            <div className="my-orders-empty-icon">
              <Package size={34} />
            </div>
            <h2>No orders yet</h2>
            <p>Your completed order history will appear here.</p>
            <button type="button" onClick={onBack}>Explore the menu</button>
          </section>
        )}

        {!loading && !error && orders.length > 0 && (
          <section className="my-orders-list">
            {orders.map((order) => {
              const isExpanded =
                selectedOrderNumber === order.order_number;

              return (
                <article className="my-order-card" key={order.order_number}>
                  <div className="my-order-summary">
                    <div className="my-order-main-info">
                      <span className="my-order-label">ORDER NUMBER</span>
                      <h2>{order.order_number}</h2>
                      <span className="my-order-date">
                        <CalendarDays size={14} />
                        {formatDate(order.created_at)}
                      </span>
                    </div>

                    <div className="my-order-side-info">
                      <span className={`my-order-status status-${String(order.order_status || "unknown").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}>
                        {readableStatus(order.order_status)}
                      </span>
                      <strong>{formatCurrency(order.total_amount)}</strong>
                      <span className="my-order-item-count">
                        {order.items?.length || 0} item types
                      </span>
                    </div>
                  </div>

                  <div className="my-order-preview">
                    {(order.items || []).slice(0, 3).map((item, index) => (
                      <span key={`${item.external_id}-${index}`}>
                        {item.product_name} ? {item.quantity}
                      </span>
                    ))}
                    {(order.items || []).length > 3 && (
                      <span>+{order.items.length - 3} more</span>
                    )}
                  </div>

                  <button
                    className="my-order-details-button"
                    type="button"
                    onClick={() => toggleOrder(order.order_number)}
                    aria-expanded={isExpanded}
                  >
                    {isExpanded ? "Hide details" : "View order details"}
                    {isExpanded
                      ? <ChevronUp size={17} />
                      : <ChevronDown size={17} />}
                  </button>

                  {isExpanded && (
                    <div className="my-order-details">
                      {detailLoading && (
                        <p className="my-order-detail-message">
                          Loading order details...
                        </p>
                      )}

                      {detailError && (
                        <p className="my-order-detail-error">{detailError}</p>
                      )}

                      {selectedOrder && !detailLoading && (
                        <>
                          <div className="my-order-detail-grid">
                            <section>
                              <h3><MapPin size={17} /> Delivery address</h3>
                              <p>{selectedOrder.customer_name}</p>
                              <p>{selectedOrder.address_line}</p>
                              <p>
                                {selectedOrder.city}, {selectedOrder.state}
                                {" "}- {selectedOrder.postal_code}
                              </p>
                              {selectedOrder.delivery_notes && (
                                <p className="my-order-note">
                                  Delivery note: {selectedOrder.delivery_notes}
                                </p>
                              )}
                            </section>

                            <section>
                              <h3><PackageCheck size={17} /> Order information</h3>
                              <p>
                                Status: <strong>{readableStatus(selectedOrder.order_status)}</strong>
                              </p>
                              <p>
                                Payment method: <strong>{readableStatus(selectedOrder.payment_method)}</strong>
                              </p>
                              <p>
                                Payment status: <strong>{readableStatus(selectedOrder.payment_status)}</strong>
                              </p>
                            </section>
                          </div>

                          <div className="my-order-detail-items">
                            <h3>Items ordered</h3>
                            {(selectedOrder.items || []).map((item, index) => (
                              <div
                                className="my-order-detail-item"
                                key={`${item.external_id}-${index}`}
                              >
                                {item.image_url ? (
                                  <img src={item.image_url} alt={item.product_name} />
                                ) : (
                                  <div className="my-order-item-placeholder">
                                    <Package size={19} />
                                  </div>
                                )}
                                <div className="my-order-detail-item-name">
                                  <strong>{item.product_name}</strong>
                                  <span>
                                    {item.quantity} ? {formatCurrency(item.unit_price)}
                                  </span>
                                </div>
                                <strong>{formatCurrency(item.line_total)}</strong>
                              </div>
                            ))}
                          </div>

                          <div className="my-order-total">
                            <div>
                              <span>Subtotal</span>
                              <strong>{formatCurrency(selectedOrder.subtotal)}</strong>
                            </div>
                            <div>
                              <span>Delivery fee</span>
                              <strong>
                                {Number(selectedOrder.delivery_fee) === 0
                                  ? "Free"
                                  : formatCurrency(selectedOrder.delivery_fee)}
                              </strong>
                            </div>
                            <div className="my-order-grand-total">
                              <span>Total paid / payable</span>
                              <strong>{formatCurrency(selectedOrder.total_amount)}</strong>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        )}
      </div>
    </main>
  );
}
