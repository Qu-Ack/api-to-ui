export interface TimelineProps {
  title?: string;
  events: {
    time: string;
    title: string;
    description?: string;
    tag?: string;
  }[];
}

const TAG_COLORS: Record<string, { bg: string; text: string }> = {
  default: { bg: "#eff6ff", text: "#2563eb" },
};

function tagStyle(tag: string): React.CSSProperties {
  const lower = tag.toLowerCase();
  if (lower.includes("error") || lower.includes("fail") || lower.includes("cancel")) {
    return { background: "#fef2f2", color: "#dc2626" };
  }
  if (lower.includes("success") || lower.includes("deliver") || lower.includes("complet")) {
    return { background: "#f0fdf4", color: "#16a34a" };
  }
  if (lower.includes("pending") || lower.includes("wait")) {
    return { background: "#fefce8", color: "#ca8a04" };
  }
  return { background: TAG_COLORS.default.bg, color: TAG_COLORS.default.text };
}

export function Timeline({ title, events }: TimelineProps) {
  if (events.length === 0) {
    return (
      <div style={styles.card}>
        {title && <div style={styles.cardTitle}>{title}</div>}
        <div style={styles.empty}>No events to display</div>
      </div>
    );
  }

  return (
    <div style={styles.card}>
      {title && <div style={styles.cardTitle}>{title}</div>}
      <div style={styles.list}>
        {events.map((event, i) => (
          <div key={i} style={styles.item}>
            <div style={styles.dotCol}>
              <div style={styles.dot} />
              {i < events.length - 1 && <div style={styles.line} />}
            </div>
            <div style={styles.content}>
              <div style={styles.header}>
                <span style={styles.eventTitle}>{event.title}</span>
                {event.tag && (
                  <span style={{ ...styles.tag, ...tagStyle(event.tag) }}>
                    {event.tag}
                  </span>
                )}
              </div>
              {event.description && (
                <div style={styles.description}>{event.description}</div>
              )}
              <div style={styles.time}>{event.time}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  card: {
    background: "#fff",
    border: "1px solid #e2e8f0",
    borderRadius: 12,
    padding: "16px 20px",
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: 600,
    color: "#1e293b",
    marginBottom: 16,
  },
  list: {
    display: "flex",
    flexDirection: "column",
  },
  item: {
    display: "flex",
    gap: 12,
    minHeight: 40,
  },
  dotCol: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    width: 16,
    flexShrink: 0,
    paddingTop: 3,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: "50%",
    background: "#2563eb",
    flexShrink: 0,
  },
  line: {
    width: 2,
    flex: 1,
    background: "#e2e8f0",
    marginTop: 4,
    minHeight: 16,
  },
  content: {
    paddingBottom: 16,
    flex: 1,
    minWidth: 0,
  },
  header: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  eventTitle: {
    fontSize: 13,
    fontWeight: 600,
    color: "#1e293b",
  },
  tag: {
    fontSize: 11,
    fontWeight: 600,
    padding: "2px 7px",
    borderRadius: 20,
  },
  description: {
    fontSize: 12,
    color: "#64748b",
    marginTop: 2,
    lineHeight: 1.5,
  },
  time: {
    fontSize: 11,
    color: "#94a3b8",
    marginTop: 4,
  },
  empty: { textAlign: "center", color: "#94a3b8", fontSize: 13, padding: "40px 0" },
};
