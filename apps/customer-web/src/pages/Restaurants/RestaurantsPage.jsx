import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronDown, Search, X, SlidersHorizontal, Store } from "lucide-react";
import "./RestaurantsPage.css";
import useNearbyRestaurants from "../../hooks/useNearbyRestaurants";
import RestaurantItem from "../../components/RestaurantItem/RestaurantItem";
import RoundedSelect from "../../components/RoundedSelect/RoundedSelect";
import Reveal from "../../components/Reveal/Reveal";
import { EmptyState } from "@food-delivery/web-ui/components/StateBlock";
import { NEARBY_RADIUS_KM } from "../../lib/distance";

const getSearchParam = (params) =>
  params.get("q") ?? params.get("search") ?? "";

const ratingOptions = [
  { value: "", label: "Táº¥t cáº£" },
  { value: "4.5", label: "Tá»« 4,5 sao" },
  { value: "4", label: "Tá»« 4 sao" },
  { value: "3", label: "Tá»« 3 sao" },
];

const deliveryFeeOptions = [
  { value: "", label: "Táº¥t cáº£" },
  { value: "20000", label: "Tá»‘i Ä‘a 20.000 â‚«" },
  { value: "40000", label: "Tá»‘i Ä‘a 40.000 â‚«" },
  { value: "60000", label: "Tá»‘i Ä‘a 60.000 â‚«" },
];

const etaOptions = [
  { value: "", label: "Táº¥t cáº£" },
  { value: "15", label: "Tá»‘i Ä‘a 15 phÃºt" },
  { value: "25", label: "Tá»‘i Ä‘a 25 phÃºt" },
  { value: "35", label: "Tá»‘i Ä‘a 35 phÃºt" },
];

/**
 * Browse restaurants that deliver here â€” the step between the home page and a
 * restaurant's own menu. Search and cuisine chips both narrow the same list,
 * which is already sorted nearest-first.
 */
