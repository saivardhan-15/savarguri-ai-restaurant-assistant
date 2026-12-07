import "../styles/addresses.css";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  MapPin,
  Plus,
  Pencil,
  Trash2,
  Star,
  Home,
  BriefcaseBusiness,
  MapPinned,
  X,
  LoaderCircle,
} from "lucide-react";

import {
  getMyAddresses,
  createAddress,
  updateAddress,
  setDefaultAddress,
  deleteAddress,
} from "../services/api";

const EMPTY_FORM = {
  label: "Home",
  recipient_name: "",
  phone: "",
  house_building: "",
  street: "",
  locality: "",
  landmark: "",
  city: "",
  state: "",
  postal_code: "",
  delivery_notes: "",
  is_default: false,
};

function getAddressIcon(label) {
  if (label === "Work") return <BriefcaseBusiness size={19} />;
  if (label === "Other") return <MapPinned size={19} />;
  return <Home size={19} />;
}

export default function AddressManager({ onBack }) {
  const [addresses, setAddresses] = useState([]);
  const [formData, setFormData] = useState({ ...EMPTY_FORM });
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadAddresses() {
    setLoading(true);
    setError("");

    try {
      const response = await getMyAddresses();
      setAddresses(response.addresses || []);
    } catch (err) {
      setError(err.message || "Unable to load your addresses.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAddresses();
  }, []);

  function openNewAddress() {
    setEditingId(null);
    setFormData({
      ...EMPTY_FORM,
      is_default: addresses.length === 0,
    });
    setError("");
    setSuccess("");
    setShowForm(true);
  }

  function openEditAddress(address) {
    setEditingId(address.id);
    setFormData({
      ...EMPTY_FORM,
      ...address,
      house_building: address.house_building || "",
      street: address.street || "",
      locality: address.locality || "",
      landmark: address.landmark || "",
      delivery_notes: address.delivery_notes || "",
      is_default: Boolean(address.is_default),
    });
    setError("");
    setSuccess("");
    setShowForm(true);
  }

  function handleChange(event) {
    const { name, value, type, checked } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const payload = {
        ...formData,
        landmark: formData.landmark.trim() || null,
        delivery_notes: formData.delivery_notes.trim() || null,
      };

      if (editingId !== null) {
        await updateAddress(editingId, payload);
        setSuccess("Address updated successfully.");
      } else {
        await createAddress(payload);
        setSuccess("Address saved successfully.");
      }

      setShowForm(false);
      setEditingId(null);
      setFormData({ ...EMPTY_FORM });
      await loadAddresses();
    } catch (err) {
      setError(err.message || "Unable to save this address.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSetDefault(addressId) {
    setActionId(addressId);
    setError("");
    setSuccess("");

    try {
      await setDefaultAddress(addressId);
      await loadAddresses();
      setSuccess("Default address updated.");
    } catch (err) {
      setError(err.message || "Unable to update the default address.");
    } finally {
      setActionId(null);
    }
  }

  async function handleDelete(address) {
    const confirmed = window.confirm(
      `Delete the ${address.label} address for ${address.recipient_name}?`
    );

    if (!confirmed) return;

    setActionId(address.id);
    setError("");
    setSuccess("");

    try {
      await deleteAddress(address.id);
      await loadAddresses();
      setSuccess("Address deleted successfully.");
    } catch (err) {
      setError(err.message || "Unable to delete this address.");
    } finally {
      setActionId(null);
    }
  }

  return (
    <main className="address-page">
      <div className="address-page-inner">
        <button className="address-back-button" onClick={onBack}>
          <ArrowLeft size={17} />
          Back to SAVARGURI
        </button>

        <header className="address-heading">
          <p className="address-eyebrow">YOUR ACCOUNT</p>
          <h1>Saved <span>Addresses</span></h1>
          <p>Manage your delivery locations for a smoother experience.</p>
        </header>

        {error && <div className="address-alert address-alert-error">{error}</div>}
        {success && <div className="address-alert address-alert-success">{success}</div>}

        {!showForm && (
          <div className="address-toolbar">
            <div>
              <h2>Your delivery locations</h2>
              <p>{addresses.length} saved {addresses.length === 1 ? "address" : "addresses"}</p>
            </div>

            <button className="address-add-button" onClick={openNewAddress}>
              <Plus size={17} />
              Add New Address
            </button>
          </div>
        )}

        {loading ? (
          <div className="address-loading">
            <LoaderCircle className="address-spinner" size={25} />
            <span>Loading your addresses...</span>
          </div>
        ) : showForm ? (
          <section className="address-form-card">
            <div className="address-form-heading">
              <div>
                <p className="address-eyebrow">{editingId !== null ? "EDIT LOCATION" : "NEW LOCATION"}</p>
                <h2>{editingId !== null ? "Update address" : "Add a delivery address"}</h2>
              </div>
              <button
                type="button"
                className="address-close-button"
                onClick={() => setShowForm(false)}
                aria-label="Close address form"
              >
                <X size={20} />
              </button>
            </div>

            <form className="address-form" onSubmit={handleSubmit}>
              <div className="address-label-options">
                {["Home", "Work", "Other"].map((label) => (
                  <button
                    type="button"
                    key={label}
                    className={`address-label-option ${formData.label === label ? "active" : ""}`}
                    onClick={() => setFormData((previous) => ({ ...previous, label }))}
                  >
                    {getAddressIcon(label)}
                    {label}
                  </button>
                ))}
              </div>

              <div className="address-form-grid">
                <label>
                  Full name *
                  <input name="recipient_name" value={formData.recipient_name} onChange={handleChange} minLength={2} maxLength={100} required />
                </label>

                <label>
                  Mobile number *
                  <input name="phone" type="tel" value={formData.phone} onChange={handleChange} minLength={7} maxLength={20} required />
                </label>

                <label>
                  House / Flat / Building *
                  <input name="house_building" value={formData.house_building} onChange={handleChange} minLength={2} maxLength={150} required />
                </label>

                <label>
                  Street / Road *
                  <input name="street" value={formData.street} onChange={handleChange} minLength={2} maxLength={150} required />
                </label>

                <label>
                  Area / Locality *
                  <input name="locality" value={formData.locality} onChange={handleChange} minLength={2} maxLength={150} required />
                </label>

                <label>
                  Landmark <span className="address-optional">OPTIONAL</span>
                  <input name="landmark" value={formData.landmark} onChange={handleChange} maxLength={150} />
                </label>

                <label>
                  City *
                  <input name="city" value={formData.city} onChange={handleChange} minLength={2} maxLength={100} required />
                </label>

                <label>
                  State *
                  <input name="state" value={formData.state} onChange={handleChange} minLength={2} maxLength={100} required />
                </label>

                <label>
                  PIN code *
                  <input name="postal_code" value={formData.postal_code} onChange={handleChange} minLength={3} maxLength={12} required />
                </label>

                <label className="address-notes-field">
                  Delivery instructions <span className="address-optional">OPTIONAL</span>
                  <textarea name="delivery_notes" value={formData.delivery_notes} onChange={handleChange} maxLength={500} rows={3} placeholder="Any helpful directions for delivery..." />
                </label>
              </div>

              <label className="address-default-checkbox">
                <input type="checkbox" name="is_default" checked={formData.is_default} onChange={handleChange} />
                <span>Make this my default delivery address</span>
              </label>

              <div className="address-form-actions">
                <button type="button" className="address-cancel-button" onClick={() => setShowForm(false)}>
                  Cancel
                </button>
                <button type="submit" className="address-save-button" disabled={saving}>
                  {saving ? "Saving..." : editingId !== null ? "Save Changes" : "Save Address"}
                </button>
              </div>
            </form>
          </section>
        ) : (
          <section className="address-list">
            {addresses.length === 0 ? (
              <div className="address-empty">
                <MapPin size={35} />
                <h2>No saved addresses yet</h2>
                <p>Add your first delivery address to make checkout easier.</p>
                <button className="address-add-button" onClick={openNewAddress}>
                  <Plus size={17} />
                  Add Your First Address
                </button>
              </div>
            ) : (
              addresses.map((address) => (
                <article className="address-card" key={address.id}>
                  <div className="address-card-top">
                    <div className="address-card-label">
                      {getAddressIcon(address.label)}
                      <strong>{address.label}</strong>
                      {address.is_default && (
                        <span className="address-default-badge">
                          <Star size={12} fill="currentColor" />
                          DEFAULT
                        </span>
                      )}
                    </div>

                    <div className="address-card-actions">
                      <button onClick={() => openEditAddress(address)} aria-label="Edit address" title="Edit">
                        <Pencil size={16} />
                      </button>
                      <button onClick={() => handleDelete(address)} disabled={actionId === address.id} aria-label="Delete address" title="Delete">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>

                  <h3>{address.recipient_name}</h3>
                  <p className="address-card-phone">{address.phone}</p>
                  <p className="address-card-lines">
                    {[
                      address.house_building,
                      address.street,
                      address.locality,
                      address.landmark ? `Near ${address.landmark}` : "",
                      address.city,
                      address.state,
                      address.postal_code,
                    ].filter(Boolean).join(", ") || address.address_line}
                  </p>

                  {!address.is_default && (
                    <button
                      className="address-make-default"
                      onClick={() => handleSetDefault(address.id)}
                      disabled={actionId === address.id}
                    >
                      {actionId === address.id ? "Updating..." : "Set as default"}
                    </button>
                  )}
                </article>
              ))
            )}
          </section>
        )}
      </div>
    </main>
  );
}

