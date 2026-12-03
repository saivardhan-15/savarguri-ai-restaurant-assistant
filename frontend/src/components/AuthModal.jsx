
import { useState } from "react";
import {
  X,
  UserRound,
  Mail,
  Lock,
  Phone,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";

import {
  loginCustomer,
  registerCustomer,
} from "../services/api";

export default function AuthModal({ onClose, onAuthenticated }) {
  const [isRegister, setIsRegister] = useState(false);

  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
  });

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));

    setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      let response;

      if (isRegister) {
        response = await registerCustomer({
          full_name: formData.full_name.trim(),
          email: formData.email.trim(),
          password: formData.password,
          phone: formData.phone.trim() || null,
        });
      } else {
        response = await loginCustomer({
          email: formData.email.trim(),
          password: formData.password,
        });
      }

      onAuthenticated(response.customer);
      onClose();
    } catch (err) {
      setError(
        err.message || "Authentication failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  function switchMode() {
    setIsRegister((previous) => !previous);
    setError("");

    setFormData({
      full_name: "",
      email: "",
      phone: "",
      password: "",
    });
  }

  return (
    <div
      className="auth-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) {
          onClose();
        }
      }}
    >
      <div
        className={`auth-modal ${isRegister ? "auth-register-mode" : "auth-login-mode"}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
      >
        <button
          type="button"
          className="auth-close-button"
          onClick={onClose}
          aria-label="Close authentication"
          disabled={loading}
        >
          <X size={20} />
        </button>

        <div className="auth-brand">
          <span className="auth-brand-name">SAVARGURI</span>
          <span className="auth-brand-line" />
          <span className="auth-brand-caption">
            AN ELEVATED DINING EXPERIENCE
          </span>
        </div>

        <div className="auth-heading">
          <p className="auth-eyebrow">
            {isRegister ? "BECOME A MEMBER" : "MEMBER ACCESS"}
          </p>

          <h2 id="auth-title">
            {isRegister ? (
              <>
                Create Your
                <br />
                <span>Account</span>
              </>
            ) : (
              <>
                Welcome
                <br />
                <span>Back</span>
              </>
            )}
          </h2>

          <p className="auth-description">
            {isRegister
              ? "Create your account for a more personal dining experience."
              : "Sign in to explore your account and keep track of your orders."}
          </p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {isRegister && (
            <div className="auth-field">
              <label htmlFor="auth-full-name">Full Name</label>

              <div className="auth-input-wrapper">
                <UserRound size={17} />

                <input
                  id="auth-full-name"
                  type="text"
                  name="full_name"
                  placeholder="Enter your full name"
                  value={formData.full_name}
                  onChange={handleChange}
                  minLength={2}
                  autoComplete="name"
                  required
                />
              </div>
            </div>
          )}

          <div className="auth-field">
            <label htmlFor="auth-email">Email Address</label>

            <div className="auth-input-wrapper">
              <Mail size={17} />

              <input
                id="auth-email"
                type="email"
                name="email"
                placeholder="Enter your email address"
                value={formData.email}
                onChange={handleChange}
                autoComplete="email"
                required
              />
            </div>
          </div>

          {isRegister && (
            <div className="auth-field">
              <label htmlFor="auth-phone">
                Phone Number
                <span className="auth-optional">OPTIONAL</span>
              </label>

              <div className="auth-input-wrapper">
                <Phone size={17} />

                <input
                  id="auth-phone"
                  type="tel"
                  name="phone"
                  placeholder="Enter your phone number"
                  value={formData.phone}
                  onChange={handleChange}
                  autoComplete="tel"
                />
              </div>
            </div>
          )}

          <div className="auth-field">
            <label htmlFor="auth-password">Password</label>

            <div className="auth-input-wrapper">
              <Lock size={17} />

              <input
                id="auth-password"
                type="password"
                name="password"
                placeholder="Enter your password"
                value={formData.password}
                onChange={handleChange}
                autoComplete={
                  isRegister ? "new-password" : "current-password"
                }
                minLength={isRegister ? 8 : undefined}
                required
              />
            </div>
          </div>

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="auth-submit-button"
            disabled={loading}
          >
            <span>
              {loading
                ? "PLEASE WAIT..."
                : isRegister
                  ? "CREATE MY ACCOUNT"
                  : "SIGN IN TO MY ACCOUNT"}
            </span>

            {!loading && <ArrowRight size={17} />}
          </button>
        </form>

        <div className="auth-switch">
          <span>
            {isRegister
              ? "Already have an account?"
              : "New to SAVARGURI?"}
          </span>

          <button
            type="button"
            onClick={switchMode}
            disabled={loading}
          >
            {isRegister ? "Sign In" : "Create Account"}
            <ArrowRight size={14} />
          </button>
        </div>

        <div className="auth-security">
          <ShieldCheck size={14} />
          <span>Your account details are securely protected.</span>
        </div>
      </div>
    </div>
  );
}
