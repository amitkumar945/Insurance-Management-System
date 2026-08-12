import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useResource } from '../hooks/useResource'
import { policyApi, paymentApi, reportApi } from '../services/api'
import { GroupedBarChart, LineChart, RankedBarChart, StatusBarChart } from '../components/charts'
import { Alert, Badge, Card, PageHeader, Spinner, StatCard } from '../components/ui'
import { compactMoney, formatDate, money, titleCase } from '../utils/format'

const ICON = {
  users: 'M17 20h5v-2a3 3 0 0 0-5.36-1.86M17 20H7m10 0v-2c0-.66-.13-1.3-.36-1.86M7 20H2v-2a3 3 0 0 1 5.36-1.86M7 20v-2c0-.66.13-1.3.36-1.86m0 0A5 5 0 0 1 12 13a5 5 0 0 1 4.64 3.14M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  doc: 'M9 12h6m-6 4h6m2 5H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5.586a1 1 0 0 1 .707.293l5.414 5.414a1 1 0 0 1 .293.707V19a2 2 0 0 1-2 2Z',
  shield: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0 1 12 2.944a11.955 11.955 0 0 1-8.618 3.04A12.02 12.02 0 0 0 3 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016Z',
  cash: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 0 0 3-3V8a3 3 0 0 0-3-3H6a3 3 0 0 0-3 3v8a3 3 0 0 0 3 3Z',
}

const Glyph = ({ path }) => (
  <svg className="size-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.7} stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" d={path} />
  </svg>
)

export default function Dashboard() {
  const { user, isStaff } = useAuth()
  return isStaff ? <StaffDashboard name={user.name} /> : <CustomerDashboard name={user.name} />
}

/* ------------------------------------------------------------------ staff */

