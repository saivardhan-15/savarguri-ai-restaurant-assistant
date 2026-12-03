
import { ArrowDown, ArrowUpRight } from "lucide-react";

export default function Hero() {
  return (
    <section className="hero" id="home">
      <div className="hero-glow" />

      <div className="hero-content">
        <p className="eyebrow">
          <span /> WELCOME TO SAVARGURI
        </p>

        <h1>
          An Elevated
          <br />
          <span>Dining Experience.</span>
        </h1>

        <p className="hero-description">
          Discover exceptional flavours, thoughtfully selected dishes,
          and a dining experience designed for those who appreciate
          the finer things.
        </p>

        <div className="hero-actions">
          <a href="#menu" className="primary-button">
            Explore Our Menu <ArrowUpRight size={18} />
          </a>
          <a href="#about" className="secondary-button">
            Discover More
          </a>
        </div>

        <div className="hero-bottom">
          <span>CURATED TASTE. TIMELESS EXPERIENCE.</span>
          <a href="#menu">
            SCROLL TO EXPLORE <ArrowDown size={14} />
          </a>
        </div>
      </div>

      <div className="hero-side-label">EST. 2026 · SAVARGURI</div>
    </section>
  );
}
