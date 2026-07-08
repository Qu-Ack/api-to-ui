import type { ActiveLayout, LayoutSlotState, RenderInstruction } from "../layout/types.js";
import { AreaChart } from "./registry/AreaChart.js";
import { BarChart } from "./registry/BarChart.js";
import { DataTable } from "./registry/DataTable.js";
import { DetailCard } from "./registry/DetailCard.js";
import { EmptyState } from "./registry/EmptyState.js";
import { JsonViewer } from "./registry/JsonViewer.js";
import { KanbanBoard, type KanbanColumn } from "./registry/KanbanBoard.js";
import { LineChart } from "./registry/LineChart.js";
import { MetricGrid, type MetricGridItem } from "./registry/MetricGrid.js";
import { NumberCard } from "./registry/NumberCard.js";
import { PieChart } from "./registry/PieChart.js";
import { ScatterPlot } from "./registry/ScatterPlot.js";
import { StatsList, type StatsItem } from "./registry/StatsList.js";
import { Timeline, type TimelineEvent } from "./registry/Timeline.js";

function renderComponent(instruction: RenderInstruction, key: string) {
  const { component, props } = instruction;

  switch (component) {
    case "DataTable":
      return (
        <DataTable
          key={key}
          title={props.title as string | undefined}
          columns={(props.columns as string[]) ?? []}
          rows={(props.rows as Record<string, string>[]) ?? []}
          emptyMessage={props.emptyMessage as string | undefined}
        />
      );
    case "DetailCard":
      return (
        <DetailCard key={key} title={props.title as string | undefined} fields={(props.fields as { label: string; value: string }[]) ?? []} />
      );
    case "StatsList":
      return <StatsList key={key} title={props.title as string | undefined} items={(props.items as StatsItem[]) ?? []} />;
    case "NumberCard":
      return (
        <NumberCard key={key} label={(props.label as string) ?? ""} value={(props.value as number) ?? 0} unit={props.unit as string | undefined} />
      );
    case "BarChart":
      return <BarChart key={key} title={props.title as string | undefined} items={(props.items as { label: string; value: number }[]) ?? []} />;
    case "PieChart":
      return <PieChart key={key} title={props.title as string | undefined} items={(props.items as { label: string; value: number }[]) ?? []} />;
    case "KanbanBoard":
      return <KanbanBoard key={key} title={props.title as string | undefined} columns={(props.columns as KanbanColumn[]) ?? []} />;
    case "EmptyState":
      return <EmptyState key={key} message={(props.message as string) ?? "No results"} hint={props.hint as string | undefined} />;
    case "JsonViewer":
      return <JsonViewer key={key} title={props.title as string | undefined} data={props.data} />;
    case "LineChart":
      return (
        <LineChart
          key={key}
          title={props.title as string | undefined}
          points={(props.points as { x: string; y: number }[]) ?? []}
          xLabel={props.xLabel as string | undefined}
          yLabel={props.yLabel as string | undefined}
        />
      );
    case "AreaChart":
      return (
        <AreaChart
          key={key}
          title={props.title as string | undefined}
          points={(props.points as { x: string; y: number }[]) ?? []}
          xLabel={props.xLabel as string | undefined}
          yLabel={props.yLabel as string | undefined}
        />
      );
    case "ScatterPlot":
      return (
        <ScatterPlot
          key={key}
          title={props.title as string | undefined}
          points={(props.points as { x: number; y: number; label?: string }[]) ?? []}
          xLabel={props.xLabel as string | undefined}
          yLabel={props.yLabel as string | undefined}
        />
      );
    case "MetricGrid":
      return <MetricGrid key={key} title={props.title as string | undefined} metrics={(props.metrics as MetricGridItem[]) ?? []} />;
    case "Timeline":
      return <Timeline key={key} title={props.title as string | undefined} events={(props.events as TimelineEvent[]) ?? []} />;
    default:
      return null;
  }
}

function EmptySlot({ row, col }: { row: number; col: number }) {
  return (
    <div className="flex items-center justify-center bg-slate-50">
      <span className="font-mono text-xs font-semibold tracking-widest text-slate-300">
        {row},{col}
      </span>
    </div>
  );
}

function ErrorSlot({ errorMessage }: { errorMessage: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 border border-red-200 bg-red-50 px-5 py-5 text-center">
      <span className="text-xl text-red-500">⚠</span>
      <p className="m-0 max-w-60 text-xs leading-relaxed text-red-900">{errorMessage}</p>
    </div>
  );
}

function GridSlot({ slot }: { slot: LayoutSlotState }) {
  if (slot.renderError) return <ErrorSlot errorMessage={slot.renderError} />;
  if (!slot.render) return <EmptySlot row={slot.row} col={slot.col} />;

  return (
    <div className="overflow-hidden bg-white p-4">
      <div className="h-full overflow-y-auto">{renderComponent(slot.render, `${slot.slotId}-${slot.render.component}`)}</div>
    </div>
  );
}

function Grid2x2Layout({ layout }: { layout: ActiveLayout }) {
  const sorted = [...layout.slots].sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col));

  return (
    <div className="grid h-full grid-cols-2 grid-rows-2 gap-0.5 bg-slate-200">
      {sorted.map((slot) => (
        <GridSlot key={slot.slotId} slot={slot} />
      ))}
    </div>
  );
}

function UpdatingBanner() {
  return (
    <div
      className="absolute inset-x-0 top-0 z-10 flex items-center justify-center gap-2 bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-white"
      data-testid="layout-pending-banner"
    >
      <span className="h-2 w-2 animate-spin rounded-full border-2 border-white/40 border-t-white" />
      Updating dashboard…
    </div>
  );
}

export interface LayoutPanelProps {
  activeLayout: ActiveLayout;
  /** True while the Director's canvas-update decision is in flight (see the `layout-pending` AgentEvent). */
  isLayoutPending?: boolean;
}

export function LayoutPanel({ activeLayout, isLayoutPending = false }: LayoutPanelProps) {
  const isEmpty = activeLayout.slots.every((s) => s.render === null && !s.renderError);

  if (isEmpty) {
    return (
      <div className="relative flex h-full flex-col items-center justify-center text-slate-400">
        {isLayoutPending && <UpdatingBanner />}
        <div className="mb-3 text-4xl opacity-30">⬜</div>
        <p className="max-w-52 text-center text-sm leading-relaxed">UI will appear here when you query your API.</p>
      </div>
    );
  }

  return (
    <div className="relative h-full overflow-hidden">
      {isLayoutPending && <UpdatingBanner />}
      <Grid2x2Layout layout={activeLayout} />
    </div>
  );
}