function StaffDashboard({ name }) {
  const { data, loading, error } = useResource(() => reportApi.dashboard(6), [])
  const expiring = useResource(() => policyApi.expiring(30), [])
  const due = useResource(() => paymentApi.due(15), [])

  if (loading) {
    return (
      <div className="grid place-items-center py-24">
        <Spinner size="lg" label="Loading dashboard…" />
      </div>
    )
  }
  if (error) return <Alert tone="error">{error}</Alert>
  if (!data) return null

  const { summary, policies, claims, premiums, customers } = data

  return (
    <div>
      <PageHeader
        title={`Welcome back, ${name.split(' ')[0]}`}
        subtitle="Business performance across policies, claims and premium collection."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Customers"
          value={summary.customers.total}
          hint={`${summary.customers.active} active`}
          tone="brand"
          icon={<Glyph path={ICON.users} />}
        />
        <StatCard
          label="Active policies"
          value={summary.policies.active}
          hint={`${summary.policies.total} issued in total`}
          tone="emerald"
          icon={<Glyph path={ICON.doc} />}
        />
        <StatCard
          label="Premium collected"
          value={compactMoney(summary.premiums.collected)}
          hint={`${compactMoney(summary.premiums.outstanding)} outstanding`}
          tone="amber"
          icon={<Glyph path={ICON.cash} />}
        />
        <StatCard
          label="Open claims"
          value={summary.claims.submitted + summary.claims.under_review}
          hint={`${summary.claims.approved} approved · ${summary.claims.rejected} rejected`}
          tone="rose"
          icon={<Glyph path={ICON.shield} />}
        />
      </div>

      {(summary.premiums.overdue_count > 0 || summary.policies.expiring_soon > 0) && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {summary.premiums.overdue_count > 0 && (
            <Alert tone="error" title={`${summary.premiums.overdue_count} overdue premium(s)`}>
              {money(summary.premiums.overdue_amount)} is past its due date.{' '}
              <Link to="/payments?overdue=true" className="font-medium underline">
                Review collections
              </Link>
            </Alert>
          )}
          {summary.policies.expiring_soon > 0 && (
            <Alert tone="warning" title={`${summary.policies.expiring_soon} policy(s) expiring soon`}>
              Renewals are due within 30 days.{' '}
              <Link to="/policies?expiring=true" className="font-medium underline">
                View policies
              </Link>
            </Alert>
          )}
        </div>
      )}

      <div className="mt-6 grid gap-5 xl:grid-cols-2">
        <Card
          title="Premium collection"
          subtitle="Collected against amount due, by month"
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

        <Card
          title="Claim activity"
          subtitle="Claims filed against claims settled, by month"
          bodyClass="px-4 py-4"
        >
          <LineChart
            labels={claims.trend.map((row) => row.label)}
            series={[
              { label: 'Filed', data: claims.trend.map((row) => row.filed) },
              { label: 'Settled', data: claims.trend.map((row) => row.settled) },
            ]}
          />
        </Card>

        <Card
          title="Active policies by type"
          subtitle="Where the book of business sits today"
          bodyClass="px-4 py-4"
        >
          {policies.by_type.length ? (
            <RankedBarChart
              labels={policies.by_type.map((row) => row.label)}
              values={policies.by_type.map((row) => row.count)}
            />
          ) : (
            <p className="py-16 text-center text-sm text-slate-500">No active policies yet.</p>
          )}
        </Card>

        <Card
          title="Claim outcomes"
          subtitle={`Approval rate ${claims.totals.approval_rate}% of settled claims`}
          bodyClass="px-4 py-4"
        >
          {claims.by_status.length ? (
            <StatusBarChart entries={claims.by_status} />
          ) : (
            <p className="py-16 text-center text-sm text-slate-500">No claims filed yet.</p>
          )}
        </Card>

        <Card
          title="Customer growth"
          subtitle="New registrations per month"
          bodyClass="px-4 py-4"
          className="xl:col-span-2"
        >
          <LineChart
            labels={customers.series.map((row) => row.label)}
            series={[{ label: 'New customers', data: customers.series.map((row) => row.new_customers) }]}
            fill
            height={240}
          />
        </Card>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card title="Policies expiring soon" subtitle="Next 30 days" bodyClass="">
          <div className="scroll-thin max-h-80 overflow-y-auto">
            {expiring.loading && (
              <p className="px-5 py-8 text-center">
                <Spinner label="Loading…" />
              </p>
            )}
            {!expiring.loading && !expiring.data?.items?.length && (
              <p className="px-5 py-10 text-center text-sm text-slate-500">
                No policies are expiring in this window.
              </p>
            )}
            <ul className="divide-y divide-slate-100">
              {expiring.data?.items?.map((policy) => (
                <li key={policy.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <Link
                      to={`/policies/${policy.id}`}
                      className="text-sm font-medium text-brand-700 hover:underline"
                    >
                      {policy.policy_number}
                    </Link>
                    <p className="truncate text-xs text-slate-500">
                      {policy.customer_name} · {titleCase(policy.policy_type)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xs font-medium text-slate-700">
                      {formatDate(policy.end_date)}
                    </p>
                    <p className="text-[11px] text-amber-600">in {policy.days_to_expiry} days</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </Card>

        <Card title="Premiums needing attention" subtitle="Overdue and due within 15 days" bodyClass="">
          <div className="scroll-thin max-h-80 overflow-y-auto">
            {due.loading && (
              <p className="px-5 py-8 text-center">
                <Spinner label="Loading…" />
              </p>
            )}
            {!due.loading && !due.data?.items?.length && (
              <p className="px-5 py-10 text-center text-sm text-slate-500">
                Nothing due. Collections are up to date.
              </p>
            )}
            <ul className="divide-y divide-slate-100">
              {due.data?.items?.slice(0, 25).map((payment) => (
                <li key={payment.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">
                      {payment.customer_name}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {payment.policy_number} · due {formatDate(payment.due_date)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-sm font-medium text-slate-800">
                      {money(payment.amount)}
                    </span>
                    <Badge value={payment.payment_status} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </div>
    </div>
  )
}

/* --------------------------------------------------------------- customer */

function CustomerDashboard({ name }) {
  const { data, loading, error } = useResource(() => reportApi.mySummary(), [])
  const due = useResource(() => paymentApi.due(30), [])

  if (loading) {
    return (
      <div className="grid place-items-center py-24">
        <Spinner size="lg" label="Loading your dashboard…" />
      </div>
    )
  }
  if (error) return <Alert tone="error">{error}</Alert>
  if (!data) return null

  const unpaid = (due.data?.items || []).filter((item) => item.payment_status !== 'paid')

  return (
    <div>
      <PageHeader
        title={`Hello, ${name.split(' ')[0]}`}
        subtitle="Your policies, premiums and claims at a glance."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active policies"
          value={data.policies.active}
          hint={`${data.policies.total} in total`}
          tone="brand"
          icon={<Glyph path={ICON.doc} />}
        />
        <StatCard
          label="Premium paid"
          value={compactMoney(data.premiums.paid)}
          hint="Across all your policies"
          tone="emerald"
          icon={<Glyph path={ICON.cash} />}
        />
        <StatCard
          label="Outstanding"
          value={compactMoney(data.premiums.outstanding)}
          hint={`${data.premiums.overdue_count} overdue`}
          tone={data.premiums.overdue_count ? 'rose' : 'slate'}
          icon={<Glyph path={ICON.cash} />}
        />
        <StatCard
          label="Claims"
          value={data.claims.total}
          hint={`${data.claims.open} open · ${data.claims.approved} approved`}
          tone="amber"
          icon={<Glyph path={ICON.shield} />}
        />
      </div>

      {data.premiums.overdue_count > 0 && (
        <div className="mt-4">
          <Alert tone="error" title="You have overdue premiums">
            Please clear them to keep your cover active.{' '}
            <Link to="/payments" className="font-medium underline">
              Pay now
            </Link>
          </Alert>
        </div>
      )}

      {data.policies.expiring_soon > 0 && (
        <div className="mt-3">
          <Alert tone="warning" title={`${data.policies.expiring_soon} policy(s) expiring within 30 days`}>
            Contact your agent to arrange a renewal.
          </Alert>
        </div>
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <Card title="Your cover by type" bodyClass="px-4 py-4">
          {data.by_type.length ? (
            <RankedBarChart
              labels={data.by_type.map((row) => row.label)}
              values={data.by_type.map((row) => row.count)}
              height={220}
            />
          ) : (
            <p className="py-14 text-center text-sm text-slate-500">
              You do not have any policies yet.
            </p>
          )}
        </Card>

        <Card title="Upcoming premium payments" subtitle="Next 30 days" bodyClass="">
          <div className="scroll-thin max-h-72 overflow-y-auto">
            {!unpaid.length && (
              <p className="px-5 py-12 text-center text-sm text-slate-500">
                Nothing due right now.
              </p>
            )}
            <ul className="divide-y divide-slate-100">
              {unpaid.map((payment) => (
                <li key={payment.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">
                      {money(payment.amount)}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {payment.policy_number} · due {formatDate(payment.due_date)}
                    </p>
                  </div>
                  <Badge value={payment.payment_status} />
                </li>
              ))}
            </ul>
          </div>
          <div className="border-t border-slate-200 px-5 py-3">
            <Link to="/payments" className="text-sm font-medium text-brand-600 hover:text-brand-700">
              Go to premiums →
            </Link>
          </div>
        </Card>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        {[
          { to: '/policies', label: 'View policies', text: 'Download your policy documents.' },
          { to: '/claims', label: 'File a claim', text: 'Submit a claim with supporting files.' },
          { to: '/documents', label: 'Upload documents', text: 'Keep your KYC records current.' },
        ].map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-brand-300 hover:shadow"
          >
            <p className="font-medium text-slate-800">{item.label}</p>
            <p className="mt-1 text-sm text-slate-500">{item.text}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