const RestaurantsPage = () => {
  const { restaurants, categories, customer } = useNearbyRestaurants();
  const [searchParams, setSearchParams] = useSearchParams();
  // `search` was used by an earlier version of the home hero. Accept it for
  // shared and bookmarked links, then write all new changes using `q`.
  const [category, setCategory] = useState(
    searchParams.get("category") || "All"
  );
  const [search, setSearch] = useState(() => getSearchParam(searchParams));
  const [filtersOpen, setFiltersOpen] = useState(() =>
    Boolean(
      searchParams.get("minRating") ||
        searchParams.get("maxDeliveryFee") ||
        searchParams.get("maxEta")
    )
  );
  const minimumRating = searchParams.get("minRating") || "";
  const maximumDeliveryFee = searchParams.get("maxDeliveryFee") || "";
  const maximumEta = searchParams.get("maxEta") || "";

  // Keep state in step with the URL (arriving from the home hero or strip,
  // and the back button).
  useEffect(() => {
    setSearch(getSearchParam(searchParams));
    setCategory(searchParams.get("category") || "All");
  }, [searchParams]);

  const writeParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    // Normalise legacy URLs the moment the user updates the filter.
    if (key === "q") next.delete("search");
    if (value && value !== "All") next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const handleSearchChange = (value) => {
    setSearch(value);
    writeParam("q", value.trim());
  };

  const handleCategoryChange = (value) => {
    setCategory(value);
    writeParam("category", value);
  };

  const clearFilters = () => {
    setSearch("");
    setCategory("All");
    setSearchParams({}, { replace: true });
  };

  const query = search.trim().toLowerCase();
  const visible = restaurants.filter((r) => {
    const matchesCategory =
      category === "All" || r.categories.includes(category);
    const matchesQuery =
      !query ||
      r.name?.toLowerCase().includes(query) ||
      r.branchName?.toLowerCase().includes(query) ||
      r.address?.toLowerCase().includes(query) ||
      r.categories.some((c) => c.toLowerCase().includes(query));
    const matchesRating =
      !minimumRating ||
      (typeof r.rating === "number" && r.rating >= Number(minimumRating));
    const matchesDeliveryFee =
      !maximumDeliveryFee ||
      (typeof r.estimatedDeliveryFee === "number" &&
        r.estimatedDeliveryFee <= Number(maximumDeliveryFee));
    const matchesEta =
      !maximumEta ||
      (typeof r.etaMin === "number" && r.etaMin <= Number(maximumEta));
    return (
      matchesCategory &&
      matchesQuery &&
      matchesRating &&
      matchesDeliveryFee &&
      matchesEta
    );
  });
  const hasFilters = Boolean(
    query ||
      category !== "All" ||
      minimumRating ||
      maximumDeliveryFee ||
      maximumEta
  );
  const activeAdvancedFilterCount = [
    minimumRating,
    maximumDeliveryFee,
    maximumEta,
  ].filter(Boolean).length;

  return (
    <div className="restaurants-page">
      <header className="restaurants-head">
        <h1 className="restaurants-title">
          {customer ? "Restaurants near you" : "Restaurants"}
        </h1>
        <p className="restaurants-sub">
          {customer
            ? `Delivering to your address, nearest first`
            : "Popular places delivering right now"}
        </p>
      </header>

      <div className="restaurants-search-wrap">
        <div className="restaurants-search">
          <Search className="restaurants-search-icon" size={20} />
          <input
            type="text"
            className="restaurants-search-input"
            placeholder="Search restaurants or cuisinesâ€¦"
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            aria-label="Search restaurants"
          />
          {search && (
            <button
              type="button"
              className="restaurants-search-clear"
              onClick={() => handleSearchChange("")}
              aria-label="Clear search"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      <div className="restaurants-catalog">
        <div className="restaurants-catalog-toolbar">
          {categories.length > 0 && (
            <div className="catalog-list" aria-label="Danh má»¥c nhÃ  hÃ ng">
              {["All", ...categories].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`catalog-item ${category === cat ? "active" : ""}`}
                  onClick={() => handleCategoryChange(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            id="restaurant-filters-toggle"
            className={`restaurants-filter-toggle ${filtersOpen ? "is-open" : ""}`}
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
            aria-controls="restaurant-filters-panel"
          >
            <SlidersHorizontal size={17} aria-hidden="true" />
            <span>Bá»™ lá»c</span>
            {activeAdvancedFilterCount > 0 && (
              <span className="restaurants-filter-count" aria-label={`${activeAdvancedFilterCount} bá»™ lá»c Ä‘ang Ã¡p dá»¥ng`}>
                {activeAdvancedFilterCount}
              </span>
            )}
            <ChevronDown className="restaurants-filter-chevron" size={17} aria-hidden="true" />
          </button>
        </div>

        {filtersOpen && (
          <section
            id="restaurant-filters-panel"
            className="restaurants-filters"
            aria-labelledby="restaurant-filters-toggle"
          >
            <div className="restaurants-filter-fields">
              <div className="restaurants-filter-field">
                <label htmlFor="minimum-rating">ÄÃ¡nh giÃ¡</label>
                <RoundedSelect
                  id="minimum-rating"
                  value={minimumRating}
                  options={ratingOptions}
                  onChange={(value) => writeParam("minRating", value)}
                  ariaLabel="Lá»c theo Ä‘Ã¡nh giÃ¡ tá»‘i thiá»ƒu"
                />
              </div>
              <div className="restaurants-filter-field">
                <label htmlFor="maximum-delivery-fee">PhÃ­ giao hÃ ng Æ°á»›c tÃ­nh</label>
                <RoundedSelect
                  id="maximum-delivery-fee"
                  value={maximumDeliveryFee}
                  options={deliveryFeeOptions}
                  onChange={(value) => writeParam("maxDeliveryFee", value)}
                  ariaLabel="Lá»c theo phÃ­ giao hÃ ng tá»‘i Ä‘a"
                />
              </div>
              <div className="restaurants-filter-field">
                <label htmlFor="maximum-eta">Thá»i gian giao Æ°á»›c tÃ­nh</label>
                <RoundedSelect
                  id="maximum-eta"
                  value={maximumEta}
                  options={etaOptions}
                  onChange={(value) => writeParam("maxEta", value)}
                  ariaLabel="Lá»c theo thá»i gian giao tá»‘i Ä‘a"
                />
              </div>
            </div>
            {hasFilters && (
              <button type="button" className="restaurants-filter-clear" onClick={clearFilters}>
                XÃ³a bá»™ lá»c
              </button>
            )}
          </section>
        )}
      </div>

      <div className="restaurants-grid">
        {visible.map((item, index) => (
          <Reveal key={item._id} delay={Math.min(index, 7) * 70}>
            <RestaurantItem
              id={item._id}
              name={item.name}
              branchName={item.branchName}
              isMultiBranch={item.isMultiBranch}
              address={item.address}
              phone={item.phone}
              image={item.image}
              distanceKm={item.distanceKm}
              etaMin={item.etaMin}
              rating={item.rating}
            />
          </Reveal>
        ))}
      </div>

      {visible.length === 0 && (
        <EmptyState
          icon={Store}
          title={hasFilters ? "No matches" : "Nothing nearby"}
          description={
            hasFilters
              ? "No restaurant here matches those filters. Try widening your search."
              : customer
              ? `No restaurants deliver within ${NEARBY_RADIUS_KM} km of your address yet.`
              : "No restaurants are delivering right now. Please check back soon."
          }
          actionLabel={hasFilters ? "Clear filters" : undefined}
          onAction={hasFilters ? clearFilters : undefined}
        />
      )}
    </div>
  );
};

export default RestaurantsPage;
