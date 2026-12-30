import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import {
  DealList,
  DeleteRecordButton,
  EditContactButton,
  ListsAndTags,
  LogActivity,
  NewDealButton,
  NewTaskButton,
  TaskList,
} from "@/components/record-actions";
import { Timeline } from "@/components/timeline";
import { Card, Property } from "@/components/ui";
import { getContact } from "@/lib/db/contacts";
import { listFields } from "@/lib/db/custom-fields";
import { listLists } from "@/lib/db/lists";
import { activitiesFor, dealsFor, tasksFor } from "@/lib/db/records";
import { formatDate, localDate } from "@/lib/format";
import { idSchema } from "@/lib/schemas";
import { CustomValues, ExternalLink } from "@/components/record-view";

async function ContactView({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  const contact = getContact(id);
  if (!contact) notFound();

  const fields = listFields("contact");
  const today = localDate();
  const me = { id: contact.id, name: contact.fullName };
  const company = contact.companyId ? { id: contact.companyId, name: contact.companyName } : undefined;

  return (
    <div className="mx-auto max-w-7xl">
      <Link href="/contacts" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All contacts
      </Link>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{contact.fullName}</h1>
          <p className="mt-1 text-[15px] text-muted">
            {[contact.title, contact.companyName].filter(Boolean).join(" at ") || "No title or company yet"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <EditContactButton contact={contact} fields={fields} />
          <DeleteRecordButton entity="contact" id={contact.id} name={contact.fullName} />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5">
          <Card title="About">
            <dl className="grid gap-4">
              <Property label="Email">
                {contact.email && <ExternalLink href={`mailto:${contact.email}`}>{contact.email}</ExternalLink>}
              </Property>
              <Property label="Phone">{contact.phone}</Property>
              <Property label="LinkedIn">
                {contact.linkedinUrl && <ExternalLink href={contact.linkedinUrl}>{contact.linkedinUrl.replace(/^https:\/\/www\./, "")}</ExternalLink>}
              </Property>
              <Property label="Job title">{contact.title}</Property>
              <Property label="Company">
                {contact.companyId && (
                  <Link href={`/companies/${contact.companyId}`} className="font-semibold text-accent hover:underline">
                    {contact.companyName}
                  </Link>
                )}
              </Property>
              <Property label="Location">{contact.location}</Property>
              <div className="grid grid-cols-2 gap-4">
                <Property label="Added">{formatDate(contact.createdAt)}</Property>
                <Property label="Updated">{formatDate(contact.updatedAt)}</Property>
              </div>
            </dl>
          </Card>
          <Card title="Lists and tags">
            <ListsAndTags
              contactId={contact.id}
              lists={contact.lists}
              tags={contact.tags}
              allLists={listLists().map((l) => ({ id: l.id, name: l.name }))}
            />
          </Card>
        </div>

        <div className="space-y-5">
          <Card title={`Custom fields (${fields.length})`}>
            <CustomValues fields={fields} extra={contact.extra} />
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Follow-ups" action={<NewTaskButton defaultContact={me} small />}>
            <TaskList tasks={tasksFor({ contactId: contact.id })} today={today} showContact={false} />
          </Card>
          <Card title="Deals" action={<NewDealButton defaultContact={me} defaultCompany={company} small />}>
            <DealList deals={dealsFor({ contactId: contact.id })} />
          </Card>
          <Card title="Notes and activity">
            <LogActivity contactId={contact.id} />
            <Timeline items={activitiesFor({ contactId: contact.id })} />
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function ContactPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-[15px] text-muted">Loading contact...</p>}>
      <ContactView params={params} />
    </Suspense>
  );
}
