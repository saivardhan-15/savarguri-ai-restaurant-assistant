
export default function CategoryList({
  categories,
  selectedCategory,
  onSelect,
}) {
  return (
    <div className="category-list">
      <button
        className={`category-button ${selectedCategory === "" ? "active" : ""}`}
        onClick={() => onSelect("")}
      >
        All Dishes
      </button>

      {categories.map((category) => (
        <button
          key={category.category_key}
          className={`category-button ${
            selectedCategory === category.category_key ? "active" : ""
          }`}
          onClick={() => onSelect(category.category_key)}
        >
          {category.category_name}
        </button>
      ))}
    </div>
  );
}
