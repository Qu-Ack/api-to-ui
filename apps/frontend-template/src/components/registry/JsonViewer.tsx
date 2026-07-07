import { useState } from "react";

export interface JsonViewerProps {
  title?: string;
  data: unknown;
}

function JsonNode({ value, depth = 0 }: { value: unknown; depth?: number }) {
  const [collapsed, setCollapsed] = useState(depth > 1);

  if (value === null) return <span className="text-slate-400">null</span>;
  if (typeof value === "boolean") return <span className="text-orange-400">{String(value)}</span>;
  if (typeof value === "number") return <span className="text-emerald-400">{value}</span>;
  if (typeof value === "string") return <span className="text-cyan-200">"{value}"</span>;

  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-slate-200">[]</span>;
    return (
      <span>
        <button className="border-none bg-transparent p-0 pr-1 align-middle text-[10px] text-slate-400" onClick={() => setCollapsed(!collapsed)}>
          {collapsed ? "▶" : "▼"}
        </button>
        <span className="text-slate-200">[</span>
        {collapsed ? (
          <span className="mx-1 cursor-pointer text-amber-300" onClick={() => setCollapsed(false)}>
            {value.length} items
          </span>
        ) : (
          <div className="pl-4">
            {value.map((v, i) => (
              <div key={i}>
                <JsonNode value={v} depth={depth + 1} />
                {i < value.length - 1 && <span className="text-slate-400">,</span>}
              </div>
            ))}
          </div>
        )}
        <span className="text-slate-200">]</span>
      </span>
    );
  }

  if (typeof value === "object") {
    const entries = Object.entries(value as object);
    if (entries.length === 0) return <span className="text-slate-200">{"{}"}</span>;
    return (
      <span>
        <button className="border-none bg-transparent p-0 pr-1 align-middle text-[10px] text-slate-400" onClick={() => setCollapsed(!collapsed)}>
          {collapsed ? "▶" : "▼"}
        </button>
        <span className="text-slate-200">{"{"}</span>
        {collapsed ? (
          <span className="mx-1 cursor-pointer text-amber-300" onClick={() => setCollapsed(false)}>
            {entries.length} keys
          </span>
        ) : (
          <div className="pl-4">
            {entries.map(([k, v], i) => (
              <div key={k}>
                <span className="text-blue-300">"{k}"</span>
                <span className="text-slate-400">: </span>
                <JsonNode value={v} depth={depth + 1} />
                {i < entries.length - 1 && <span className="text-slate-400">,</span>}
              </div>
            ))}
          </div>
        )}
        <span className="text-slate-200">{"}"}</span>
      </span>
    );
  }

  return <span>{String(value)}</span>;
}

export function JsonViewer({ title, data }: JsonViewerProps) {
  return (
    <div className="w-full">
      {title && <h3 className="mb-2 text-sm font-semibold text-slate-800">{title}</h3>}
      <div className="overflow-x-auto rounded-lg bg-slate-800 p-4 font-mono text-xs leading-relaxed text-slate-200">
        <JsonNode value={data} depth={0} />
      </div>
    </div>
  );
}
