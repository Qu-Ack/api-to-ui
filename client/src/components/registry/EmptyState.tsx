interface EmptyStateProps {
  message: string;
  hint?: string;
}

export function EmptyState({ message, hint }: EmptyStateProps) {
  return (
    <div style={styles.wrapper}>
      <div style={styles.icon}>○</div>
      <p style={styles.message}>{message}</p>
      {hint && <p style={styles.hint}>{hint}</p>}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: {
    display: "flex", flexDirection: "column", alignItems: "center",
    padding: "40px 24px", color: "#94a3b8",
  },
  icon: { fontSize: 32, marginBottom: 12, opacity: 0.5 },
  message: { margin: 0, fontSize: 14, fontWeight: 500, color: "#64748b", textAlign: "center" },
  hint: { margin: "8px 0 0", fontSize: 12, color: "#94a3b8", textAlign: "center" },
};
