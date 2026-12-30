import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import {
  DealList,
  DeleteRecordButton,
  EditCompanyButton,
  LogActivity,
  NewContactButton,
  NewDealButton,
  TaskList,
} from "@/components/record-actions";
import { CustomValues, ExternalLink } from "@/components/record-view";
import { Timeline } from "@/components/timeline";
import { Card, Property, td, th } from "@/components/ui";
import { getCompany } from "@/lib/db/companies";
import { contactsOfCompany } from "@/lib/db/contacts";
import { listFields } from "@/lib/db/custom-fields";
import { activitiesFor, dealsFor, tasksFor } from "@/lib/db/records";
import { formatDate, localDate } from "@/lib/format";
import { idSchema } from "@/lib/schemas";

async function CompanyView({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  const company = getCompany(id);
  if (!company) notFound();

  const fields = listFields("company");
  const contacts = contactsOfCompany(company.id);
  const me = { id: company.id, name: company.name };

  return (
    <div className="mx-auto max-w-7xl">
      <Link href="/companies" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All companies
      </Link>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{company.name}</h1>
          <p className="mt-1 text-[15px] text-muted">
            {[company.industry, company.location, company.domain].filter(Boolean).join(" · ") || "No details yet"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <EditCompanyButton company={company} fields={fields} />
          <DeleteRecordButton entity="company" id={company.id} name={company.name} />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5">
          <Card title="About">
            <dl className="grid gap-4">
              <Property label="Domain">{company.domain && <ExternalLink href={`https://${company.domain}`}>{company.domain}</ExternalLink>}</Property>
              <Property label="Website">{company.website && <ExternalLink href={company.website}>{company.website}</ExternalLink>}</Property>
              <Property label="LinkedIn">
                {company.linkedinUrl && <ExternalLink href={company.linkedinUrl}>{company.linkedinUrl.replace(/^https:\/\/www\./, "")}</ExternalLink>}
              </Property>
              <Property label="Industry">{company.industry}</Property>
              <Property label="Employees">{company.employees}</Property>
              <Property label="Location">{company.location}</Property>
              <Property label="Description">
                {company.description && <span className="whitespace-pre-wrap">{company.description}</span>}
              </Property>
              <Property label="Added">{formatDate(company.createdAt)}</Property>
            </dl>
          </Card>
          <Card title={`Custom fields (${fields.length})`}>
            <CustomValues fields={fields} extra={company.extra} />
          </Card>
        </div>

        <div className="space-y-5 lg:col-span-2">
          <Card
            title={`People (${contacts.length})`}
            action={
              <div className="flex items-center gap-2">
                {contacts.length > 0 && (
                  <Link href={`/contacts?company=${company.id}`} className="text-sm font-semibold text-accent hover:underline">
                    Open in Contacts
                  </Link>
                )}
                <NewContactButton fields={listFields("contact")} defaultCompany={me} />
              </div>
            }
          >
            {contacts.length === 0 ? (
              <p className="text-[15px] text-muted">No contacts at this company yet.</p>
            ) : (
              <div className="-m-4 overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr>
                      <th className={th}>Name</th>
                      <th className={th}>Job title</th>
                      <th className={th}>Email</th>
                      <th className={th}>Lists</th>
                    </tr>
                  </thead>
                  <tbody>
                    {contacts.slice(0, 100).map((c) => (
                      <tr key={c.id} className="hover:bg-accent-soft/60">
                        <td className={td}>
                          <Link href={`/contacts/${c.id}`} className="font-bold text-accent hover:underline">
                            {c.fullName}
                          </Link>
                        </td>
                        <td className={td}>{c.title}</td>
                        <td className={td}>{c.email}</td>
                        <td className={`${td} text-sm text-muted`}>{c.lists.join(", ")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {contacts.length > 100 && (
                  <p className="px-4 py-3 text-sm text-muted">Showing 100 of {contacts.length}. Use Open in Contacts to see all.</p>
                )}
              </div>
            )}
          </Card>
          <div className="grid gap-5 md:grid-cols-2">
            <Card title="Deals" action={<NewDealButton defaultCompany={me} small />}>
              <DealList deals={dealsFor({ companyId: company.id })} />
            </Card>
            <Card title="Follow-ups for these people">
              <TaskList tasks={tasksFor({ companyId: company.id })} today={localDate()} />
            </Card>
          </div>
          <Card title="Notes and activity">
            <LogActivity companyId={company.id} />
            <Timeline items={activitiesFor({ companyId: company.id })} />
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-[15px] text-muted">Loading company...</p>}>
      <CompanyView params={params} />
    </Suspense>
  );
}
