interface ConfirmationBannerProps {
  type: "success" | "error" | "info";
  message: string;
  details?: string;
}

const ICONS = { success: "✓", error: "✕", info: "ℹ" };

const COLORS: Record<string, { bg: string; border: string; icon: string; text: string }> = {
  success: { bg: "#f0fdf4", border: "#bbf7d0", icon: "#16a34a", text: "#15803d" },
  error:   { bg: "#fef2f2", border: "#fecaca", icon: "#dc2626", text: "#b91c1c" },
  info:    { bg: "#eff6ff", border: "#bfdbfe", icon: "#2563eb", text: "#1d4ed8" },
};

export function ConfirmationBanner({ type, message, details }: ConfirmationBannerProps) {
  const c = COLORS[type];
  return (
    <div style={{ ...styles.banner, background: c.bg, border: `1px solid ${c.border}` }}>
      <span style={{ ...styles.icon, color: c.icon }}>{ICONS[type]}</span>
      <div>
        <p style={{ ...styles.message, color: c.text }}>{message}</p>
        {details && <p style={styles.details}>{details}</p>}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  banner: { display: "flex", alignItems: "flex-start", gap: 10, padding: "12px 16px", borderRadius: 8 },
  icon: { fontSize: 16, fontWeight: 700, lineHeight: 1.4, flexShrink: 0 },
  message: { margin: 0, fontSize: 14, fontWeight: 500 },
  details: { margin: "4px 0 0", fontSize: 12, color: "#64748b" },
};
