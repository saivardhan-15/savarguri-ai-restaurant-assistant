import { useEffect, useState } from "react";
import { ArrowLeft, ShoppingBag, MapPin, Plus, Check } from "lucide-react";
import { getMyAddresses, createAddress } from "../services/api";

const EMPTY_ADDRESS = {
  customer_name: "",
  customer_email: "",
  customer_phone: "",
  house_building: "",
  street: "",
  locality: "",
  landmark: "",
  city: "",
  state: "",
  postal_code: "",
  delivery_notes: "",
};

function addressToForm(address, customer) {
  return {
    customer_name: address.recipient_name || customer?.full_name || "",
    customer_email: customer?.email || "",
    customer_phone: address.phone || customer?.phone || "",
    house_building: address.house_building || "",
    street: address.street || "",
    locality: address.locality || "",
    landmark: address.landmark || "",
    city: address.city || "",
    state: address.state || "",
    postal_code: address.postal_code || "",
    delivery_notes: address.delivery_notes || "",
  };
}

function buildAddressLine(data) {
  return [
    data.house_building,
    data.street,
    data.locality,
    data.landmark ? `Near ${data.landmark}` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

export default function Checkout({
  cartItems,
  currentCustomer,
  onBack,
  onPlaceOrder,
  isSubmitting,
  error,
}) {
  const [formData, setFormData] = useState({
    ...EMPTY_ADDRESS,
    customer_name: currentCustomer?.full_name || "",
    customer_email: currentCustomer?.email || "",
    customer_phone: currentCustomer?.phone || "",
  });

  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [isNewAddress, setIsNewAddress] = useState(true);
  const [addressLabel, setAddressLabel] = useState("Home");
  const [saveAddress, setSaveAddress] = useState(false);
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [addressError, setAddressError] = useState("");
  const [savingAddress, setSavingAddress] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadAddresses() {
      if (!currentCustomer) {
        setAddresses([]);
        return;
      }

      setLoadingAddresses(true);
      setAddressError("");

      try {
        const response = await getMyAddresses();

        if (cancelled) return;

        const rows = response.addresses || [];
        setAddresses(rows);

        if (rows.length > 0) {
          const preferred = rows.find((item) => item.is_default) || rows[0];

          setSelectedAddressId(preferred.id);
          setIsNewAddress(false);
          setFormData((previous) => ({
            ...previous,
            ...addressToForm(preferred, currentCustomer),
          }));
        } else {
          setIsNewAddress(true);
          setSelectedAddressId(null);
        }
      } catch (err) {
        if (!cancelled) {
          setAddressError(err.message || "Unable to load saved addresses.");
        }
      } finally {
        if (!cancelled) setLoadingAddresses(false);
      }
    }

    loadAddresses();

    return () => {
      cancelled = true;
    };
  }, [currentCustomer?.id]);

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

    if (
      selectedAddressId !== null &&
      name !== "customer_email"
    ) {
      setSelectedAddressId(null);
      setIsNewAddress(true);
    }
  }

  function selectSavedAddress(address) {
    setSelectedAddressId(address.id);
    setIsNewAddress(false);
    setSaveAddress(false);
    setAddressError("");
    setFormData((previous) => ({
      ...previous,
      ...addressToForm(address, currentCustomer),
    }));
  }

  function startNewAddress() {
    setSelectedAddressId(null);
    setIsNewAddress(true);
    setSaveAddress(false);
    setAddressLabel("Home");
    setAddressError("");
    setFormData((previous) => ({
      ...previous,
      house_building: "",
      street: "",
      locality: "",
      landmark: "",
      city: "",
      state: "",
      postal_code: "",
      delivery_notes: "",
      customer_name: currentCustomer?.full_name || previous.customer_name,
      customer_email: currentCustomer?.email || previous.customer_email,
      customer_phone: currentCustomer?.phone || previous.customer_phone,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setAddressError("");

    const addressLine = buildAddressLine(formData);

    const orderForm = {
      customer_name: formData.customer_name.trim(),
      customer_email: formData.customer_email.trim(),
      customer_phone: formData.customer_phone.trim(),
      address_line: addressLine,
      city: formData.city.trim(),
      state: formData.state.trim(),
      postal_code: formData.postal_code.trim(),
      delivery_notes: formData.delivery_notes.trim() || null,
    };

    if (selectedAddressId !== null && !isNewAddress) {
      onPlaceOrder({
        ...orderForm,
        saved_address_id: selectedAddressId,
      });
      return;
    }

    if (saveAddress && currentCustomer) {
      setSavingAddress(true);

      try {
        const response = await createAddress({
          label: addressLabel,
          recipient_name: formData.customer_name.trim(),
          phone: formData.customer_phone.trim(),
          house_building: formData.house_building.trim(),
          street: formData.street.trim(),
          locality: formData.locality.trim(),
          landmark: formData.landmark.trim() || null,
          city: formData.city.trim(),
          state: formData.state.trim(),
          postal_code: formData.postal_code.trim(),
          delivery_notes: formData.delivery_notes.trim() || null,
          is_default: addresses.length === 0,
        });

        const savedAddress = response.address;

        if (!savedAddress?.id) {
          throw new Error("Address was saved, but its ID was not returned.");
        }

        setAddresses((previous) => [savedAddress, ...previous]);
        setSelectedAddressId(savedAddress.id);
        setIsNewAddress(false);
        setSaveAddress(false);

        onPlaceOrder({
          ...orderForm,
          address_line: savedAddress.address_line || addressLine,
          saved_address_id: savedAddress.id,
        });
      } catch (err) {
        setAddressError(err.message || "Unable to save this address.");
      } finally {
        setSavingAddress(false);
      }

      return;
    }

    onPlaceOrder(orderForm);
  }

  const isBusy = isSubmitting || savingAddress;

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

          {currentCustomer && (
            <section className="checkout-address-section">
              <div className="checkout-section-heading">
                <MapPin size={18} />
                <h3>Your Saved Addresses</h3>
              </div>

              {loadingAddresses && (
                <p className="checkout-muted">Loading your saved addresses...</p>
              )}

              {!loadingAddresses && addresses.length > 0 && (
                <div className="checkout-address-list">
                  {addresses.map((address) => (
                    <button
                      type="button"
                      key={address.id}
                      className={`checkout-address-card ${
                        selectedAddressId === address.id && !isNewAddress
                          ? "selected"
                          : ""
                      }`}
                      onClick={() => selectSavedAddress(address)}
                    >
                      <span className="checkout-address-card-top">
                        <strong>{address.label}</strong>
                        {address.is_default && (
                          <span className="checkout-default-tag">Default</span>
                        )}
                        {selectedAddressId === address.id && !isNewAddress && (
                          <Check size={17} />
                        )}
                      </span>
                      <span>{address.recipient_name} · {address.phone}</span>
                      <span>{address.address_line}</span>
                      <span>
                        {address.city}, {address.state} - {address.postal_code}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                className={`checkout-new-address-button ${isNewAddress ? "selected" : ""}`}
                onClick={startNewAddress}
              >
                <Plus size={17} />
                Deliver to a new address
              </button>
            </section>
          )}

          <div className="checkout-section-heading checkout-contact-heading">
            <h3>{currentCustomer ? "Delivery Contact" : "Your Details"}</h3>
          </div>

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

          <div className="checkout-section-heading checkout-contact-heading">
            <h3>Delivery Address</h3>
          </div>

          <label>
            House / Flat / Building
            <input
              name="house_building"
              value={formData.house_building}
              onChange={handleChange}
              placeholder="House or flat number and building"
              minLength={2}
              maxLength={150}
              required
            />
          </label>

          <label>
            Street / Road
            <input
              name="street"
              value={formData.street}
              onChange={handleChange}
              placeholder="Street or road"
              minLength={2}
              maxLength={150}
              required
            />
          </label>

          <label>
            Area / Locality
            <input
              name="locality"
              value={formData.locality}
              onChange={handleChange}
              placeholder="Area or locality"
              minLength={2}
              maxLength={150}
              required
            />
          </label>

          <label>
            Landmark (Optional)
            <input
              name="landmark"
              value={formData.landmark}
              onChange={handleChange}
              placeholder="Nearby landmark"
              maxLength={150}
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
                minLength={2}
                maxLength={100}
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
                minLength={2}
                maxLength={100}
                required
              />
            </label>
          </div>

          <label>
            PIN Code
            <input
              name="postal_code"
              value={formData.postal_code}
              onChange={handleChange}
              placeholder="PIN code"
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

          {currentCustomer && isNewAddress && (
            <div className="checkout-save-address">
              <label className="checkout-checkbox-label">
                <input
                  type="checkbox"
                  checked={saveAddress}
                  onChange={(event) => setSaveAddress(event.target.checked)}
                />
                Save this address to my account
              </label>

              {saveAddress && (
                <label>
                  Address Type
                  <select
                    value={addressLabel}
                    onChange={(event) => setAddressLabel(event.target.value)}
                  >
                    <option value="Home">Home</option>
                    <option value="Work">Work</option>
                    <option value="Other">Other</option>
                  </select>
                </label>
              )}
            </div>
          )}

          {(error || addressError) && (
            <p className="checkout-error">{addressError || error}</p>
          )}

          <button
            type="submit"
            className="checkout-place-order"
            disabled={isBusy || cartItems.length === 0 || loadingAddresses}
          >
            {savingAddress
              ? "Saving Address..."
              : isSubmitting
                ? "Placing Your Order..."
                : "Place Order"}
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
            <strong>{deliveryFee === 0 ? "Free" : deliveryFee.toFixed(2)}</strong>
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
