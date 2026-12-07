
import { useState } from "react";
import {
  Menu,
  X,
  ShoppingBag,
  Search,
  UserRound,
  LogOut,
  MapPin,
  ClipboardList,
} from "lucide-react";

export default function Navbar({
  cartCount = 0,
  onCartClick,
  customer,
  onAccountClick,
  onLogout,
  onAddressesClick,
  onOrdersClick,
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  function handleAccountClick() {
    setMenuOpen(false);

    if (onAccountClick) {
      onAccountClick();
    }
  }

  function handleLogout() {
    setMenuOpen(false);

    if (onLogout) {
      onLogout();
    }
  }

  return (
    <header className="navbar">
      <a
        href="#home"
        className="brand"
        onClick={() => setMenuOpen(false)}
      >
        <span className="brand-name">SAVARGURI</span>
        <span className="brand-caption">AN ELEVATED DINING EXPERIENCE</span>
      </a>

      <nav className={`nav-links ${menuOpen ? "nav-open" : ""}`}>
        <a href="#home" onClick={() => setMenuOpen(false)}>
          Home
        </a>

        <a href="#menu" onClick={() => setMenuOpen(false)}>
          Our Menu
        </a>

        <a href="#about" onClick={() => setMenuOpen(false)}>
          Our Story
        </a>

        <a href="#contact" onClick={() => setMenuOpen(false)}>
          Contact
        </a>
      </nav>

      <div className="nav-actions">
        <button
          className="icon-button"
          onClick={() => {
            setMenuOpen(false);
            document.getElementById("menu")?.scrollIntoView({
              behavior: "smooth",
            });
          }}
          aria-label="Search menu"
        >
          <Search size={19} />
        </button>

        <button
          className="cart-nav-button"
          onClick={onCartClick}
          aria-label={`Shopping cart with ${cartCount} items`}
        >
          <ShoppingBag size={19} />
          <span className="cart-count">{cartCount}</span>
        </button>

        {customer ? (
          <div className="account-actions">
            <button
              className="address-nav-button"
              onClick={() => {
                setMenuOpen(false);
                onOrdersClick?.();
              }}
              aria-label="View my orders"
              title="My Orders"
            >
              <ClipboardList size={17} />
              <span>My Orders</span>
            </button>

            <button
              className="address-nav-button"
              onClick={() => {
                setMenuOpen(false);
                onAddressesClick?.();
              }}
              aria-label="Manage saved addresses"
              title="Saved addresses"
            >
              <MapPin size={17} />
              <span>Addresses</span>
            </button>

            <div className="account-welcome">
              <UserRound size={17} />
              <span>
                {customer.full_name?.split(" ")[0] || "Account"}
              </span>
            </div>

            <button
              className="logout-button"
              onClick={handleLogout}
              aria-label="Log out"
              title="Log out"
            >
              <LogOut size={17} />
            </button>
          </div>
        ) : (
          <button
            className="account-button"
            onClick={handleAccountClick}
          >
            <UserRound size={17} />
            <span>Login</span>
          </button>
        )}

        <button
          className="mobile-menu-button"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
        >
          {menuOpen ? <X size={23} /> : <Menu size={23} />}
        </button>
      </div>
    </header>
  );
}


