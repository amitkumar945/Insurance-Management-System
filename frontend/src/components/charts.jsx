/**
 * Chart.js wrappers for the dashboard.
 *
 * Color rules applied here:
 *  - Categorical series use fixed slots (blue, then orange) — never cycled.
 *  - Single-series magnitude charts use one hue, so color carries no false identity.
 *  - Claim outcomes use the reserved status colors, always beside a text label.
 *  - Axis/grid/label text uses ink tokens, never a series color.
 */
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js'
import { Bar, Line } from 'react-chartjs-2'
import { compactMoney, money, titleCase } from '../utils/format'

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Filler,
  Tooltip,
  Legend,
)

/* Fixed categorical slots — assigned in order, never generated. */
export const SERIES = ['#2a78d6', '#eb6834']

/* Reserved status colors; each one always ships next to its label. */
const STATUS_COLORS = {
  approved: '#0ca30c',
  paid: '#0ca30c',
  active: '#0ca30c',
  under_review: '#fab219',
  pending: '#fab219',
  submitted: '#2a78d6',
  rejected: '#d03b3b',
  overdue: '#d03b3b',
  expired: '#898781',
  cancelled: '#898781',
}

const INK = {
  muted: '#898781',
  grid: '#e1e0d9',
  axis: '#c3c2b7',
  surface: '#ffffff',
}

const FONT = { family: 'ui-sans-serif, system-ui, sans-serif', size: 11 }

const legendConfig = (show) => ({
  display: show,
  position: 'top',
  align: 'end',
  labels: {
    boxWidth: 10,
    boxHeight: 10,
    usePointStyle: true,
    pointStyle: 'circle',
    color: '#52514e',
    font: { ...FONT, size: 12 },
    padding: 16,
  },
})

const tooltipConfig = (formatter) => ({
  backgroundColor: '#0b0b0b',
  titleFont: { ...FONT, size: 12, weight: '600' },
  bodyFont: { ...FONT, size: 12 },
  padding: 10,
  cornerRadius: 6,
  displayColors: true,
  usePointStyle: true,
  boxWidth: 8,
  boxHeight: 8,
  callbacks: formatter ? { label: formatter } : undefined,
})

const axis = (title, { money: asMoney = false, grid = true } = {}) => ({
  border: { display: false },
  grid: {
    display: grid,
    color: INK.grid,
    drawTicks: false,
    lineWidth: 1,
  },
  ticks: {
    color: INK.muted,
    font: FONT,
    padding: 8,
    callback(value) {
      if (!asMoney) return this.getLabelForValue?.(value) ?? value
      return compactMoney(value)
    },
  },
  title: title
    ? { display: true, text: title, color: INK.muted, font: { ...FONT, size: 10 } }
    : undefined,
})

const baseOptions = (extra = {}) => ({
  responsive: true,
  maintainAspectRatio: false,
  interaction: { mode: 'index', intersect: false },
  ...extra,
})

/** Grouped bars — two series compared month by month. */
export function GroupedBarChart({ labels, series, height = 280, asMoney = true }) {
  const data = {
    labels,
    datasets: series.map((entry, index) => ({
      label: entry.label,
      data: entry.data,
      backgroundColor: SERIES[index],
      borderRadius: 4,
      borderSkipped: false,
      // 2px of surface between adjacent bars.
      borderColor: INK.surface,
      borderWidth: { top: 0, right: 1, bottom: 0, left: 1 },
      maxBarThickness: 26,
    })),
  }

  const options = baseOptions({
    plugins: {
      legend: legendConfig(series.length > 1),
      tooltip: tooltipConfig((context) =>
        `${context.dataset.label}: ${asMoney ? money(context.parsed.y) : context.parsed.y}`,
      ),
    },
    scales: {
      x: { ...axis(null, { grid: false }), stacked: false },
      y: { ...axis(null, { money: asMoney }), beginAtZero: true },
    },
  })

  return (
    <div style={{ height }}>
      <Bar data={data} options={options} />
    </div>
  )
}

