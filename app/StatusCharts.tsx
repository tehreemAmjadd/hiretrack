/* Status charts — Day 2.
   Pure CSS/SVG, no chart library. Shows applications per status as a donut
   plus horizontal bars. All six statuses are always shown, even at zero. */

export type StatusName =
  | "Wishlist"
  | "Applied"
  | "Screening"
  | "Interview"
  | "Offer"
  | "Rejected";

export interface StatusCount {
  status: StatusName;
  count: number;
}

/* Solid colours matching the status badge text colours in globals.css. */
export const STATUS_COLORS: Record<StatusName, string> = {
  Wishlist: "#475569",
  Applied: "#4338ca",
  Screening: "#0369a1",
  Interview: "#d97706",
  Offer: "#15803d",
  Rejected: "#be123c",
};

const DONUT_RADIUS = 70;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

export default function StatusCharts({
  data,
  total,
}: {
  data: StatusCount[];
  total: number;
}) {
  const max = Math.max(1, ...data.map((d) => d.count));

  /* Donut segments: each status gets a slice of the ring proportional to
     its share. Zero-count statuses get no slice but still appear in the
     bar list and legend. Offsets are computed purely from the earlier
     slices — no variable is reassigned during render. */
  const visible = data.filter((d) => d.count > 0 && total > 0);
  const segments = visible.map((d, i) => {
    const length = (d.count / total) * DONUT_CIRCUMFERENCE;
    const offset = visible
      .slice(0, i)
      .reduce((sum, v) => sum + (v.count / total) * DONUT_CIRCUMFERENCE, 0);
    return {
      status: d.status,
      length,
      offset,
      color: STATUS_COLORS[d.status],
    };
  });

  const summary = data.map((d) => `${d.status}: ${d.count}`).join(", ");

  return (
    <section className="charts" aria-label="Applications by status">
      <div className="charts-head">
        <h2>Applications by status</h2>
        <p>
          {total === 0
            ? "Add an application and the chart fills in."
            : `${total} application${total === 1 ? "" : "s"} across ${data.filter((d) => d.count > 0).length} stage${data.filter((d) => d.count > 0).length === 1 ? "" : "s"}`}
        </p>
      </div>

      <div className="charts-body">
        {/* ---------- donut ---------- */}
        <div className="chart-donut">
          <svg
            viewBox="0 0 200 200"
            role="img"
            aria-label={`Applications per status — ${summary}`}
          >
            <circle
              cx="100"
              cy="100"
              r={DONUT_RADIUS}
              fill="none"
              stroke="rgba(30, 27, 58, 0.08)"
              strokeWidth="26"
            />
            <g transform="rotate(-90 100 100)">
              {segments.map((s) => (
                <circle
                  key={s.status}
                  cx="100"
                  cy="100"
                  r={DONUT_RADIUS}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="26"
                  strokeDasharray={`${s.length} ${DONUT_CIRCUMFERENCE - s.length}`}
                  strokeDashoffset={-s.offset}
                />
              ))}
            </g>
            <text
              x="100"
              y="96"
              textAnchor="middle"
              className="donut-total"
            >
              {total}
            </text>
            <text
              x="100"
              y="120"
              textAnchor="middle"
              className="donut-label"
            >
              total
            </text>
          </svg>
        </div>

        {/* ---------- bars ---------- */}
        <ul className="chart-bars">
          {data.map((d) => (
            <li key={d.status} className="chart-bar-row">
              <span className="chart-bar-label">
                <span
                  className="chart-bar-dot"
                  style={{ backgroundColor: STATUS_COLORS[d.status] }}
                  aria-hidden="true"
                />
                {d.status}
              </span>
              <span
                className="chart-bar-track"
                role="img"
                aria-label={`${d.status}: ${d.count}`}
              >
                <span
                  className="chart-bar-fill"
                  style={{
                    width: `${(d.count / max) * 100}%`,
                    backgroundColor: STATUS_COLORS[d.status],
                  }}
                />
              </span>
              <span className="chart-bar-count">{d.count}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
