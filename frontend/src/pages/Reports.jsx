import { useState } from 'react'
import { useResource, useToast } from '../hooks/useResource'
import { reportApi } from '../services/api'
import { errorMessage } from '../services/client'
import {
  GroupedBarChart,
  LineChart,
  RankedBarChart,
  StatusBarChart,
} from '../components/charts'
import {
  Alert,
  Button,
  Card,
  PageHeader,
  Select,
  Spinner,
  StatCard,
  Table,
  Td,
} from '../components/ui'
import { compactMoney, money, titleCase } from '../utils/format'

export default function Reports() {
  const [months, setMonths] = useState(6)
  const toast = useToast()

  const dashboard = useResource(() => reportApi.dashboard(months), [months])
  const monthly = useResource(() => reportApi.monthly(months), [months])
  const [exporting, setExporting] = useState(false)

  async function exportPdf() {
    setExporting(true)
    try {
      await reportApi.exportPdf(months)
      toast.success('Report downloaded')
    } catch (err) {
      toast.error(errorMessage(err, 'Could not generate the report'))
    } finally {
      setExporting(false)
    }
  }

  if (dashboard.loading) {
    return (
      <div className="grid place-items-center py-24">
        <Spinner size="lg" label="Building reports…" />
      </div>
    )
  }
  if (dashboard.error) return <Alert tone="error">{dashboard.error}</Alert>
  if (!dashboard.data) return null

  const { summary, policies, claims, premiums, customers } = dashboard.data

  return (
    <div>
      <PageHeader
        title="Reports & analytics"
        subtitle="Business performance across the selected period."
        actions={
          <>
            <Select
              value={months}
              onChange={(event) => setMonths(Number(event.target.value))}
              className="w-40"
            >
              <option value={3}>Last 3 months</option>
              <option value={6}>Last 6 months</option>
              <option value={12}>Last 12 months</option>
            </Select>
            <Button onClick={exportPdf} loading={exporting}>
              Export PDF
            </Button>
          </>
        }
      />

      {toast.toast && (
        <div className="mb-4">
          <Alert tone={toast.toast.tone} onDismiss={toast.dismiss}>
            {toast.toast.message}
          </Alert>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total customers"
          value={summary.customers.total}
          hint={`${summary.customers.active} active`}
        />
        <StatCard
          label="Policies issued"
          value={summary.policies.total}
          hint={`${summary.policies.active} active · ${summary.policies.expired} expired`}
          tone="emerald"
        />
        <StatCard
          label="Premium collected"
          value={compactMoney(summary.premiums.collected)}
          hint={`${compactMoney(summary.premiums.outstanding)} outstanding`}
          tone="amber"
        />
        <StatCard
          label="Claim payout"
          value={compactMoney(summary.claims.approved_payout)}
          hint={`${claims.totals.approval_rate}% approval rate`}
          tone="rose"
        />
      </div>

      <div className="mt-6 grid gap-5 xl:grid-cols-2">
        <Card
          title="Premium collection"
          subtitle="Collected against amount due"
          bodyClass="px-4 py-4"
        >
          <GroupedBarChart
            labels={premiums.series.map((row) => row.label)}
            series={[
              { label: 'Collected', data: premiums.series.map((row) => row.collected) },
              { label: 'Due', data: premiums.series.map((row) => row.due) },
            ]}
          />
        </Card>

        <Card title="Claim activity" subtitle="Filed against settled" bodyClass="px-4 py-4">
          <LineChart
            labels={claims.trend.map((row) => row.label)}
            series={[
              { label: 'Filed', data: claims.trend.map((row) => row.filed) },
              { label: 'Settled', data: claims.trend.map((row) => row.settled) },
            ]}
          />
        </Card>

        <Card title="Customer growth" subtitle="New registrations per month" bodyClass="px-4 py-4">
          <LineChart
            labels={customers.series.map((row) => row.label)}
            series={[
              { label: 'New customers', data: customers.series.map((row) => row.new_customers) },
            ]}
            fill
          />
        </Card>

        <Card title="Claim outcomes" bodyClass="px-4 py-4">
          {claims.by_status.length ? (
            <StatusBarChart entries={claims.by_status} />
          ) : (
            <p className="py-16 text-center text-sm text-slate-500">No claims recorded.</p>
          )}
        </Card>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card title="Active policies by type" bodyClass="px-4 py-4">
          {policies.by_type.length ? (
            <RankedBarChart
              labels={policies.by_type.map((row) => row.label)}
              values={policies.by_type.map((row) => row.count)}
            />
          ) : (
            <p className="py-16 text-center text-sm text-slate-500">No active policies.</p>
          )}
        </Card>

        <Card title="Premium value by policy type" bodyClass="px-4 py-4">
          {policies.by_type.length ? (
            <RankedBarChart
              labels={policies.by_type.map((row) => row.label)}
              values={policies.by_type.map((row) => row.premium_value)}
              asMoney
            />
          ) : (
            <p className="py-16 text-center text-sm text-slate-500">No active policies.</p>
          )}
        </Card>
      </div>

      <div className="mt-5">
        <Card
          title="Monthly business summary"
          subtitle="The same figures the PDF export contains"
          bodyClass=""
        >
          <Table
            loading={monthly.loading}
            columns={[
              'Month',
              'New customers',
              'Policies sold',
              'Premium written',
              'Premium collected',
              'Claims filed',
              'Claim payout',
            ]}
            rows={monthly.data?.rows || []}
            empty="No business activity in this period."
            renderRow={(row) => (
              <tr key={row.month} className="hover:bg-slate-50">
                <Td className="font-medium text-slate-800">{row.month}</Td>
                <Td>{row.new_customers}</Td>
                <Td>{row.policies_sold}</Td>
                <Td>{money(row.premium_written)}</Td>
                <Td className="font-medium text-emerald-700">{money(row.premium_collected)}</Td>
                <Td>{row.claims_filed}</Td>
                <Td>{money(row.claim_payout)}</Td>
              </tr>
            )}
          />
        </Card>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card title="Collections by payment method" bodyClass="">
          <Table
            columns={['Method', 'Payments', 'Amount']}
            rows={premiums.by_method}
            empty="No payments recorded."
            renderRow={(row) => (
              <tr key={row.label} className="hover:bg-slate-50">
                <Td className="font-medium text-slate-800">{titleCase(row.label)}</Td>
                <Td>{row.count}</Td>
                <Td className="font-medium">{money(row.amount)}</Td>
              </tr>
            )}
          />
        </Card>

        <Card title="Policy status split" bodyClass="">
          <Table
            columns={['Status', 'Policies']}
            rows={policies.by_status}
            empty="No policies issued."
            renderRow={(row) => (
              <tr key={row.label} className="hover:bg-slate-50">
                <Td className="font-medium text-slate-800">{titleCase(row.label)}</Td>
                <Td>{row.count}</Td>
              </tr>
            )}
          />
        </Card>
      </div>
    </div>
  )
}
