import { useEffect, useState } from "react";
import { formatNumber } from "../utils";

const TABS = [
  { id: "user_id", label: "Users" },
  { id: "project_id", label: "Projects" },
  { id: "api_key_id", label: "API Keys" },
];

export default function AttributionPanel({ start, end, bucketWidth }) {
  const [activeTab, setActiveTab] = useState("user_id");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          start,
          end,
          bucketWidth,
          groupBy: activeTab,
        });
        const response = await fetch(`/api/attribution?${params}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Failed to load attribution");
        if (!cancelled) setItems(data.items || []);
      } catch (err) {
        if (!cancelled) {
          setItems([]);
          setError(err.message);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [start, end, bucketWidth, activeTab]);

  return (
    <div className="attribution-panel">
      <div className="attribution-tabs">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={activeTab === tab.id ? "active" : ""}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="attribution-list">
        {loading && <p className="muted">Loading...</p>}
        {error && <p className="error-text">{error}</p>}
        {!loading && !error && items.length === 0 && (
          <p className="muted">No usage in this period</p>
        )}
        {!loading &&
          !error &&
          items.map((item) => (
            <div key={item.id} className="attribution-row">
              <span className="attribution-id" title={item.id}>
                {item.id}
              </span>
              <span className="attribution-count">{formatNumber(item.requests)}</span>
            </div>
          ))}
      </div>
    </div>
  );
}