/** Trend lines — up to two series over time. */
export function LineChart({ labels, series, height = 280, asMoney = false, fill = false }) {
  const data = {
    labels,
    datasets: series.map((entry, index) => ({
      label: entry.label,
      data: entry.data,
      borderColor: SERIES[index],
      backgroundColor: fill ? `${SERIES[index]}1f` : SERIES[index],
      borderWidth: 2,
      fill: fill && index === 0 ? 'origin' : false,
      tension: 0.35,
      pointRadius: 4,
      pointHoverRadius: 6,
      pointBackgroundColor: SERIES[index],
      // 2px surface ring keeps overlapping markers readable.
      pointBorderColor: INK.surface,
      pointBorderWidth: 2,
      pointHitRadius: 16,
    })),
  }

  const options = baseOptions({
    plugins: {
      legend: legendConfig(series.length > 1),
      tooltip: tooltipConfig((context) =>
        `${context.dataset.label}: ${asMoney ? money(context.parsed.y) : context.parsed.y}`,
      ),
    },
    scales: {
      x: axis(null, { grid: false }),
      y: { ...axis(null, { money: asMoney }), beginAtZero: true },
    },
  })

  return (
    <div style={{ height }}>
      <Line data={data} options={options} />
    </div>
  )
}

/** Horizontal magnitude bars in a single hue — for "which category is biggest". */
export function RankedBarChart({ labels, values, height = 260, asMoney = false }) {
  const data = {
    labels: labels.map(titleCase),
    datasets: [
      {
        label: 'Count',
        data: values,
        backgroundColor: SERIES[0],
        borderRadius: 4,
        borderSkipped: false,
        maxBarThickness: 22,
      },
    ],
  }

  const options = baseOptions({
    indexAxis: 'y',
    interaction: { mode: 'nearest', intersect: true },
    plugins: {
      legend: legendConfig(false),
      tooltip: tooltipConfig((context) =>
        asMoney ? money(context.parsed.x) : `${context.parsed.x}`,
      ),
    },
    scales: {
      x: { ...axis(null, { money: asMoney }), beginAtZero: true },
      y: axis(null, { grid: false }),
    },
  })

  return (
    <div style={{ height }}>
      <Bar data={data} options={options} />
    </div>
  )
}

/**
 * Claim/policy states. Each bar sits on its own labelled axis tick, so the
 * status color is redundant with the label rather than the only cue.
 */
export function StatusBarChart({ entries, height = 260 }) {
  const data = {
    labels: entries.map((entry) => titleCase(entry.label)),
    datasets: [
      {
        label: 'Claims',
        data: entries.map((entry) => entry.count),
        backgroundColor: entries.map(
          (entry) => STATUS_COLORS[String(entry.label).toLowerCase()] || INK.muted,
        ),
        borderRadius: 4,
        borderSkipped: false,
        maxBarThickness: 40,
      },
    ],
  }

  const options = baseOptions({
    interaction: { mode: 'nearest', intersect: true },
    plugins: {
      legend: legendConfig(false),
      tooltip: tooltipConfig((context) => `${context.parsed.y} claim(s)`),
    },
    scales: {
      x: axis(null, { grid: false }),
      y: { ...axis(), beginAtZero: true, ticks: { ...axis().ticks, precision: 0 } },
    },
  })

  return (
    <div style={{ height }}>
      <Bar data={data} options={options} />
    </div>
  )
}

/** Small inline legend used where a chart is paired with a table. */
export function ChartLegend({ items }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
      {items.map((item, index) => (
        <li key={item.label} className="flex items-center gap-1.5 text-xs text-slate-600">
          <span
            className="size-2.5 rounded-full"
            style={{ background: item.color || SERIES[index] }}
          />
          {item.label}
        </li>
      ))}
    </ul>
  )
}
