
import { useState } from "react";
import { Star, ShoppingBag, Check } from "lucide-react";

export default function ProductCard({ product, onAddToCart }) {
  const [added, setAdded] = useState(false);

  const price = Number(product.source_price);

  function handleAdd() {
    onAddToCart(product);
    setAdded(true);

    setTimeout(() => {
      setAdded(false);
    }, 1600);
  }

  return (
    <article className="product-card">
      <div className="product-image-wrapper">
        <img
          src={product.image_url}
          alt={product.product_name}
          className="product-image"
          loading="lazy"
          onError={(event) => {
            event.currentTarget.style.display = "none";
          }}
        />

        {product.source_rating != null && (
          <span className="product-rating">
            <Star size={13} fill="currentColor" />
            {Number(product.source_rating).toFixed(1)}
          </span>
        )}
      </div>

      <div className="product-details">
        <p className="product-provider">{product.provider_name}</p>
        <h3>{product.product_name}</h3>

        <div className="product-card-bottom">
          <span className="product-price">
            {Number.isFinite(price)
              ? price.toFixed(2)
              : "Price unavailable"}
          </span>

          <button
            className={`product-action ${added ? "product-added" : ""}`}
            onClick={handleAdd}
            aria-label={`Add ${product.product_name} to cart`}
          >
            {added ? (
              <>
                <Check size={16} />
                <span>Added</span>
              </>
            ) : (
              <>
                <ShoppingBag size={16} />
                <span>Add</span>
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
