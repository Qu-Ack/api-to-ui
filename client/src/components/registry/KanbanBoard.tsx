export interface KanbanCard {
  title: string;
  subtitle?: string;
  tags?: string[];
}

export interface KanbanColumn {
  name: string;
  cards: KanbanCard[];
}

export interface KanbanBoardProps {
  title?: string;
  columns: KanbanColumn[];
}

const COLUMN_COLORS = [
  { header: "#dbeafe", accent: "#2563eb" }, // blue
  { header: "#dcfce7", accent: "#16a34a" }, // green
  { header: "#fef9c3", accent: "#ca8a04" }, // yellow
  { header: "#fee2e2", accent: "#dc2626" }, // red
  { header: "#ede9fe", accent: "#7c3aed" }, // purple
  { header: "#ffedd5", accent: "#ea580c" }, // orange
];

export function KanbanBoard({ title, columns }: KanbanBoardProps) {
  if (columns.length === 0) {
    return (
      <div style={styles.card}>
        {title && <div style={styles.boardTitle}>{title}</div>}
        <div style={styles.empty}>No columns to display</div>
      </div>
    );
  }

  return (
    <div style={styles.card}>
      {title && <div style={styles.boardTitle}>{title}</div>}
      <div
        style={{
          ...styles.board,
          gridTemplateColumns: `repeat(${Math.min(columns.length, 4)}, minmax(200px, 1fr))`,
        }}
      >
        {columns.map((col, ci) => {
          const color = COLUMN_COLORS[ci % COLUMN_COLORS.length];
          return (
            <div key={col.name} style={styles.column}>
              <div
                style={{
                  ...styles.columnHeader,
                  background: color.header,
                  borderBottom: `2px solid ${color.accent}`,
                }}
              >
                <span style={{ ...styles.columnName, color: color.accent }}>{col.name}</span>
                <span
                  style={{
                    ...styles.columnCount,
                    background: color.accent,
                  }}
                >
                  {col.cards.length}
                </span>
              </div>
              <div style={styles.cardList}>
                {col.cards.length === 0 ? (
                  <div style={styles.emptyColumn}>Empty</div>
                ) : (
                  col.cards.map((card, ki) => (
                    <div key={ki} style={styles.kanbanCard}>
                      <div style={styles.cardTitle}>{card.title}</div>
                      {card.subtitle && (
                        <div style={styles.cardSubtitle}>{card.subtitle}</div>
                      )}
                      {card.tags && card.tags.length > 0 && (
                        <div style={styles.tagRow}>
                          {card.tags.map((tag, ti) => (
                            <span key={ti} style={styles.tag}>
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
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
    overflowX: "auto",
  },
  boardTitle: {
    fontSize: 14,
    fontWeight: 600,
    color: "#1e293b",
    marginBottom: 16,
  },
  board: {
    display: "grid",
    gap: 12,
    minWidth: 0,
  },
  column: {
    background: "#f8fafc",
    borderRadius: 10,
    border: "1px solid #e2e8f0",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
  },
  columnHeader: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "10px 14px",
  },
  columnName: {
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
  },
  columnCount: {
    fontSize: 11,
    fontWeight: 700,
    color: "#fff",
    borderRadius: 10,
    padding: "1px 7px",
    minWidth: 20,
    textAlign: "center",
  },
  cardList: {
    padding: "10px 10px 12px",
    display: "flex",
    flexDirection: "column",
    gap: 8,
    flex: 1,
  },
  kanbanCard: {
    background: "#fff",
    border: "1px solid #e2e8f0",
    borderRadius: 8,
    padding: "10px 12px",
    boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
  },
  cardTitle: {
    fontSize: 13,
    fontWeight: 500,
    color: "#1e293b",
    lineHeight: 1.4,
  },
  cardSubtitle: {
    fontSize: 11,
    color: "#94a3b8",
    marginTop: 4,
  },
  tagRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: 4,
    marginTop: 8,
  },
  tag: {
    fontSize: 10,
    fontWeight: 600,
    padding: "2px 7px",
    borderRadius: 10,
    background: "#f1f5f9",
    color: "#64748b",
    letterSpacing: "0.02em",
  },
  empty: {
    textAlign: "center",
    color: "#94a3b8",
    fontSize: 13,
    padding: "40px 0",
  },
  emptyColumn: {
    textAlign: "center",
    color: "#cbd5e1",
    fontSize: 12,
    padding: "16px 0",
    fontStyle: "italic",
  },
};
